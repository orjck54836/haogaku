import type { Word, MapQuizRecord } from '../state/data';

/**
 * 每個詞「他會不會」的單一來源。
 *
 * ## 為什麼要集中
 *
 * 「這個人認得哪些字」散在好幾份紀錄裡：單字本的熟練度、圖鑑實戰測驗的對錯……
 * 每個畫面各自去撈，判斷就會不一致——讀物說你還在練，單字本說你已熟記。
 * 之後的個人讀物（只用他會的字、混幾個還不會的）也要讀同一份，所以先收在這裡。
 *
 * ## 規則
 *
 * - **說得出**（can）：單字本熟練度 ≥ 3（和單字本「已熟記」同一條線），或圖鑑測驗答對過、最近一次也沒說不出來
 * - **還要練**（learning）：其餘收藏的字，和圖鑑測驗最近一次說不出來的字
 *
 * 圖鑑上最近一次說不出來的，單字本的 box 再高也算「還要練」——
 * 最近一次的失敗比很久以前的熟練度可信。反過來，圖鑑答對過的字就算單字本還是 box 0 也算說得出：
 * 那是他實際說出來過的，box 只代表複習排程還沒走到。
 */
export type WordState = 'can' | 'learning';

export type WordInfo = {
  state: WordState;
  /** 單字本裡的那筆（有收藏才有），畫面要講出處和熟練度時用 */
  saved?: Word;
  /** 圖鑑測驗最近一次說不出來 */
  mapMiss?: boolean;
};

export const MASTERED_BOX = 3;

export function wordStates(input: { words: Word[]; mapQuiz?: Record<string, MapQuizRecord> }): Map<string, WordInfo> {
  const m = new Map<string, WordInfo>();
  const maps = Object.values(input.mapQuiz ?? {});
  for (const r of maps) for (const ja of r.ok) m.set(ja, { state: 'can' });
  for (const w of input.words) {
    const prev = m.get(w.ja);
    m.set(w.ja, { state: w.box >= MASTERED_BOX || prev?.state === 'can' ? 'can' : 'learning', saved: w });
  }
  // 最後蓋：最近一次說不出來的，不管之前多熟都算還要練
  for (const r of maps) for (const ja of r.miss) m.set(ja, { ...m.get(ja), state: 'learning', mapMiss: true });
  return m;
}
