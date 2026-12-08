import { useCallback, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { useFocusEffect } from '@react-navigation/native';
import { db, functions } from './firebase';
import { useAuth } from '../state/auth';

/**
 * 排名賽的手機端。規則和理由都寫在 functions/src/arena.ts 檔頭；
 * 這裡只負責叫後端和讀那幾份唯讀的資料（arena、arenaLog、battles）。
 */

export const START_RATING = 1000;
/** 每題幾秒。後端的交卷期限（5 分鐘）是照 10 題 × 這個數字再留餘裕訂的，兩邊要一起改 */
export const SECONDS_PER_Q = 12;

export type BattleQuestion = { id: string; kana: string; choices: string[] };
export type StartResult = { id: string; questions: BattleQuestion[]; deadline: number };
export type SubmitResult = {
  side: 'a' | 'b'; score: number; ms: number;
  /** 以下只有應戰方（結算的那一方）才有 */
  theirScore?: number; theirMs?: number; outcome?: 'win' | 'loss' | 'draw'; delta?: number; rating?: number;
};

export type ArenaRow = { uid: string; name: string; jaName: string; photo: string; rating: number; w: number; l: number; d: number };
export type RecentRow = {
  id: string; opp: string; oppName: string;
  result: 'win' | 'loss' | 'draw' | 'waiting' | 'expired';
  my: number; their: number | null; delta: number; at: number;
};
export type ArenaLog = { rating: number; w: number; l: number; d: number; recent: RecentRow[] };
export type Battle = {
  id: string; a: string; b: string; aName: string; bName: string; aPhoto: string; bPhoto: string;
  status: 'pending' | 'open' | 'done' | 'expired' | 'abandoned';
  createdAt: number; expiresAt: number; aScore?: number; aMs?: number;
};

/** 後端的錯誤訊息是寫給使用者看的中文，直接拿來顯示；網路斷掉這種沒有訊息的才用通用句 */
export function battleError(e: any): string {
  const msg = typeof e?.message === 'string' ? e.message : '';
  if (e?.code === 'functions/unavailable' || e?.code === 'functions/deadline-exceeded' || !msg || /internal/i.test(msg)) {
    return '連不上伺服器，請確認網路後再試一次';
  }
  return msg;
}

export async function startBattle(arg: { opponent: string } | { id: string }): Promise<StartResult> {
  const r = await httpsCallable(functions, 'battleStart')(arg);
  return r.data as StartResult;
}

export async function submitBattle(id: string, picks: number[]): Promise<SubmitResult> {
  const r = await httpsCallable(functions, 'battleSubmit')({ id, picks });
  return r.data as SubmitResult;
}

export async function fetchArenaTop(n = 100): Promise<ArenaRow[]> {
  const snap = await getDocs(query(collection(db, 'arena'), orderBy('rating', 'desc'), limit(n)));
  return snap.docs.map(d => ({ uid: d.id, ...(d.data() as Omit<ArenaRow, 'uid'>) }));
}

export async function fetchArenaLog(uid: string): Promise<ArenaLog> {
  const s = await getDoc(doc(db, 'arenaLog', uid));
  const x = s.data() as Partial<ArenaLog> | undefined;
  return { rating: x?.rating ?? START_RATING, w: x?.w ?? 0, l: x?.l ?? 0, d: x?.d ?? 0, recent: Array.isArray(x?.recent) ? x!.recent : [] };
}

/**
 * 收到、還能應戰的戰帖。過期的由後端每天清一次，清之前那幾個小時要在這裡自己濾掉。
 * 兩個等號條件，不需要複合索引；規則那邊要求 a 或 b 是自己，這個查詢的 b 條件剛好滿足
 */
export async function fetchIncoming(uid: string): Promise<Battle[]> {
  const snap = await getDocs(query(collection(db, 'battles'), where('b', '==', uid), where('status', '==', 'open')));
  const now = Date.now();
  return snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Battle, 'id'>) }))
    .filter(b => b.expiresAt > now)
    .sort((x, y) => x.expiresAt - y.expiresAt);
}

/** 自己發起、還在等對方的 */
export async function fetchWaiting(uid: string): Promise<Battle[]> {
  const snap = await getDocs(query(collection(db, 'battles'), where('a', '==', uid), where('status', '==', 'open')));
  const now = Date.now();
  return snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Battle, 'id'>) })).filter(b => b.expiresAt > now);
}

/** 「剩 26 小時」：戰帖上要講還有多久，不然沒有急迫感，也不知道明天再看來不來得及 */
export function timeLeft(expiresAt: number): string {
  const h = Math.max(0, Math.floor((expiresAt - Date.now()) / 3600_000));
  return h >= 1 ? `剩 ${h} 小時` : '不到 1 小時';
}

/**
 * 首頁「排行榜」那格的「戰」標記用。回到畫面時重查，但 60 秒內不重複查：
 * 首頁一天被切回來幾十次，每次都查一遍沒有意義。
 */
let cache: { uid: string; at: number; n: number } | null = null;
export function useIncomingCount(): number {
  const { user } = useAuth();
  const [n, setN] = useState(0);
  const load = useCallback(() => {
    const uid = user?.uid;
    if (!uid) { setN(0); return; }
    if (cache && cache.uid === uid && Date.now() - cache.at < 60_000) { setN(cache.n); return; }
    fetchIncoming(uid)
      .then(xs => { cache = { uid, at: Date.now(), n: xs.length }; setN(xs.length); })
      // 規則還沒部署或離線：不掛標記就好，首頁不能因為這個跳錯
      .catch(() => {});
  }, [user?.uid]);
  // 進畫面那次也算 focus，不用另外在 useEffect 裡再查一次
  useFocusEffect(load);
  return n;
}

/** 打完一場或應戰之後，首頁的標記要馬上變，不能等 60 秒 */
export function invalidateIncoming() { cache = null; }
