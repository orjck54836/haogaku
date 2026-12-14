/**
 * 只留下要唸出來的日文。
 *
 * 課程的情境題把中文敘述和日文台詞寫在同一行（「店員問你「お弁当、温めますか?」,你想請他加熱。」），
 * 整行送進日文 TTS 的話，中文會被用日文音讀唸出來——畫面上寫的是一回事、耳朵聽到的是另一回事，
 * 學習者會以為那串怪音是日文。2026-12-15 查到 40 句是這樣，而且進到那一步就自動播。
 *
 * 規則：先看整句有沒有日文不用的字（你、們、說…），沒有就是日文、整句照唸。
 * 有的話照標點和引號切成小段，**有假名的段落才唸**：中文沒有假名，日文台詞幾乎一定有。
 * 不拿字表去判斷每一段：「時」「何」「車」兩邊都用，只有整句層級才判斷得出來。
 */

const KANA = /[ぁ-ゖァ-ヺー]/;
/**
 * 日文不用的字：中文專用的字，和寫法跟日文新字體不同的繁體字（說／会、對／対、來／来…）。
 * 只要有一個，那一段就是中文。只收確定日文不會出現的：「我」（我慢）、「問」（質問）、「開」「買」「確認」「給」「現」「個」「過」
 * 日文天天在用，收進來的話「口座を開設したいです」整句會被當成中文、一個字都不唸
 */
const ZH_ONLY = /[你們嗎呢這麼說讓還裡她妳哪啊吧嗯喔吃對會來從點覺聽號錢邊關傳歡樂體戲單實寫圖應經當處總雖歲讀舉帶]/;
/** 切段用：句讀。引號另外處理 */
const PUNCT = /([、。，,．.！!？?：:；;\n])/;
const OPEN = '「『（(';
const CLOSE = '」』）)';

/** 把一段（引號外，或一整組引號裡）的文字切成小段，留下 keep 說要留的，句讀換成日文的停頓 */
function pieces(text: string, keep: (seg: string) => boolean): string {
  // 數字裡的逗號和小數點不是句讀：「1,100円」切開會只唸到「100円」
  const parts = text.replace(/(\d)([,.])(?=\d)/g, (_, d, c) => d + (c === ',' ? '\uE000' : '\uE001')).split(PUNCT)
    .map(p => p.replace(/\uE000/g, ',').replace(/\uE001/g, '.'));
  let out = '';
  for (let i = 0; i < parts.length; i += 2) {
    const seg = parts[i].trim();
    const sep = parts[i + 1] ?? '';
    if (!seg || !keep(seg)) continue;
    const pause = /[、，,：:；;]/.test(sep) ? '、' : /[。．.！!？?\n]/.test(sep) ? (/[！!]/.test(sep) ? '！' : /[？?]/.test(sep) ? '？' : '。') : '';
    out += seg + pause;
  }
  return out;
}

export function speakableJa(raw: string): string {
  // 填空題的空格（「野菜を（　）」）不是內容，唸出來是一段怪停頓
  const text = raw.replace(/[（(][\s　]*[)）]/g, '').replace(/[＿_]{2,}/g, '');
  // 沒有中文專用字的就是日文，整句照唸：「東京、大阪に行きます」的「東京」沒有假名，但不能拿掉
  if (!ZH_ONLY.test(text)) return text;
  // 切成「引號外」和「一組引號裡」。引號裡的是台詞：整組有假名就是日文台詞，
  // 裡面沒假名的小段（「明日、来られますか」的「明日」）也要留；整組沒假名（「我會去」）就是中文。
  // 引號外的是敘述：一小段有假名、又沒有中文專用字才是日文（「田中さん邀你」有假名，但是中文）
  let out = '';
  let buf = '';
  let depth = 0;
  const flush = (quoted: boolean) => {
    if (quoted) {
      if (KANA.test(buf)) out += pieces(buf, seg => !ZH_ONLY.test(seg)) || '';
    } else {
      out += pieces(buf, seg => KANA.test(seg) && !ZH_ONLY.test(seg));
    }
    buf = '';
  };
  for (const ch of text) {
    if (OPEN.includes(ch)) { if (depth === 0) flush(false); else buf += ch; depth++; continue; }
    if (CLOSE.includes(ch) && depth > 0) { depth--; if (depth === 0) { flush(true); out = out.replace(/[、]$/, '') + (/[。！？]$/.test(out) ? '' : '、'); } else buf += ch; continue; }
    buf += ch;
  }
  flush(depth > 0);
  // 拿掉中文之後可能留下連續的停頓、開頭或結尾的頓號
  return out.replace(/、+(?=[。！？]|$)/g, '').replace(/^、+/, '').replace(/、{2,}/g, '、').trim();
}
