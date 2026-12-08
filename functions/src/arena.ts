import { onCall, HttpsError, CallableRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { getFirestore, Firestore, Transaction } from 'firebase-admin/firestore';
import { randomBytes } from 'crypto';
import { vocabById, pickFromBand, exampleOf, makeTiles } from './vocabBank';
import {
  effectiveGap, seasonPoints, gekokujoOf, seasonOf, seasonStart, SEASON_MIN_GAMES, MEDALS, densePlaces, Badge, Outcome as SideOutcome,
} from './arenaRules';

/**
 * 排名賽：非同步的一對一單字對戰。
 *
 * 為什麼不是即時對戰：7 天活躍只有幾十人，同一時間在線的兩個人幾乎湊不到。
 * 改成「你先答、對方三天內回來答同一套」，對手不用同時在線也打得起來。
 *
 * ## 流程
 *
 * 1. A 在排行榜點 B「挑戰」→ `battleStart` 出 10 題、開始計時（status: pending）
 * 2. A 答完 → `battleSubmit` 後端對答案，status 變 open，B 的排行榜格子掛「戰」
 * 3. B 點「應戰」→ `battleStart` 拿同一套題（選項順序也一樣）
 * 4. B 答完 → `battleSubmit` 結算：答對多的贏，同分比總時間（差 3 秒以內算平手），雙方 Elo 一起變
 * 5. B 三天沒應戰 → 每日排程把它標成 expired，**不計分**：不應戰就扣分的話，
 *    偶爾才開 App 的人會被當成提款機刷
 *
 * ## 為什麼在後端對答案、算時間、算積分
 *
 * 排行榜的 XP 是手機自己寫的（firestore.rules 只擋欄位不防作弊），但積分不行：
 * 積分是**拿別人的分數來算**的，一個人灌水等於從對手身上扣分。所以題目、正解、
 * 開始時間都只存在 `battleSecrets`（client 讀不到），分數一律由這裡算。
 * 題庫在手機的 bundle 裡也有（程度測驗要用），所以擋不住「寫程式查表作答」，
 * 擋的是「直接送一個 10 分上來」。
 *
 * ## 下剋上、勝點、賽季（規則在 arenaRules.ts，手機共用同一份）
 *
 * 積分（Elo）跨季延續；勝點決定賽季名次，每兩週歸零。
 * 贏比自己語言等級（CEFR）高的人是「下剋上」，勝點加倍以上；輸給高級的也有 1 點。
 * 雙方等級在**發起挑戰那一刻**抄進 battles（aCefr／bCefr），結算只看這兩格：
 * CEFR 是手機自己寫的，開打後才去改程度不能影響這一場。
 * 另外等級低、積分也不比對方高才算下剋上（effectiveGap）：故意把測驗考低的人贏一場就失效。
 * 換季後第一次每日排程把上一季的金銀銅發下去（`settleSeason`），同分並列。
 *
 * 這支檔和 index.ts 分開放：index.ts 一載入就初始化 firebase-admin，
 * 而這裡的出題、對答案、Elo 都是純函式，拆開才能在本機直接試。
 */

const opts = { region: 'asia-east1', timeoutSeconds: 30, memory: '256MiB' as const, maxInstances: 10 };

export const QUESTIONS = 10;
/** 每題的難度帶：前面簡單、後面越來越難，兩個初學者也分得出勝負，兩個高手也不會都滿分 */
export const BAND_PLAN = [1, 2, 2, 3, 3, 4, 4, 5, 6, 7];
export const START_RATING = 1000;
const ELO_K = 32;
/** 對方幾小時內要應戰 */
const TTL_MS = 72 * 3600_000;
/**
 * 拿到題目之後幾分鐘內要交卷。手機每題 12 秒，10 題兩分鐘；給 5 分鐘是留網路的餘裕。
 * 超過就整份算 0 分：不然拿到題目後慢慢查答案，只會輸在「同分比時間」那一步
 */
const PLAY_MS = 5 * 60_000;
/** 一天最多發起幾場。應戰不算：別人來挑戰你，不該因為你今天打過就不能接 */
const DAILY_STARTS = 5;
/** 同時等對方應戰的場數上限：一口氣挑戰整張榜，所有人一打開都是你 */
const MAX_WAITING = 5;
const RECENT = 20;
/** 對戰時間的平手範圍：同分時差 3 秒以內不分勝負，網路延遲就有這麼多 */
const TIE_MS = 3000;

let _db: Firestore | null = null;
/** 用到才拿：這支檔被 index.ts import 的當下，initializeApp() 還沒跑 */
const db = () => (_db ??= getFirestore());

const taipeiDate = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);

/** 台北日期的「12/21」：Cloud Functions 跑在 UTC，直接 getMonth 會差一天 */
const taipeiMd = (t: number) => { const d = new Date(t + 8 * 3600_000); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };

function requireUid(req: CallableRequest) {
  if (!req.auth) throw new HttpsError('unauthenticated', '請先登入');
  return req.auth.uid;
}

// ---------- 純函式 ----------

/**
 * 一題。kind 'fill' 是挖空拼字題：tiles 是打亂的假名格子（雙方看到同一份），
 * 答案是格子拼出來的字串；沒有 kind 的是四選一，order 是選項順序。
 */
export type Item = { id: string; order: number[]; kind?: 'fill'; tiles?: string[] };

/** 一場幾題是拼字題 */
export const FILL_PER_BATTLE = 5;
/**
 * 拼字題要新版手機才畫得出來（startBattle／應戰時帶 v: 2）。
 * 發起的人是舊版 → 這場全部出選擇題；應戰的人是舊版 → 請他重開 App 更新。
 * 不把拼字題退化成選擇題給舊版：同一場一個人拼、一個人選，難度不一樣。
 */
export const FILL_CLIENT = 2;

function shuffle<X>(xs: X[]): X[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 照 BAND_PLAN 每帶抽一個字，選項順序也在這裡決定——兩個人看到的要一模一樣。
 * 意思相近的字一場只出一個；`avoid` 是**雙方**最近幾場看過的字，優先不出：
 * 同一套題兩個人都要答，只避開發起的人，對方可能才剛考過同一批。
 */
export function pickItems(avoid: Set<string> = new Set(), rand = Math.random, fills = FILL_PER_BATTLE): Item[] {
  const used = new Set<string>();
  // 哪幾題是拼字題：隨機挑位置，不固定單雙號——固定的話一看就知道下一題要拼
  const slots = new Set(shuffle(BAND_PLAN.map((_, i) => i)).slice(0, fills));
  return BAND_PLAN.map((b, i) => {
    const v = pickFromBand(b, used, avoid, rand)!;
    used.add(v.id);
    const ex = slots.has(i) ? exampleOf(v.id) : null;
    return ex ? { id: v.id, order: [0, 1, 2, 3], kind: 'fill' as const, tiles: makeTiles(ex.fill, rand) }
      : { id: v.id, order: shuffle([0, 1, 2, 3]) };
  });
}

/** 每人記住最近看過的幾個字（約 4 場）。再多的話第 1 帶 30 個字會被避光，避開就失效了 */
const SEEN_KEEP = 40;
export const addSeen = (seen: string[] | undefined, items: Item[]) =>
  [...items.map(i => i.id), ...(seen ?? []).filter(id => !items.some(i => i.id === id))].slice(0, SEEN_KEEP);

/** 給手機的題目：只有假名和打亂後的選項，不帶哪個是正解 */
export function publicQuestions(items: Item[]) {
  return items.map(it => {
    const v = vocabById(it.id)!;
    if (it.kind === 'fill') {
      const ex = exampleOf(it.id)!;
      // 不給 kana 和選項：kana 幾乎就是答案
      return { id: it.id, kind: 'fill' as const, sentence: ex.sentence, zh: ex.zh, tiles: it.tiles!, len: Array.from(ex.fill).length };
    }
    return { id: it.id, kana: v.kana, choices: it.order.map(i => v.choices[i]) };
  });
}

/**
 * picks[i]：選擇題是選了畫面上第幾個（-1 是時間到），order[pick] === 0 就是正解；
 * 拼字題是拼出來的字串，和例句的答案完全一樣才算對（時間到是 -1）。
 */
export function grade(items: Item[], picks: Pick[]): number {
  return items.reduce((n, it, i) => n + (isCorrect(it, picks[i]) ? 1 : 0), 0);
}

/** 一題對不對。後台（adminArena）算題型答對率也用這支，對答案的規則只有一份 */
export function isCorrect(it: Item, p: Pick | undefined): boolean {
  return it.kind === 'fill' ? typeof p === 'string' && p === exampleOf(it.id)?.fill
    : typeof p === 'number' && it.order[p] === 0;
}

export const hasFill = (items: Item[]) => items.some(it => it.kind === 'fill');

export type Outcome = 'a' | 'b' | 'draw';

export function decide(aScore: number, aMs: number, bScore: number, bMs: number): Outcome {
  if (aScore !== bScore) return aScore > bScore ? 'a' : 'b';
  if (Math.abs(aMs - bMs) <= TIE_MS) return 'draw';
  return aMs < bMs ? 'a' : 'b';
}

/** 標準 Elo。回 A 的變動，B 的是它的相反數——兩邊加總永遠是 0，積分不會憑空膨脹 */
export function eloDelta(ra: number, rb: number, outcome: Outcome): number {
  const expected = 1 / (1 + Math.pow(10, (rb - ra) / 400));
  const actual = outcome === 'a' ? 1 : outcome === 'draw' ? 0.5 : 0;
  return Math.round(ELO_K * (actual - expected));
}

export type Pick = number | string;

function parsePicks(v: unknown): Pick[] {
  if (!Array.isArray(v) || v.length !== QUESTIONS) throw new HttpsError('invalid-argument', '作答格式不對');
  // 字串只收平假名、最多 20 個字：拼字題的答案不會超過這個，其他的是亂送的
  return v.map(x => (Number.isInteger(x) && x >= -1 && x <= 3 ? (x as number)
    : typeof x === 'string' && /^[\u3041-\u3096ー]{1,20}$/.test(x) ? x : -1));
}

// ---------- 資料 ----------

type Side = 'a' | 'b';
type RecentRow = {
  id: string; opp: string; oppName: string;
  /** waiting：等對方應戰；expired：對方沒應戰，不計分 */
  result: 'win' | 'loss' | 'draw' | 'waiting' | 'expired';
  my: number; their: number | null; delta: number; at: number;
  /** 這場拿到的勝點、下剋上了幾級（這兩個欄位加進來之前的紀錄沒有） */
  sp?: number; gek?: number;
};
/** 一季的成績。換季時整份搬進 prev，給結算用（換季後、結算前那幾個小時打的場次不能蓋掉上一季） */
type SeasonStats = { season: number; sp: number; sw: number; sl: number; sd: number; gek: number };
type ArenaLog = SeasonStats & {
  rating: number; w: number; l: number; d: number;
  startDay: string; starts: number;
  /** 目前連勝幾場，跨季延續 */
  streak: number;
  prev: SeasonStats | null;
  badges: Badge[];
  recent: RecentRow[];
  /** 最近看過的題目 id，新的在前（addSeen） */
  seen: string[];
};

const emptySeason = (season: number): SeasonStats => ({ season, sp: 0, sw: 0, sl: 0, sd: 0, gek: 0 });
const emptyLog = (): ArenaLog => ({ rating: START_RATING, w: 0, l: 0, d: 0, startDay: '', starts: 0, streak: 0,
  ...emptySeason(0), prev: null, badges: [], recent: [], seen: [] });
const readLog = (x: FirebaseFirestore.DocumentData | undefined): ArenaLog => ({ ...emptyLog(), ...(x ?? {}) });

/** 換季了就把這季成績歸零、舊的搬進 prev。沒換季原樣回傳 */
export function rollSeason<L extends SeasonStats & { prev: SeasonStats | null }>(log: L, now: number): L {
  const cur = seasonOf(now);
  if (log.season === cur) return log;
  const { season, sp, sw, sl, sd, gek } = log;
  // season 0 是還沒打過任何一季，沒有東西好搬
  return { ...log, ...emptySeason(cur), prev: season ? { season, sp, sw, sl, sd, gek } : log.prev };
}

/** 一方打完這場之後的紀錄。gap = 對方等級 − 自己等級（effectiveGap，已經考慮積分） */
export function applyResult(log: ArenaLog, res: SideOutcome, gap: number, ratingDelta: number, now: number) {
  const l = rollSeason(log, now);
  const streak = res === 'win' ? l.streak + 1 : res === 'loss' ? 0 : l.streak;
  const sp = seasonPoints(res, gap, streak);
  const gek = gekokujoOf(res, gap);
  const next: ArenaLog = {
    ...l, rating: l.rating + ratingDelta, streak,
    w: l.w + (res === 'win' ? 1 : 0), l: l.l + (res === 'loss' ? 1 : 0), d: l.d + (res === 'draw' ? 1 : 0),
    sp: l.sp + sp, sw: l.sw + (res === 'win' ? 1 : 0), sl: l.sl + (res === 'loss' ? 1 : 0), sd: l.sd + (res === 'draw' ? 1 : 0),
    gek: l.gek + (gek ? 1 : 0),
  };
  return { next, sp, gek };
}

function upsertRecent(list: RecentRow[], row: RecentRow): RecentRow[] {
  return [row, ...list.filter(r => r.id !== row.id)].slice(0, RECENT);
}

/**
 * 公開的積分榜那一筆。名字和照片從 leaderboard 抄：那份是本人寫的、已經過規則檢查。
 * 不在 leaderboard 上（退出了）就把積分榜那筆也刪掉——退出排行榜的人不該繼續被看到。
 */
function writePublic(tx: Transaction, uid: string, log: ArenaLog, leader: FirebaseFirestore.DocumentData | undefined) {
  const ref = db().doc(`arena/${uid}`);
  if (!leader) { tx.delete(ref); return; }
  tx.set(ref, {
    name: String(leader.name ?? '學習者').slice(0, 12), jaName: String(leader.jaName ?? '').slice(0, 12),
    photo: String(leader.photo ?? '').slice(0, 500),
    rating: log.rating, w: log.w, l: log.l, d: log.d,
    season: log.season, sp: log.sp, sw: log.sw, sl: log.sl, sd: log.sd, gek: log.gek,
    streak: log.streak, prev: log.prev, badges: log.badges.slice(-30),
    updatedAt: Date.now(),
  });
}

// ---------- 函式 ----------

/**
 * 開一場或開始答題。
 * - 帶 `opponent`：發起挑戰，出新題
 * - 帶 `id`：應戰（B），或回到自己還沒交卷的那場（App 中途被殺掉）——計時不重來
 */
export const battleStart = onCall(opts, async req => {
  const uid = requireUid(req);
  const id = typeof req.data?.id === 'string' ? req.data.id : '';
  const now = Date.now();
  // 新版手機會帶 v；舊版沒有拼字題的畫面（見 FILL_CLIENT）
  const canFill = Number(req.data?.v ?? 0) >= FILL_CLIENT;

  if (id) {
    return db().runTransaction(async tx => {
      const ref = db().doc(`battles/${id}`);
      const sref = db().doc(`battleSecrets/${id}`);
      const [b, sec] = await Promise.all([tx.get(ref), tx.get(sref)]);
      if (!b.exists || !sec.exists) throw new HttpsError('not-found', '找不到這場對戰');
      const bd = b.data()!, sd = sec.data()!;
      const side: Side | null = bd.a === uid ? 'a' : bd.b === uid ? 'b' : null;
      if (!side) throw new HttpsError('permission-denied', '這不是你的對戰');
      if (side === 'a' && bd.status !== 'pending') throw new HttpsError('failed-precondition', '你已經答完這場了');
      if (side === 'b') {
        if (bd.status !== 'open') throw new HttpsError('failed-precondition', bd.status === 'done' ? '這場已經結束了' : '這場挑戰已經過期');
        if (now > bd.expiresAt) throw new HttpsError('failed-precondition', '這場挑戰已經過期');
        if (sd.bPicks) throw new HttpsError('failed-precondition', '你已經答完這場了');
        // 在計時開始前擋：開始了才擋的話，他更新完回來已經被扣掉時間
        if (hasFill(sd.items) && !canFill) {
          throw new HttpsError('failed-precondition', '這場有新的拼字題，請把 App 完全關掉再打開，更新後就能應戰');
        }
        if (!sd.bStart) tx.update(sref, { bStart: now });
      }
      const started = side === 'a' ? sd.aStart : (sd.bStart ?? now);
      return { id, questions: publicQuestions(sd.items), deadline: started + PLAY_MS };
    });
  }

  const opp = typeof req.data?.opponent === 'string' ? req.data.opponent : '';
  if (!opp || opp === uid) throw new HttpsError('invalid-argument', '挑戰對象不對');

  const [me, them, logSnap, oppLogSnap, waiting, theirs, playedA, playedB] = await Promise.all([
    db().doc(`leaderboard/${uid}`).get(),
    db().doc(`leaderboard/${opp}`).get(),
    db().doc(`arenaLog/${uid}`).get(),
    db().doc(`arenaLog/${opp}`).get(),
    // 兩個等號條件，不需要另建複合索引
    db().collection('battles').where('a', '==', uid).where('status', '==', 'open').get(),
    db().collection('battles').where('a', '==', opp).where('b', '==', uid).where('status', '==', 'open').get(),
    // 這季兩人已經打完的場次，兩個方向都要查。全是等號條件，不需要複合索引
    db().collection('battles').where('a', '==', uid).where('b', '==', opp).where('status', '==', 'done').get(),
    db().collection('battles').where('a', '==', opp).where('b', '==', uid).where('status', '==', 'done').get(),
  ]);
  // 自己也要在榜上：你的名字會出現在對方的「收到挑戰」裡，退出排行榜的人不該被看到
  if (!me.exists) throw new HttpsError('failed-precondition', '要先加入排行榜才能參加排名賽（我的 → 學習設定 → 排行榜）');
  if (!them.exists) throw new HttpsError('failed-precondition', '對方目前不在排行榜上');
  if (theirs.docs.some(d => d.data().expiresAt > now)) throw new HttpsError('already-exists', '對方已經向你下了戰帖，先去應戰吧');
  // 同一對一季只打一場：勝點是拿來排賽季的，同一個好欺負的對手一直打，一天 5 場就能刷 15 點；
  // 兩個朋友互相讓分也一樣。看的是結算那一刻（doneAt）落在哪一季——勝點就是記在那一季。
  // 過期、放棄的不算：沒計分，等於沒打過
  const season = seasonOf(now);
  if ([...playedA.docs, ...playedB.docs].some(d => seasonOf(Number(d.data().doneAt ?? 0)) === season)) {
    throw new HttpsError('already-exists', `這季已經和他打過了，第 ${season + 1} 季（${taipeiMd(seasonStart(season + 1))} 起）可以再挑戰`);
  }
  const live = waiting.docs.filter(d => d.data().expiresAt > now);
  if (live.some(d => d.data().b === opp)) throw new HttpsError('already-exists', '你已經在等這位對手應戰了');
  if (live.length >= MAX_WAITING) throw new HttpsError('resource-exhausted', `同時最多等 ${MAX_WAITING} 位對手應戰，等他們回來吧`);

  const log = readLog(logSnap.data());
  const day = taipeiDate();
  const starts = log.startDay === day ? log.starts : 0;
  if (starts >= DAILY_STARTS) throw new HttpsError('resource-exhausted', `今天已經發起 ${DAILY_STARTS} 場了，明天再來`);

  const bid = randomBytes(10).toString('hex');
  const items = pickItems(new Set([...log.seen, ...readLog(oppLogSnap.data()).seen]), Math.random, canFill ? FILL_PER_BATTLE : 0);
  const md = me.data()!, td = them.data()!;
  const batch = db().batch();
  batch.set(db().doc(`battles/${bid}`), {
    a: uid, b: opp,
    aName: String(md.name ?? '學習者'), bName: String(td.name ?? '學習者'),
    aPhoto: String(md.photo ?? ''), bPhoto: String(td.photo ?? ''),
    // 雙方等級鎖在開戰這一刻（理由見檔頭）。沒測過是空字串
    aCefr: String(md.cefr ?? ''), bCefr: String(td.cefr ?? ''),
    status: 'pending', createdAt: now, expiresAt: now + TTL_MS,
  });
  batch.set(db().doc(`battleSecrets/${bid}`), { items, aStart: now });
  // B 的 seen 等他真的答完才記（battleSubmit）：沒應戰就過期的話他根本沒看過
  batch.set(db().doc(`arenaLog/${uid}`), { startDay: day, starts: starts + 1, seen: addSeen(log.seen, items) }, { merge: true });
  await batch.commit();
  return { id: bid, questions: publicQuestions(items), deadline: now + PLAY_MS };
});

export const battleSubmit = onCall(opts, async req => {
  const uid = requireUid(req);
  const id = typeof req.data?.id === 'string' ? req.data.id : '';
  if (!id) throw new HttpsError('invalid-argument', '缺少對戰編號');
  const picks = parsePicks(req.data?.picks);
  const now = Date.now();

  return db().runTransaction(async tx => {
    const ref = db().doc(`battles/${id}`);
    const sref = db().doc(`battleSecrets/${id}`);
    const [b, sec] = await Promise.all([tx.get(ref), tx.get(sref)]);
    if (!b.exists || !sec.exists) throw new HttpsError('not-found', '找不到這場對戰');
    const bd = b.data()!, sd = sec.data()!;
    const side: Side | null = bd.a === uid ? 'a' : bd.b === uid ? 'b' : null;
    if (!side) throw new HttpsError('permission-denied', '這不是你的對戰');

    const start: number | undefined = side === 'a' ? sd.aStart : sd.bStart;
    if (!start) throw new HttpsError('failed-precondition', '還沒開始答題');
    if (side === 'a' && bd.status !== 'pending') throw new HttpsError('failed-precondition', '你已經交過卷了');
    if (side === 'b' && sd.bPicks) throw new HttpsError('failed-precondition', '你已經交過卷了');
    if (side === 'b' && bd.status !== 'open') throw new HttpsError('failed-precondition', '這場挑戰已經過期');

    const ms = now - start;
    // 超時整份 0 分（理由見 PLAY_MS）
    const score = ms > PLAY_MS ? 0 : grade(sd.items, picks);

    // ---- A 交卷：等對方 ----
    if (side === 'a') {
      const logRef = db().doc(`arenaLog/${uid}`);
      const log = readLog((await tx.get(logRef)).data());
      tx.update(ref, { status: 'open', aScore: score, aMs: ms, expiresAt: now + TTL_MS });
      tx.update(sref, { aPicks: picks });
      tx.set(logRef, { recent: upsertRecent(log.recent, {
        id, opp: bd.b, oppName: bd.bName, result: 'waiting', my: score, their: null, delta: 0, at: now }) }, { merge: true });
      return { side, score, ms };
    }

    // ---- B 交卷：結算 ----
    const aLogRef = db().doc(`arenaLog/${bd.a}`);
    const bLogRef = db().doc(`arenaLog/${bd.b}`);
    const [aLogSnap, bLogSnap, aLeader, bLeader] = await Promise.all([
      tx.get(aLogRef), tx.get(bLogRef), tx.get(db().doc(`leaderboard/${bd.a}`)), tx.get(db().doc(`leaderboard/${bd.b}`)),
    ]);
    const aLog = readLog(aLogSnap.data()), bLog = readLog(bLogSnap.data());
    const outcome = decide(bd.aScore, bd.aMs, score, ms);
    const delta = eloDelta(aLog.rating, bLog.rating, outcome);
    const aRes: SideOutcome = outcome === 'a' ? 'win' : outcome === 'b' ? 'loss' : 'draw';
    const bRes: SideOutcome = outcome === 'b' ? 'win' : outcome === 'a' ? 'loss' : 'draw';
    // 等級差用開戰時鎖定的（理由見檔頭）。這個欄位加上之前開的場次沒有，退回排行榜上現在的
    const aCefr = bd.aCefr ?? aLeader.data()?.cefr, bCefr = bd.bCefr ?? bLeader.data()?.cefr;
    // 積分也要比對方低才算下剋上（理由見 arenaRules 的 effectiveGap）
    const gapA = effectiveGap(aCefr, bCefr, aLog.rating, bLog.rating);
    const A = applyResult(aLog, aRes, gapA, delta, now);
    const B = applyResult(bLog, bRes, -gapA, -delta, now);
    B.next.seen = addSeen(bLog.seen, sd.items);
    A.next.recent = upsertRecent(aLog.recent, { id, opp: bd.b, oppName: bd.bName, at: now, delta, my: bd.aScore, their: score,
      result: aRes, sp: A.sp, gek: A.gek });
    B.next.recent = upsertRecent(bLog.recent, { id, opp: bd.a, oppName: bd.aName, at: now, delta: -delta, my: score, their: bd.aScore,
      result: bRes, sp: B.sp, gek: B.gek });

    tx.update(ref, { status: 'done', bScore: score, bMs: ms, winner: outcome, aDelta: delta, bDelta: -delta,
      aRating: A.next.rating, bRating: B.next.rating, aSp: A.sp, bSp: B.sp, aGek: A.gek, bGek: B.gek, doneAt: now });
    tx.update(sref, { bPicks: picks });
    tx.set(aLogRef, A.next);
    tx.set(bLogRef, B.next);
    writePublic(tx, bd.a, A.next, aLeader.data());
    writePublic(tx, bd.b, B.next, bLeader.data());
    return { side, score, ms, theirScore: bd.aScore, theirMs: bd.aMs, outcome: bRes,
      delta: -delta, rating: B.next.rating,
      sp: B.sp, gek: B.gek, streak: B.next.streak, seasonSp: B.next.sp, season: B.next.season };
  });
});

/**
 * 每天清一次：
 * - 過期沒人應戰的 → expired，發起的人那邊的紀錄改成「對方沒應戰」
 * - 拿了題目卻一天沒交卷的 → abandoned（對方從頭到尾不會看到它）
 * - 退出排行榜的人，積分榜那一筆刪掉
 *
 * 用單一等號條件查、在記憶體裡比時間：狀態 + 時間的範圍查詢要另建複合索引，
 * 而 open 的場數本來就少。
 */
export const battleSweep = onSchedule(
  { schedule: '0 4 * * *', timeZone: 'Asia/Taipei', region: 'asia-east1', timeoutSeconds: 300, memory: '256MiB' },
  async () => {
    const now = Date.now();
    const [open, pending, arena] = await Promise.all([
      db().collection('battles').where('status', '==', 'open').get(),
      db().collection('battles').where('status', '==', 'pending').get(),
      db().collection('arena').select().get(),
    ]);
    let expired = 0, abandoned = 0, hidden = 0;
    for (const d of open.docs) {
      const x = d.data();
      if (x.expiresAt > now) continue;
      await db().runTransaction(async tx => {
        const logRef = db().doc(`arenaLog/${x.a}`);
        const log = readLog((await tx.get(logRef)).data());
        tx.update(d.ref, { status: 'expired' });
        const row = log.recent.find(r => r.id === d.id);
        if (row) tx.set(logRef, { recent: upsertRecent(log.recent, { ...row, result: 'expired' }) }, { merge: true });
      });
      expired++;
    }
    for (const d of pending.docs) {
      if (d.data().createdAt > now - 24 * 3600_000) continue;
      await d.ref.update({ status: 'abandoned' });
      abandoned++;
    }
    // 退出排行榜的人：leaderboard 那筆已經被本人刪了，積分榜這筆只有後端刪得掉
    const refs = arena.docs.map(d => db().doc(`leaderboard/${d.id}`));
    const leaders = refs.length ? await db().getAll(...refs) : [];
    for (const l of leaders) {
      if (l.exists) continue;
      await db().doc(`arena/${l.id}`).delete();
      hidden++;
    }
    const settled = await settleSeason(seasonOf(now) - 1);
    // 每次跑完記一筆：後台拿它確認排程有在跑。沒有這筆的話，排程停掉要到季末發不出牌才會發現
    await db().doc('ops/battleSweep').set({ at: now, expired, abandoned, hidden, settled, season: seasonOf(now) });
    console.log(`battleSweep: 過期 ${expired}、放棄 ${abandoned}、退出排行榜 ${hidden}、賽季結算 ${settled}`);
  },
);

/**
 * 賽季排名：勝點高的在前，同分比這季下剋上次數、再比勝場（只影響顯示順序，名次看 densePlaces）。
 * 至少打 SEASON_MIN_GAMES 場、而且有勝點才排得進來。
 */
export function rankSeason<R extends { st: SeasonStats; rating: number }>(rows: R[]): R[] {
  return rows
    .filter(r => r.st.sw + r.st.sl + r.st.sd >= SEASON_MIN_GAMES && r.st.sp > 0)
    .sort((x, y) => y.st.sp - x.st.sp || y.st.gek - x.st.gek || y.st.sw - x.st.sw || y.rating - x.rating);
}

/** 拿牌的人和名次：勝點前三個分數，同分並列（理由見 arenaRules 的 MEDALS） */
export function medalists<R extends { st: SeasonStats; rating: number }>(rows: R[]): (R & { place: number })[] {
  const ranked = rankSeason(rows);
  const places = densePlaces(ranked.map(r => r.st.sp));
  return ranked.map((r, i) => ({ ...r, place: places[i] })).filter(r => r.place <= MEDALS);
}

/**
 * 結算第 `season` 季：勝點前三個分數發金銀銅（同分並列），結果寫進 seasons/{季}（公開，畫面顯示上季得牌的人）。
 * 徽章只在下一季顯示（badgeActive），紀錄不刪。
 * 冪等：seasons/{季} 已經有 settledAt 就不再發，排程重跑或手動重跑都不會發兩次。
 * 回傳發了幾枚，0 代表這季已經結算過或沒人夠資格。
 */
export async function settleSeason(season: number): Promise<number> {
  if (season < 1) return 0;
  const sref = db().doc(`seasons/${season}`);
  if ((await sref.get()).data()?.settledAt) return 0;
  // 上一季的成績可能還在本欄（換季後還沒打過），也可能已經被搬進 prev（換季後打過了）
  const [cur, moved] = await Promise.all([
    db().collection('arena').where('season', '==', season).get(),
    db().collection('arena').where('prev.season', '==', season).get(),
  ]);
  const rows = new Map<string, { uid: string; st: SeasonStats; rating: number; name: string; photo: string }>();
  for (const d of cur.docs) {
    const x = d.data();
    rows.set(d.id, { uid: d.id, st: { ...emptySeason(season), ...pickSeason(x) }, rating: x.rating ?? START_RATING, name: x.name ?? '', photo: x.photo ?? '' });
  }
  for (const d of moved.docs) {
    const x = d.data();
    rows.set(d.id, { uid: d.id, st: { ...emptySeason(season), ...pickSeason(x.prev) }, rating: x.rating ?? START_RATING, name: x.name ?? '', photo: x.photo ?? '' });
  }
  const top = medalists([...rows.values()]);

  for (const r of top) {
    const badge: Badge = { season, place: r.place };
    await db().runTransaction(async tx => {
      const logRef = db().doc(`arenaLog/${r.uid}`);
      const pubRef = db().doc(`arena/${r.uid}`);
      const [log, pub] = await Promise.all([tx.get(logRef), tx.get(pubRef)]);
      const has = (xs: Badge[] | undefined) => (xs ?? []).some(b => b.season === season);
      const lb: Badge[] = log.data()?.badges ?? [];
      if (!has(lb)) tx.set(logRef, { badges: [...lb, badge] }, { merge: true });
      if (pub.exists) {
        const pb: Badge[] = pub.data()?.badges ?? [];
        if (!has(pb)) tx.update(pubRef, { badges: [...pb, badge].slice(-30) });
      }
    });
  }
  await sref.set({
    season, settledAt: Date.now(),
    top: top.map(r => ({ uid: r.uid, name: String(r.name).slice(0, 12), photo: String(r.photo).slice(0, 500),
      place: r.place, sp: r.st.sp, sw: r.st.sw, sl: r.st.sl, gek: r.st.gek })),
  });
  return top.length;
}

function pickSeason(x: any): Partial<SeasonStats> {
  if (!x) return {};
  const n = (v: unknown) => (typeof v === 'number' ? v : 0);
  return { sp: n(x.sp), sw: n(x.sw), sl: n(x.sl), sd: n(x.sd), gek: n(x.gek) };
}
