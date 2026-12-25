import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { getFirestore } from 'firebase-admin/firestore';
import { createHash } from 'crypto';
import { openState } from './hpHours';
import { stationById } from './eatStations';

/**
 * 日本美食（HOT PEPPER グルメ Webサービス）的代理。
 *
 * - **key 只放後端**：放手機上等於公開，被人拿去灌爆的話整個 key 會被 Recruit 停掉。
 * - **同一組條件全站共用快取**（`hpCache`，對 client 讀寫全關：rules 沒列＝全擋）。
 *   旅客查的就那幾個熱門區（新宿、難波…），每個人各打一次 API 沒有意義。
 *   只存 6 小時：店家會改營業時間、優惠券會下架；HOT PEPPER 的規約對長期保存資料
 *   的態度還沒逐條確認過，短期快取比較保險。
 * - **只收代碼、不收自由文字**：區域、菜系一律是 HOT PEPPER 的代碼格式，
 *   沒有 keyword 參數——不然它就是一支任何人都能用的免費日本店家搜尋 API。
 * - 回傳只留畫面用得到的欄位，並把「あり ：…」這種字串收斂成 boolean，
 *   手機端就不用懂 HOT PEPPER 的格式。
 */
const HOTPEPPER_KEY = defineSecret('HOTPEPPER_KEY');
const CACHE_MS = 6 * 3600 * 1000;
const PAGE = 20;
// 營業中模式一頁拿 100 家（API 上限）：篩完常常只剩一半以下，拿 20 家的話一頁只剩幾家
const OPEN_PAGE = 100;
/** 預算組合，和 content/eats.ts 的 EAT_BUDGETS 一樣。代碼是 HOT PEPPER 的預算マスタ */
const BUDGETS = ['B009,B010', 'B011,B001', 'B002,B003', 'B008,B015', 'B016,B017'];

type Smoke = 'all' | 'some' | 'none' | 'unknown';
export type HpShop = {
  id: string; name: string; kana: string; genre: string; genreCode: string; catch: string;
  budget: string; budgetAvg: string; access: string; station: string; address: string;
  photo: string; open: string; close: string; lat: number; lng: number; url: string; couponUrl: string;
  coupon: boolean; card: boolean; smoke: Smoke; english: boolean; freeDrink: boolean; freeFood: boolean;
  privateRoom: boolean; lunch: boolean; midnight: boolean; course: boolean; capacity: number;
  // 以下 2026-12-20 加：API 有的全部帶上（使用者的要求），畫面怎麼翻見 src/content/eats.ts 的 FACILITIES
  subGenre: string; logo: string; smallArea: string; partyCapacity: number;
  /** 店家自己寫的那一句主打（catch）。上面的 catch 是菜系那一欄的 catch，兩個常常不一樣 */
  shopCatch: string; budgetMemo: string; otherMemo: string; detailMemo: string; partyMemo: string;
  /** 設備欄位的**原文**（「あり ：…」「お子様連れ歓迎」）。翻譯放在手機端：對照表改了不必重新部署 */
  fac: Record<string, string>;
};
/** 原文照收的設備欄位。順序就是畫面上的順序 */
const FAC_KEYS = ['course', 'free_drink', 'free_food', 'private_room', 'horigotatsu', 'tatami', 'card', 'non_smoking', 'charter',
  'parking', 'barrier_free', 'show', 'karaoke', 'band', 'tv', 'lunch', 'midnight', 'english', 'pet', 'child', 'wifi'];

// 「あり ：和風個室で…」「利用可」這種寫法：開頭是肯定詞才算有
const yes = (v: unknown) => typeof v === 'string' && /^(あり|利用可|営業している)/.test(v);
const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
function smokeOf(v: unknown): Smoke {
  const x = s(v);
  if (x.startsWith('全面禁煙')) return 'all';
  if (x.startsWith('一部禁煙')) return 'some';
  if (x.startsWith('禁煙席なし')) return 'none';
  return 'unknown';
}

function trim(r: any): HpShop {
  return {
    id: s(r.id), name: s(r.name), kana: s(r.name_kana), genre: s(r.genre?.name), genreCode: s(r.genre?.code),
    catch: s(r.genre?.catch) || s(r.catch), budget: s(r.budget?.name), budgetAvg: s(r.budget?.average),
    access: s(r.mobile_access) || s(r.access), station: s(r.station_name), address: s(r.address),
    photo: s(r.photo?.pc?.l) || s(r.photo?.mobile?.l), open: s(r.open), close: s(r.close),
    lat: Number(r.lat) || 0, lng: Number(r.lng) || 0, url: s(r.urls?.pc), couponUrl: s(r.coupon_urls?.sp) || s(r.coupon_urls?.pc),
    // ktai_coupon 是 0 才是「有優惠券」（HOT PEPPER 的定義是反過來的）
    coupon: String(r.ktai_coupon) === '0',
    card: yes(r.card), smoke: smokeOf(r.non_smoking), english: yes(r.english),
    freeDrink: yes(r.free_drink), freeFood: yes(r.free_food), privateRoom: yes(r.private_room),
    lunch: yes(r.lunch), midnight: yes(r.midnight), course: yes(r.course), capacity: Number(r.capacity) || 0,
    subGenre: s(r.sub_genre?.name), logo: s(r.logo_image), smallArea: s(r.small_area?.name), partyCapacity: Number(r.party_capacity) || 0,
    shopCatch: s(r.catch), budgetMemo: s(r.budget_memo), otherMemo: s(r.other_memo), detailMemo: s(r.shop_detail_memo), partyMemo: s(r.wedding),
    fac: Object.fromEntries(FAC_KEYS.map(k => [k, s(r[k])]).filter(([, v]) => v)),
  };
}

const FILTERS = ['coupon', 'card', 'nonSmoking', 'english', 'freeDrink', 'lunch'] as const;
type Filter = (typeof FILTERS)[number];
const PARAM: Record<Filter, [string, string]> = {
  coupon: ['ktai_coupon', '0'], card: ['card', '1'], nonSmoking: ['non_smoking', '1'],
  english: ['english', '1'], freeDrink: ['free_drink', '1'], lunch: ['lunch', '1'],
};

export const hpSearch = onCall(
  // maxInstances 壓低：這支不花 AI 的錢，但被灌的話 Recruit 會停 key，整個功能就沒了。
  // invoker 明寫 public：2026-12-20 第一次部署時 CLI 沒替它開 Cloud Run 的呼叫權限，
  // 手機每次都被 Cloud Run 擋成 401（看起來像「請先登入」）。登入檢查由下面的 req.auth 負責
  { region: 'asia-east1', timeoutSeconds: 20, memory: '256MiB', maxInstances: 5, secrets: [HOTPEPPER_KEY], invoker: 'public' },
  async req => {
    if (!req.auth) throw new HttpsError('unauthenticated', '請先登入');
    const d = req.data ?? {};
    const area = typeof d.area === 'string' && /^Y\d{3}$/.test(d.area) ? d.area : '';
    const id = typeof d.id === 'string' && /^J\d{9}$/.test(d.id) ? d.id : '';
    if (!area && !id) throw new HttpsError('invalid-argument', '請選擇地區');
    const genre = typeof d.genre === 'string' && /^G\d{3}$/.test(d.genre) ? d.genre : '';
    const filters = Array.isArray(d.filters) ? FILTERS.filter(f => d.filters.includes(f)) : [];
    // 特集（HOT PEPPER 的 special，例「2000 円台含喝到飽的套餐」）。只收一個：API 收多個是「或」，畫面上做單選比較不會誤會
    const special = typeof d.special === 'string' && /^L[A-Z]\d{4}$/.test(d.special) ? d.special : '';
    const page = Math.min(Math.max(Math.floor(Number(d.page) || 0), 0), 9);
    // 預算：HOT PEPPER 的 budget 參數最多收兩個代碼（比的是平均預算）。只收白名單裡的組合
    const budget = typeof d.budget === 'string' && BUDGETS.includes(d.budget) ? d.budget : '';
    // 現在營業中：API 沒這個參數，一次拿 100 家再用營業時間文字篩（content/hpHours.ts）
    const openNow = d.openNow === true;
    // 離車站多遠：收站的 id（content/eatStations.ts），座標由後端查。只收代碼的原則和地區一樣
    const st = typeof d.station === 'string' ? stationById(d.station) : undefined;
    const range = st && [1, 2, 3].includes(Number(d.range)) ? Number(d.range) : 0;

    // 照台灣旅客推薦排：名單從我們自己的 eatStats 來，HOT PEPPER 只負責補店家資料
    if (d.sort === 'tw' && area && !id) return { ...(await twRanked(area, genre, page)), cached: false };

    const size = openNow && !id ? OPEN_PAGE : PAGE;
    const q = new URLSearchParams({ key: HOTPEPPER_KEY.value(), format: 'json', count: String(size), start: String(page * size + 1) });
    // 用 id 查單一家：收藏的店日後點進來要拿到最新的營業時間
    if (id) q.set('id', id);
    else {
      // 選了車站就用座標＋半徑取代地區：站常在兩區交界（心齋橋站的店一半算別區），用地區框住會漏掉。
      // 不指定 order 時 HOT PEPPER 位置搜尋預設由近到遠
      if (st && range) { q.set('lat', String(st.lat)); q.set('lng', String(st.lng)); q.set('range', String(range)); }
      else q.set('middle_area', area);
      if (genre) q.set('genre', genre);
      for (const f of filters) q.set(...PARAM[f]);
      if (special) q.set('special', special);
      if (budget) q.set('budget', budget);
    }

    const sig = id ? `id|${id}` : `${area}|${genre}|${filters.slice().sort().join(',')}|${special}|${budget}|${size}|${page}|${st && range ? `${st.id}@${range}` : ''}`;
    // key 帶版本：回傳欄位改過（v2 加了 fac、各種備註），不換版本的話 6 小時內會回出缺欄位的舊結果
    const ref = getFirestore().doc(`hpCache/${createHash('sha1').update(`v2|${sig}`).digest('hex').slice(0, 16)}`);
    const hit = await ref.get();
    // 推薦數不進快取：評價是即時的，快取 6 小時的話剛評完回到清單看不到自己那一票
    // 營業中的篩選在讀出來之後才做：快取存的是原始那 100 家，6 小時內時間過了照樣篩得對
    const finish = async (res: { shops: HpShop[]; total: number; page: number; more: boolean }, cached: boolean) => {
      const shops = openNow ? res.shops.filter(x => openState(x.open, x.close).state === 'open') : res.shops;
      // 營業中的 total 是「這一批 100 家裡有幾家開著」，不是全區：全區要把每一頁都抓下來才算得出來
      return { ...res, shops: await withTw(shops), scanned: openNow ? res.shops.length : undefined, cached };
    };
    if (hit.exists && Date.now() - (hit.data()!.at ?? 0) < CACHE_MS) return finish(hit.data()!.result, true);

    const r = await fetchHp(q);
    const shops: HpShop[] = (Array.isArray(r.shop) ? r.shop : []).map(trim).filter((x: HpShop) => x.id && x.name);
    const total = Number(r.results_available) || 0;
    const result = { shops, total, page, more: (page + 1) * size < total };
    await ref.set({ result, at: Date.now() }).catch(e => console.warn('hp cache failed', e));
    return finish(result, false);
  },
);

async function fetchHp(q: URLSearchParams): Promise<any> {
  let json: any;
  try {
    const res = await fetch(`https://webservice.recruit.co.jp/hotpepper/gourmet/v1/?${q}`);
    json = await res.json();
  } catch (e) {
    console.error('hotpepper fetch failed', e);
    throw new HttpsError('unavailable', '店家資料暫時拿不到，請稍後再試');
  }
  const r = json?.results;
  if (!r || r.error) {
    console.error('hotpepper error', JSON.stringify(r?.error ?? json).slice(0, 300));
    throw new HttpsError('unavailable', '店家資料暫時拿不到，請稍後再試');
  }
  return r;
}

// ───────────── 台灣旅客評價 ─────────────
//
// HOT PEPPER 沒有評價，Google 的星等要付費、也不是我們的特色。這裡是 App 自己累積的：
// 去過的人評「推薦／普通／不推」＋幾個標籤，角度是「對看不懂日文的台灣人友不友善」。
//
// - `eatReviews/{shopId}_{uid}`：一人一家一筆，改評價是覆蓋。
// - `eatStats/{shopId}`：彙總（推薦數、標籤數、店名、地區）。**兩個都只有後端寫**（rules 沒列＝全擋）：
//   彙總由 client 寫的話，改個 client 就能替自己的店灌票。client 也不直接讀，推薦數跟著 hpSearch 回去。
// - 訪客也能評（試用進來的人才是大多數），但每人一天最多 `REVIEW_DAILY` 家新評價，擋一個帳號洗一整區。

export const REVIEW_TAGS = ['patient', 'menu', 'solo', 'english', 'value', 'quick', 'wait', 'otoshi', 'smoke', 'cash', 'hard'] as const;
const RECS = ['up', 'ok', 'down'] as const;
type Rec = (typeof RECS)[number];
const REVIEW_DAILY = 10;

type Tw = { up: number; ok: number; down: number; n: number; tags: [string, number][] };
function twOf(x: any): Tw | undefined {
  if (!x || !x.n) return undefined;
  const tags = Object.entries((x.tags ?? {}) as Record<string, number>).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return { up: x.up ?? 0, ok: x.ok ?? 0, down: x.down ?? 0, n: x.n, tags };
}

async function withTw(shops: HpShop[]): Promise<(HpShop & { tw?: Tw })[]> {
  if (!shops.length) return shops;
  const db = getFirestore();
  const docs = await db.getAll(...shops.map(x => db.doc(`eatStats/${x.id}`))).catch(() => []);
  const by = new Map(docs.filter(x => x.exists).map(x => [x.id, twOf(x.data())]));
  return shops.map(x => (by.get(x.id) ? { ...x, tw: by.get(x.id) } : x));
}

/**
 * 這一區台灣旅客推薦的店。不用 orderBy：等式＋排序要建複合索引，而一區的評價目前只有個位數到幾百筆，
 * 全撈回來在記憶體排比較省事。哪天一區超過 300 家有評價，再改成索引查詢
 */
async function twRanked(area: string, genre: string, page: number) {
  const snap = await getFirestore().collection('eatStats').where('area', '==', area).limit(300).get();
  const rows = snap.docs.map(x => ({ id: x.id, ...(x.data() as any) }))
    .filter(x => x.n > 0 && (!genre || x.genre === genre))
    // 推薦多的在前；同票數看評過的人多寡，再看不推的少
    .sort((a, b) => (b.up - a.up) || (b.n - a.n) || (a.down - b.down));
  const slice = rows.slice(page * PAGE, page * PAGE + PAGE);
  if (!slice.length) return { shops: [], total: rows.length, page, more: false };
  const q = new URLSearchParams({ key: HOTPEPPER_KEY.value(), format: 'json', count: String(PAGE), id: slice.map(x => x.id).join(',') });
  const r = await fetchHp(q);
  const got = new Map(((Array.isArray(r.shop) ? r.shop : []) as any[]).map(trim).map(x => [x.id, x]));
  // HOT PEPPER 回來的順序不保證，照我們排好的順序放回去；收掉的店直接略過
  const shops = slice.map(x => got.get(x.id)).filter((x): x is HpShop => !!x);
  return { shops: await withTw(shops), total: rows.length, page, more: (page + 1) * PAGE < rows.length };
}

export const eatReview = onCall(
  { region: 'asia-east1', timeoutSeconds: 15, memory: '256MiB', maxInstances: 5, invoker: 'public' },
  async req => {
    if (!req.auth) throw new HttpsError('unauthenticated', '請先登入');
    const uid = req.auth.uid;
    const d = req.data ?? {};
    const shopId = typeof d.shopId === 'string' && /^J\d{9}$/.test(d.shopId) ? d.shopId : '';
    const rec = RECS.includes(d.rec) ? (d.rec as Rec) : null;
    if (!shopId || !rec) throw new HttpsError('invalid-argument', '評價內容有誤');
    const tags = Array.isArray(d.tags) ? REVIEW_TAGS.filter(t => d.tags.includes(t)) : [];
    const area = typeof d.area === 'string' && /^Y\d{3}$/.test(d.area) ? d.area : '';
    const genre = typeof d.genre === 'string' && /^G\d{3}$/.test(d.genre) ? d.genre : '';
    const name = typeof d.name === 'string' ? d.name.slice(0, 80) : '';

    const db = getFirestore();
    const revRef = db.doc(`eatReviews/${shopId}_${uid}`);
    const statRef = db.doc(`eatStats/${shopId}`);
    const quotaRef = db.doc(`eatReviewers/${uid}`);
    const day = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10); // 台北日期

    const stats = await db.runTransaction(async tx => {
      const [prev, stat, quota] = await Promise.all([tx.get(revRef), tx.get(statRef), tx.get(quotaRef)]);
      const q = quota.exists && quota.data()!.day === day ? (quota.data()!.n ?? 0) : 0;
      // 改自己的評價不算一次：上限擋的是「一口氣評很多家」，不是改主意
      if (!prev.exists && q >= REVIEW_DAILY) throw new HttpsError('resource-exhausted', `今天已經評了 ${REVIEW_DAILY} 家，明天再來吧`);

      const s = stat.exists ? (stat.data() as any) : { up: 0, ok: 0, down: 0, n: 0, tags: {} };
      const next = { up: s.up ?? 0, ok: s.ok ?? 0, down: s.down ?? 0, n: s.n ?? 0, tags: { ...(s.tags ?? {}) } as Record<string, number> };
      if (prev.exists) {
        const p = prev.data() as any;
        if (RECS.includes(p.rec)) next[p.rec as Rec] = Math.max(0, next[p.rec as Rec] - 1);
        for (const t of p.tags ?? []) next.tags[t] = Math.max(0, (next.tags[t] ?? 0) - 1);
      } else next.n += 1;
      next[rec] += 1;
      for (const t of tags) next.tags[t] = (next.tags[t] ?? 0) + 1;

      tx.set(revRef, { shopId, uid, rec, tags, at: Date.now() });
      // 店名、地區、菜系跟著存：照推薦排序時要用地區撈，後台也要看得出是哪家
      tx.set(statRef, { ...next, area: area || s.area || '', genre: genre || s.genre || '', name: name || s.name || '', at: Date.now() });
      if (!prev.exists) tx.set(quotaRef, { day, n: q + 1 });
      return next;
    });
    return { tw: twOf(stats) };
  },
);
