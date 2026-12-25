import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';
import type { EatFilter } from '../content/eats';

/**
 * 日本美食：後端 hpSearch 的包裝。HOT PEPPER 的 key 只在後端（理由見 functions/src/hotpepper.ts）。
 * 欄位定義和後端那份一樣，改的話兩邊一起改。
 */
export type HpShop = {
  id: string; name: string; kana: string; genre: string; genreCode: string; catch: string;
  budget: string; budgetAvg: string; access: string; station: string; address: string;
  photo: string; open: string; close: string; lat: number; lng: number; url: string; couponUrl: string;
  coupon: boolean; card: boolean; smoke: 'all' | 'some' | 'none' | 'unknown'; english: boolean;
  freeDrink: boolean; freeFood: boolean; privateRoom: boolean; lunch: boolean; midnight: boolean;
  course: boolean; capacity: number;
  subGenre: string; logo: string; smallArea: string; partyCapacity: number;
  shopCatch: string; budgetMemo: string; otherMemo: string; detailMemo: string; partyMemo: string;
  /** 設備欄位的原文，翻法在 content/eats.ts 的 FACILITIES */
  fac: Record<string, string>;
  /** 台灣旅客評價的彙總（後端從 eatStats 附上，沒人評過就沒有）。tags 是前幾名的 [標籤 key, 次數] */
  tw?: TwStats;
};
export type TwStats = { up: number; ok: number; down: number; n: number; tags: [string, number][] };
export type EatRec = 'up' | 'ok' | 'down';
export type HpResult = { shops: HpShop[]; total: number; page: number; more: boolean; cached: boolean;
  /** 營業中模式：這一頁從幾家裡篩出來的（全區有幾家開著算不出來） */
  scanned?: number };

async function call(data: object): Promise<HpResult> {
  try {
    return (await httpsCallable(functions, 'hpSearch')(data)).data as HpResult;
  } catch (e: any) {
    const code: string = e?.code ?? '';
    if (code.includes('unauthenticated')) throw new Error('請先登入');
    // 後端還沒部署時是 not-found／internal，對使用者都是「暫時拿不到」
    throw new Error('店家資料暫時拿不到，請稍後再試');
  }
}

/**
 * sort 'tw'：照台灣旅客推薦排（只列有人評過的店，篩選條件除了菜系都不吃）。
 * station＋range：改成以那個站為圓心找（content/eatStations.ts），結果由近到遠
 */
export const searchShops = (area: string, genre: string, filters: EatFilter[], special = '', page = 0, sort: 'hp' | 'tw' = 'hp',
  extra: { budget?: string; openNow?: boolean; station?: string; range?: number } = {}) =>
  call({ area, genre, filters, special, page, sort, ...extra });

/**
 * 剛評過的店的新彙總。清單是評價前載入的，評完按返回時那一列還是舊數字（看起來像沒送出去）；
 * 整份清單重抓會丟掉捲動位置和已載入的頁，所以只蓋掉那幾家
 */
export const twFresh = new Map<string, TwStats>();

/** 評一家店。同一人同一家再評是改評價。回新的彙總 */
export async function submitReview(shop: HpShop, area: string, rec: EatRec, tags: string[]): Promise<TwStats | undefined> {
  try {
    const r = await httpsCallable(functions, 'eatReview')({ shopId: shop.id, name: shop.name, genre: shop.genreCode, area, rec, tags });
    const tw = (r.data as { tw?: TwStats }).tw;
    if (tw) twFresh.set(shop.id, tw);
    return tw;
  } catch (e: any) {
    const code: string = e?.code ?? '';
    if (code.includes('resource-exhausted')) throw new Error(e.message || '今天評太多家了，明天再來吧');
    throw new Error('評價暫時送不出去，請稍後再試');
  }
}

/** 收藏的店點進來時拿最新資料（營業時間、優惠券會變）。找不到回 null：店收了 */
export const fetchShop = async (id: string) => (await call({ id })).shops[0] ?? null;
