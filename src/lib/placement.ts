import { BAND_RANK, BANDS, VocabItem, vocabOfBand } from '../content/vocabBank';
import type { LevelId } from '../content/types';

/**
 * 程度測驗：20 題估出詞彙量，再換算成 CEFR 和日檢的對照。
 *
 * ## 出題：上下樓梯
 *
 * 從中間的帶開始，答對往難一帶走、答錯（或按「不認識」）往簡單一帶走。
 * 20 題會集中在他「剛好會、剛好不會」的那一段——那裡的每一題資訊量最大。
 * 平均抽 8 帶的話，一個初學者有一半的題目是他完全看不懂的字，量不出東西又很挫折。
 *
 * ## 估算：最大概似
 *
 * 假設認得一個字的機率隨它的常用度名次 r 下降：P(認得) = 1 / (1 + (r/θ)^K)，
 * θ 就是「認得一半」的那個名次。答對的機率再加上猜中的部分（答不出來的人
 * 大多按「不認識」，所以猜中率給得比 1/4 低）。在格點上找讓 20 個作答最可能出現的 θ。
 * 詞彙量是這條曲線底下的面積：θ × (π/K) / sin(π/K)。
 *
 * 用模型而不是「每帶答對率 × 帶寬」加總：樓梯法每帶只考到兩三題甚至沒考，
 * 直接加總的話一題的運氣就能讓結果跳一千字。
 */

export const PLACEMENT_QUESTIONS = 20;
/** 曲線的陡度。越大代表「會」和「不會」的分界越乾脆 */
const K = 2.5;
/** 答不出來還答對的機率。有「不認識」可以按，亂猜的人比四選一的 1/4 少 */
const GUESS = 0.15;
const THETA_MIN = 100;
const THETA_MAX = 16000;

export type PlacementAnswer = { id: string; band: number; correct: boolean };

export type Cefr = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type PlacementResult = {
  at: number;
  vocab: number;
  cefr: Cefr;
};

/** 第一題從哪一帶開始。進階的人從第 4 帶起跳，省下三題他一定會的 */
export const startBand = (level: LevelId) => (level === 'L3' ? 4 : 2);

/** 答完一題之後下一題的帶 */
export const nextBand = (band: number, correct: boolean) =>
  Math.max(1, Math.min(BANDS, band + (correct ? 1 : -1)));

/**
 * 從這一帶抽一題沒考過的。那一帶考完了就往旁邊的帶借——
 * 一直答對的人會在第 8 帶停很久，那一帶只有 12 個字。
 */
export function pickItem(band: number, used: Set<string>, rand = Math.random): VocabItem | null {
  for (let d = 0; d < BANDS; d++) {
    for (const b of d ? [band + d, band - d] : [band]) {
      if (b < 1 || b > BANDS) continue;
      const pool = vocabOfBand(b).filter(v => !used.has(v.id));
      if (pool.length) return pool[Math.floor(rand() * pool.length)];
    }
  }
  return null;
}

const known = (rank: number, theta: number) => 1 / (1 + Math.pow(rank / theta, K));

/** θ 的最大概似估計 */
export function estimateTheta(answers: PlacementAnswer[]): number {
  let best = THETA_MIN, bestLL = -Infinity;
  // 對數格點：100 到 16000 之間分 200 格，每格差約 2.6%
  for (let i = 0; i <= 200; i++) {
    const theta = THETA_MIN * Math.pow(THETA_MAX / THETA_MIN, i / 200);
    let ll = 0;
    for (const a of answers) {
      const k = known(BAND_RANK[a.band], theta);
      const p = k + (1 - k) * GUESS;
      ll += Math.log(a.correct ? p : 1 - p);
    }
    if (ll > bestLL) { bestLL = ll; best = theta; }
  }
  return best;
}

export function estimateVocab(answers: PlacementAnswer[]): number {
  const theta = estimateTheta(answers);
  const area = theta * (Math.PI / K) / Math.sin(Math.PI / K);
  // 取整：估出來的數字本來就有幾百字的誤差，寫到個位數是假精確
  return area < 1000 ? Math.round(area / 50) * 50 : Math.round(area / 100) * 100;
}

/**
 * 詞彙量 → CEFR。門檻對齊日檢各級常見的詞彙量估計（N5 約 800、N4 約 1500、
 * N3 約 3700、N2 約 6000、N1 約 10000），再照 JF 日本語教育スタンダード
 * 慣用的對應（N5≈A1、N4≈A2、N3≈B1、N2≈B2、N1≈C1）切。
 * 這只量詞彙，不量文法、聽力和口說——畫面上要講清楚。
 */
export const CEFR_FLOOR: { cefr: Cefr; at: number; jlpt: string; desc: string }[] = [
  { cefr: 'A1', at: 0, jlpt: 'N5', desc: '認得打招呼、數字、日常最常見的東西' },
  { cefr: 'A2', at: 1500, jlpt: 'N4', desc: '旅行、購物、自我介紹的字都夠用' },
  { cefr: 'B1', at: 3700, jlpt: 'N3', desc: '日常生活的話題大多跟得上' },
  { cefr: 'B2', at: 6000, jlpt: 'N2', desc: '新聞、職場的字開始看得懂' },
  { cefr: 'C1', at: 10000, jlpt: 'N1', desc: '論說文、書面語也難不倒你' },
  { cefr: 'C2', at: 15000, jlpt: 'N1 以上', desc: '連母語者都要想一下的字你也認得' },
];

export function cefrOf(vocab: number) {
  let r = CEFR_FLOOR[0];
  for (const c of CEFR_FLOOR) if (vocab >= c.at) r = c;
  return r;
}

/** A1 底下還分得出「連 N5 都還沒到」：講「約 N5」會讓剛開始學的人以為自己已經到了 */
export function jlptLabel(vocab: number) {
  return vocab < 800 ? 'N5 以前' : cefrOf(vocab).jlpt;
}

/** 建議的學習程度：B1 以上用進階 */
export const suggestedLevel = (cefr: Cefr): LevelId =>
  cefr === 'A1' || cefr === 'A2' ? 'L2' : 'L3';

/** 每一帶的答對情況，結果頁畫長條用 */
export function bandSummary(answers: PlacementAnswer[]) {
  const out: { band: number; asked: number; right: number }[] = [];
  for (let b = 1; b <= BANDS; b++) {
    const xs = answers.filter(a => a.band === b);
    out.push({ band: b, asked: xs.length, right: xs.filter(a => a.correct).length });
  }
  return out;
}
