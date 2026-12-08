import { onCall, HttpsError, CallableRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { getFirestore, Firestore, Transaction } from 'firebase-admin/firestore';
import { randomBytes } from 'crypto';
import { vocabById, vocabOfBand } from './vocabBank';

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

function requireUid(req: CallableRequest) {
  if (!req.auth) throw new HttpsError('unauthenticated', '請先登入');
  return req.auth.uid;
}

// ---------- 純函式 ----------

export type Item = { id: string; order: number[] };

function shuffle<X>(xs: X[]): X[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 照 BAND_PLAN 每帶抽一個不重複的字，選項順序也在這裡決定——兩個人看到的要一模一樣 */
export function pickItems(): Item[] {
  const used = new Set<string>();
  return BAND_PLAN.map(b => {
    const pool = vocabOfBand(b).filter(v => !used.has(v.id));
    const v = pool[Math.floor(Math.random() * pool.length)];
    used.add(v.id);
    return { id: v.id, order: shuffle([0, 1, 2, 3]) };
  });
}

/** 給手機的題目：只有假名和打亂後的選項，不帶哪個是正解 */
export function publicQuestions(items: Item[]) {
  return items.map(it => {
    const v = vocabById(it.id)!;
    return { id: it.id, kana: v.kana, choices: it.order.map(i => v.choices[i]) };
  });
}

/** picks[i] 是第 i 題選了畫面上第幾個（-1 是時間到）。order[pick] === 0 就是正解 */
export function grade(items: Item[], picks: number[]): number {
  return items.reduce((n, it, i) => n + (it.order[picks[i]] === 0 ? 1 : 0), 0);
}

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

function parsePicks(v: unknown): number[] {
  if (!Array.isArray(v) || v.length !== QUESTIONS) throw new HttpsError('invalid-argument', '作答格式不對');
  return v.map(x => (Number.isInteger(x) && x >= -1 && x <= 3 ? (x as number) : -1));
}

// ---------- 資料 ----------

type Side = 'a' | 'b';
type RecentRow = {
  id: string; opp: string; oppName: string;
  /** waiting：等對方應戰；expired：對方沒應戰，不計分 */
  result: 'win' | 'loss' | 'draw' | 'waiting' | 'expired';
  my: number; their: number | null; delta: number; at: number;
};
type ArenaLog = {
  rating: number; w: number; l: number; d: number;
  startDay: string; starts: number;
  recent: RecentRow[];
};

const emptyLog = (): ArenaLog => ({ rating: START_RATING, w: 0, l: 0, d: 0, startDay: '', starts: 0, recent: [] });
const readLog = (x: FirebaseFirestore.DocumentData | undefined): ArenaLog => ({ ...emptyLog(), ...(x ?? {}) });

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
    rating: log.rating, w: log.w, l: log.l, d: log.d, updatedAt: Date.now(),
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
        if (!sd.bStart) tx.update(sref, { bStart: now });
      }
      const started = side === 'a' ? sd.aStart : (sd.bStart ?? now);
      return { id, questions: publicQuestions(sd.items), deadline: started + PLAY_MS };
    });
  }

  const opp = typeof req.data?.opponent === 'string' ? req.data.opponent : '';
  if (!opp || opp === uid) throw new HttpsError('invalid-argument', '挑戰對象不對');

  const [me, them, logSnap, waiting, theirs] = await Promise.all([
    db().doc(`leaderboard/${uid}`).get(),
    db().doc(`leaderboard/${opp}`).get(),
    db().doc(`arenaLog/${uid}`).get(),
    // 兩個等號條件，不需要另建複合索引
    db().collection('battles').where('a', '==', uid).where('status', '==', 'open').get(),
    db().collection('battles').where('a', '==', opp).where('b', '==', uid).where('status', '==', 'open').get(),
  ]);
  // 自己也要在榜上：你的名字會出現在對方的「收到挑戰」裡，退出排行榜的人不該被看到
  if (!me.exists) throw new HttpsError('failed-precondition', '要先加入排行榜才能參加排名賽（我的 → 學習設定 → 排行榜）');
  if (!them.exists) throw new HttpsError('failed-precondition', '對方目前不在排行榜上');
  if (theirs.docs.some(d => d.data().expiresAt > now)) throw new HttpsError('already-exists', '對方已經向你下了戰帖，先去應戰吧');
  const live = waiting.docs.filter(d => d.data().expiresAt > now);
  if (live.some(d => d.data().b === opp)) throw new HttpsError('already-exists', '你已經在等這位對手應戰了');
  if (live.length >= MAX_WAITING) throw new HttpsError('resource-exhausted', `同時最多等 ${MAX_WAITING} 位對手應戰，等他們回來吧`);

  const log = readLog(logSnap.data());
  const day = taipeiDate();
  const starts = log.startDay === day ? log.starts : 0;
  if (starts >= DAILY_STARTS) throw new HttpsError('resource-exhausted', `今天已經發起 ${DAILY_STARTS} 場了，明天再來`);

  const bid = randomBytes(10).toString('hex');
  const items = pickItems();
  const md = me.data()!, td = them.data()!;
  const batch = db().batch();
  batch.set(db().doc(`battles/${bid}`), {
    a: uid, b: opp,
    aName: String(md.name ?? '學習者'), bName: String(td.name ?? '學習者'),
    aPhoto: String(md.photo ?? ''), bPhoto: String(td.photo ?? ''),
    status: 'pending', createdAt: now, expiresAt: now + TTL_MS,
  });
  batch.set(db().doc(`battleSecrets/${bid}`), { items, aStart: now });
  batch.set(db().doc(`arenaLog/${uid}`), { startDay: day, starts: starts + 1 }, { merge: true });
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
    const aNext: ArenaLog = { ...aLog, rating: aLog.rating + delta,
      w: aLog.w + (outcome === 'a' ? 1 : 0), l: aLog.l + (outcome === 'b' ? 1 : 0), d: aLog.d + (outcome === 'draw' ? 1 : 0),
      recent: upsertRecent(aLog.recent, { id, opp: bd.b, oppName: bd.bName, at: now, delta, my: bd.aScore, their: score,
        result: outcome === 'a' ? 'win' : outcome === 'b' ? 'loss' : 'draw' }) };
    const bNext: ArenaLog = { ...bLog, rating: bLog.rating - delta,
      w: bLog.w + (outcome === 'b' ? 1 : 0), l: bLog.l + (outcome === 'a' ? 1 : 0), d: bLog.d + (outcome === 'draw' ? 1 : 0),
      recent: upsertRecent(bLog.recent, { id, opp: bd.a, oppName: bd.aName, at: now, delta: -delta, my: score, their: bd.aScore,
        result: outcome === 'b' ? 'win' : outcome === 'a' ? 'loss' : 'draw' }) };

    tx.update(ref, { status: 'done', bScore: score, bMs: ms, winner: outcome, aDelta: delta, bDelta: -delta,
      aRating: aNext.rating, bRating: bNext.rating, doneAt: now });
    tx.update(sref, { bPicks: picks });
    tx.set(aLogRef, aNext);
    tx.set(bLogRef, bNext);
    writePublic(tx, bd.a, aNext, aLeader.data());
    writePublic(tx, bd.b, bNext, bLeader.data());
    return { side, score, ms, theirScore: bd.aScore, theirMs: bd.aMs, outcome: outcome === 'b' ? 'win' : outcome === 'a' ? 'loss' : 'draw',
      delta: -delta, rating: bNext.rating };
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
    console.log(`battleSweep: 過期 ${expired}、放棄 ${abandoned}、退出排行榜 ${hidden}`);
  },
);
