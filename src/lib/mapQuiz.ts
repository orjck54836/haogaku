import type { MapWord, WordMap } from '../content/wordMaps';

/**
 * 單字圖鑑的「中翻日」測驗：看中文，用打字或說的答出日文。
 *
 * 為什麼是中翻日而不是選擇題：選擇題考的是「認得」，看圖鑑本身就做得到；
 * 會員內容要值得回 App 來，得是截圖做不到的事——自己把日文說出口。
 */

/** 一次考幾題。整張 18 題太長，中途就走了；10 題約兩分鐘 */
export const MAP_QUIZ_LEN = 10;

/**
 * 出題：**還沒答對過的詞優先**，不夠再補答對過的。
 * 不這樣排的話，考第三次還是一直出已經會的，學會數也不會往上爬。
 */
export function pickMapQuiz(map: WordMap, okBefore: string[], n = MAP_QUIZ_LEN): MapWord[] {
  const shuffle = <T,>(a: T[]) => a.map(x => [Math.random(), x] as const).sort((p, q) => p[0] - q[0]).map(p => p[1]);
  const fresh = shuffle(map.words.filter(w => !okBefore.includes(w[0])));
  const seen = shuffle(map.words.filter(w => okBefore.includes(w[0])));
  return [...fresh, ...seen].slice(0, Math.min(n, map.words.length));
}

/** 片假名轉平假名。說的和打的常常一個是片假名一個是平假名（ニキビ／にきび），兩個都算對 */
function toHira(s: string) {
  return s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/**
 * 比對前的正規化：全形半形、空白、標點、假名種類都不算差別。
 * 長音「ー」要留著：拿掉的話ボール和ボル就一樣了
 */
export function normalizeJa(s: string) {
  return toHira(s.normalize('NFKC')).replace(/[\s。、，,.！!？?・「」『』（）()〜~]/g, '');
}

/**
 * 對答案。詞形或讀音任一個對上就算對：打「肌荒れ」和「はだあれ」都是會這個詞。
 *
 * 語音辨識常在尾巴加東西（「ニキビです」「ニキビ。」），所以**包含正解、而且多出來的不超過 3 個字**也算對。
 * 不用更鬆的比對：差一個濁點就是另一個詞（かき／かぎ），放水等於教錯。
 * 辨識把假名轉成別的漢字（しゃもじ→杓文字）這種情況比對不出來，畫面另外給「算我答對」。
 */
export function isMapAnswer(answer: string, w: MapWord): boolean {
  const a = normalizeJa(answer);
  if (!a) return false;
  const targets = [w[0], w[1]].filter(Boolean).map(normalizeJa);
  return targets.some(t => a === t || (a.includes(t) && a.length - t.length <= 3));
}

/**
 * 情境對話的對答案：看「重點詞」有沒有說到，不比整句。
 * 整句比對太嚴：辨識錯一個助詞、說「です」說成「だ」都算錯，等於在罰願意開口的人。
 * key 的格式是「詞形|讀音」（見 content/mapDialogues.ts），兩個任一對上就算說到。
 */
export function talkHits(answer: string, keys: readonly string[]): boolean[] {
  const a = normalizeJa(answer);
  return keys.map(k => {
    const [form, read] = k.split('|');
    return !!a && [form, read].filter(Boolean).some(x => a.includes(normalizeJa(x!)));
  });
}
