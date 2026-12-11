import { BAND_RANK, BANDS, VocabItem, pickFromBand } from '../content/vocabBank';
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
 * 大多按「不認識」，所以猜中率給得比 1/4 低）。拼字題另有一組參數（FILL_HIT／FILL_GUESS）：
 * 猜中率幾乎是 0，但認得的字也不一定拼得出來。在格點上找讓 20 個作答最可能出現的 θ。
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
/**
 * 挖空拼字題：認得這個字的人，看著例句和翻譯拼得出來的機率。
 * 「認得」（看到會選意思）比「想得起來」容易，所以不是 1——當成 1 的話，
 * 拼不出來就被當作不認得，詞彙量會被拼字題拉低。
 */
const FILL_HIT = 0.4;
/*
 * 原本假設 0.85，2026-12-11 後台實測：最簡單的第 1 帶，選擇題答對 64%、拼字題只有 21%，
 * 反推回來約 0.35——從「看到認得」到「自己拼得出來」差的比想像大得多（假名要整串排對、還常是活用形）。
 * 用 0.85 的話拼錯幾乎等於不認得，本機模擬低估 20〜35%，8 個人有 3 個被測成 A1。
 * 改 0.4 後同一組模擬的中位數和真值差在 ±10% 內。樣本還小（30 天 7 人測完），之後數字多了再校一次。
 */
/** 不認得還拼對的機率：格子數固定、只有幾個干擾字，但要整串排對，幾乎猜不中 */
const FILL_GUESS = 0.03;

/** 第幾題（0 起算）是拼字題：一題選、一題拼，一半一半 */
export const isFillTurn = (n: number) => n % 2 === 1;
const THETA_MIN = 100;
const THETA_MAX = 16000;

/** given：選擇題選了哪個中文、拼字題拼了什麼（空字串＝按了不認識）。只給後台看，估算用不到 */
export type PlacementAnswer = { id: string; band: number; correct: boolean; kind?: 'choice' | 'fill'; given?: string };

/** 存進 placementLog 的一題：欄位名縮短，20 題 × 10 次都放在 users 那份文件裡 */
export type PlacementQ = { id: string; b: number; k: 'c' | 'f'; ok: boolean; g: string };

export type Cefr = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type PlacementResult = {
  at: number;
  vocab: number;
  cefr: Cefr;
  /** 這次考過的題目 id。下次重測優先避開（舊資料沒有） */
  seen?: string[];
};

/** 第一題從哪一帶開始。進階的人從第 4 帶起跳，省下三題他一定會的 */
export const startBand = (level: LevelId) => (level === 'L3' ? 4 : 2);

/** 答完一題之後下一題的帶 */
export const nextBand = (band: number, correct: boolean) =>
  Math.max(1, Math.min(BANDS, band + (correct ? 1 : -1)));

/**
 * 從這一帶抽一題沒考過的。那一帶考完了就往旁邊的帶借——
 * 一直答對的人會在第 8 帶停很久。
 * 同組（意思相近）的字不會兩個都出；`avoid` 是上一次測驗考過的字，優先不出：
 * 上次答完看過漢字和正解，重測又考同一個字，分數會虛高。
 */
export function pickItem(band: number, used: Set<string>, avoid: Set<string> = new Set(), rand = Math.random): VocabItem | null {
  for (let d = 0; d < BANDS; d++) {
    for (const b of d ? [band + d, band - d] : [band]) {
      if (b < 1 || b > BANDS) continue;
      const v = pickFromBand(b, used, avoid, rand);
      if (v) return v;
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
      const p = a.kind === 'fill' ? k * FILL_HIT + (1 - k) * FILL_GUESS : k + (1 - k) * GUESS;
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
export const CEFR_FLOOR: {
  cefr: Cefr; at: number; jlpt: string; desc: string;
  /** 列表標題用的短名。desc 太長，一行放不下 */
  name: string;
  /** 這一級做得到的事。寫成「看得懂／講得出」的具體場景，不寫「具備基礎能力」這種空話 */
  can: string[];
  /** 和下面一級差在哪。使用者最想知道的是「我再往上一級會變怎樣」，單看自己那格看不出來 */
  vsPrev: string;
}[] = [
  { cefr: 'A1', name: '入門', at: 0, jlpt: 'N5', desc: '認得打招呼、數字、日常最常見的東西',
    can: ['打招呼、自我介紹、數字、時間、價錢', '看得懂菜單和車站標示上最常見的字', '聽得懂放慢、一個字一個字說的簡單句子'],
    vsPrev: '起點。句子還要一個字一個字拼，聽到一長串就跟不上。' },
  { cefr: 'A2', name: '初級', at: 1500, jlpt: 'N4', desc: '旅行、購物、自我介紹的字都夠用',
    can: ['點餐、購物、問路、搭車可以自己來', '看得懂簡單的通知、LINE 訊息', '講得出「為什麼」「想要怎樣」'],
    vsPrev: '比 A1 多了「接得住對方回話」：不只把單字丟出去，能來回講兩三句。' },
  { cefr: 'B1', name: '中級', at: 3700, jlpt: 'N3', desc: '日常生活的話題大多跟得上',
    can: ['聊工作、興趣、過去的經驗', '讀得懂部落格、生活類文章（偶爾查字）', '日劇的日常對話抓得到大意'],
    vsPrev: '比 A2 多了「沒準備的話題也能聊」：旅行用語之外的生活話題都跟得上，敬語還會用錯。' },
  { cefr: 'B2', name: '中高級', at: 6000, jlpt: 'N2', desc: '新聞、職場的字開始看得懂',
    can: ['新聞、會議的內容抓得到重點', '能用日文工作、寫正式的 email', '對社會、經濟這類抽象話題說出自己的意見'],
    vsPrev: '比 B1 多了「正式場合」：新聞和職場的字看得懂，多數日本企業要求的就是這一級。' },
  { cefr: 'C1', name: '高級', at: 10000, jlpt: 'N1', desc: '論說文、書面語也難不倒你',
    can: ['報紙社論、論說文、小說都讀得下去', '依場合在敬語和口語之間切換', '慣用句、四字熟語大多認得'],
    vsPrev: '比 B2 多了「書面語和言外之意」：看得懂繞著彎說的話，寫得出有條理的長文。' },
  { cefr: 'C2', name: '精通', at: 15000, jlpt: 'N1 以上', desc: '連母語者都要想一下的字你也認得',
    can: ['專業、文學、古風的字也認得', '用字量接近受過高等教育的母語者', '能分辨近義詞之間細微的語感差別'],
    vsPrev: '比 C1 多了「冷僻字」：差別在母語者也少用的字，日常溝通上和 C1 幾乎看不出差異。' },
];

/** 各級的詞彙量區間，說明頁要用（「1,500〜3,700 字」） */
export function cefrRange(i: number) {
  const lo = CEFR_FLOOR[i].at;
  const hi = CEFR_FLOOR[i + 1]?.at;
  return hi ? `${lo.toLocaleString()}〜${hi.toLocaleString()} 字` : `${lo.toLocaleString()} 字以上`;
}

/**
 * 兩次測驗至少隔幾天。
 *
 * 原因有兩個：
 * 1. 詞彙量幾天內不會有看得出來的變化，而 20 題的誤差約 ±35%——
 *    隔天重測看到的差距幾乎全是運氣，「比上次少了 800 字」只會讓人洩氣。
 * 2. 結果會掛在排行榜上。不限次數的話，可以一直重測到運氣好測出高一級為止。
 * 第一次測不受限制；新手設定那一步也是第一次，不會被擋。
 */
export const RETEST_DAYS = 7;

/** 下一次可以測的時間；沒測過回 0（現在就能測） */
export const nextTestAt = (last: PlacementResult | null) =>
  last ? last.at + RETEST_DAYS * 86_400_000 : 0;

/** 「12/15（還有 5 天）」。已經可以測回 null */
export function retestLabel(last: PlacementResult | null, now = Date.now()): string | null {
  const at = nextTestAt(last);
  if (at <= now) return null;
  const d = new Date(at);
  const days = Math.ceil((at - now) / 86_400_000);
  return `${d.getMonth() + 1}/${d.getDate()}（還有 ${days} 天）`;
}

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
