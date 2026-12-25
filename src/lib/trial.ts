import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * 免費試用的引導什麼時候自己跳出來（畫面在 ui/TrialSheet.tsx）。
 *
 * 試用本身是 App Store 的推薦優惠：在 Apple 的付款畫面確認、到期自動扣款。
 * 有沒有試用、幾天、這組 Apple ID 用過沒，全部問商店（lib/iap.ts 的 fetchTrialOffer）。
 *
 * - offer：**上完 2 堂（或讀物）才問**——還沒嘗到東西的人看到「試用會員」只會當成廣告；
 *   隔 3 天、最多 3 次，之後只剩他自己點得到的入口。
 * - ending：扣款前 48 小時內一次。取消要在結束前 24 小時，剩一天才講就來不及了。已經取消的不講。
 * - ended：試用結束而且沒續訂，之後第一次回來一次。
 */
export type TrialPrompt = 'offer' | 'ending' | 'ended';
const OFFER_AFTER = 2;
const OFFER_GAP = 3 * 86400_000;
const OFFER_MAX = 3;
const ENDING_WITHIN = 48 * 3600_000;

/** until：看過他在試用時記下的結束時間。試用結束後資格只剩「免費」，沒記的話分不出他試過 */
type Seen = { offers: number; lastOffer: number; until: number; ending: boolean; ended: boolean };
const seenKey = (uid: string) => `trialPrompt.v2.${uid}`;
async function readSeen(uid: string): Promise<Seen> {
  const base: Seen = { offers: 0, lastOffer: 0, until: 0, ending: false, ended: false };
  try { return { ...base, ...JSON.parse((await AsyncStorage.getItem(seenKey(uid))) ?? '{}') }; } catch { return base; }
}
const writeSeen = (uid: string, s: Seen) => AsyncStorage.setItem(seenKey(uid), JSON.stringify(s)).catch(() => {});

export type TrialState = {
  /** 商店說這組 Apple ID 還能試用 */
  offer: boolean;
  trialActive: boolean;
  member: boolean;
  /** 目前這一期的結束時間；試用中就是第一次扣款的時間 */
  expiresAt: number;
  /** 沒有取消自動續訂 */
  renews: boolean;
  completed: number;
  now?: number;
};

export async function duePrompt(uid: string, s: TrialState): Promise<TrialPrompt | null> {
  const now = s.now ?? Date.now();
  const seen = await readSeen(uid);
  if (s.trialActive) {
    if (seen.until !== s.expiresAt) { seen.until = s.expiresAt; await writeSeen(uid, seen); }
    const left = s.expiresAt - now;
    return s.renews && !seen.ending && left > 0 && left <= ENDING_WITHIN ? 'ending' : null;
  }
  if (s.member) {
    // 試用轉成付費了：之後退訂是退訂，不要再講「試用結束」
    if (seen.until && !seen.ended) { seen.ended = true; await writeSeen(uid, seen); }
    return null;
  }
  if (seen.until && seen.until <= now && !seen.ended) return 'ended';
  return s.offer && s.completed >= OFFER_AFTER && seen.offers < OFFER_MAX && now - seen.lastOffer >= OFFER_GAP ? 'offer' : null;
}

export async function markPrompt(uid: string, p: TrialPrompt) {
  const s = await readSeen(uid);
  if (p === 'offer') { s.offers += 1; s.lastOffer = Date.now(); }
  else s[p] = true;
  await writeSeen(uid, s);
}

/** 「還剩 2 天」「還剩 5 小時」 */
export function trialLeft(expiresAt: number, now = Date.now()): string {
  const h = Math.max(1, Math.ceil((expiresAt - now) / 3600_000));
  return h > 24 ? `還剩 ${Math.ceil(h / 24)} 天` : `還剩 ${h} 小時`;
}
