import type { Word, MapQuizRecord } from '../state/data';
import { wordMapById } from '../content/wordMaps';
import type { SavedReport } from './reports';
import { jlptQuestions } from '../content/jlpt';
import { lessonRef } from '../content/curriculum';

/**
 * 學習者檔案：從這個人留在 App 裡的紀錄，挑出「他現在還不會的東西」。
 *
 * 通用的 AI 聊天 App 不知道你收藏過什麼、在哪一題錯過；這裡知道。
 * AI 功能要比得過它們，靠的就是這份東西——所以集中在這裡算一份，
 * 小考、之後的個人讀物、日記批改都讀它，不要各自去撈單字本和進度。
 *
 * 挑的都是「還不會」的：熟練度低的單字、答錯還沒補回來的題、會話裡反覆出現的毛病。
 * 已經會的東西拿來考，對他沒有用，也證明不了「她記得你」。
 */

/** 課程裡答錯的一題。存在 progress.misses，小考答對了就移掉 */
export type LessonMiss = {
  lessonId: string;
  /** 題目上的日文句子 */
  line: string;
  lineZh?: string;
  question: string;
  /** 正解選項的文字 */
  answer: string;
  at: number;
};

/** 最多留幾題。舊的錯題他多半已經在別的地方學會了，留太多只會一直考陳年舊帳 */
export const MAX_MISSES = 20;

/** 圖鑑錯詞在ゆい小考裡的 ref。和課程錯題的 missKey 放在同一個 resolved 陣列裡，加前綴分開 */
export const mapMissKey = (mapId: string, ja: string) => `map:${mapId}|${ja}`;

export const missKey = (m: Pick<LessonMiss, 'lessonId' | 'question' | 'line'>) => `${m.lessonId}|${m.question}|${m.line}`;

export type QuizItem = {
  /** `map`＝單字圖鑑實戰測驗答錯的詞。送後端時當 `word`（見 toServerKind） */
  kind: 'word' | 'miss' | 'jlpt' | 'weak' | 'map';
  /** 送給後端出題的內容 */
  text: string;
  /** 題目上的出處小標：「這題是從你的紀錄來的」要一眼看得到，這是整個功能的賣點 */
  from: string;
  /** 答完寫回用：單字是 ja，錯題是 missKey */
  ref: string;
  /** ゆい傳訊息邀請時點名用的那個詞 */
  name: string;
};

const md = (ms: number) => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()}`; };
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

/** 至少要幾筆才開放小考。後端也擋同一個數字（見 functions 的 aiQuiz） */
export const QUIZ_MIN = 3;

export function quizMaterial(input: {
  words: Word[];
  misses: LessonMiss[];
  jlpt: Record<string, boolean>;
  reports: SavedReport[];
  /** 單字圖鑑的實戰測驗紀錄（progress.mapQuiz）。舊的呼叫端沒帶也照常 */
  mapQuiz?: Record<string, MapQuizRecord>;
  /** 輪替用：同一份錯題，每天考的不一樣 */
  day?: number;
}): QuizItem[] {
  const day = input.day ?? Math.floor(Date.now() / 86400000);

  // 熟練度 0〜1 優先、快到期的優先。不夠三個才放寬到 2：考已經很熟的字是在浪費他的 30 秒
  const byNeed = (a: Word, b: Word) => a.due.localeCompare(b.due) || b.savedAt - a.savedAt;
  let weakWords = input.words.filter(w => w.box <= 1).sort(byNeed);
  if (weakWords.length < 3) weakWords = input.words.filter(w => w.box <= 2).sort(byNeed);
  const words: QuizItem[] = weakWords.slice(0, 4).map(w => ({
    kind: 'word', ref: w.ja, name: w.ja,
    text: `${w.ja}${w.kana && w.kana !== w.ja ? `（${w.kana}）` : ''}${w.zh ? `＝${w.zh}` : ''}`,
    from: `出自：你的單字本・${md(w.savedAt)} 收藏`,
  }));

  const misses: QuizItem[] = [...input.misses].sort((a, b) => b.at - a.at).slice(0, 3).map(m => {
    const r = lessonRef(m.lessonId);
    const where = r?.topic ? `「${r.topic.title}」` : '課程';
    return {
      kind: 'miss', ref: missKey(m), name: clip(m.answer, 10),
      text: `句子「${m.line}」${m.lineZh ? `（${m.lineZh}）` : ''}，題目「${m.question}」，正解「${m.answer}」`,
      from: `出自：你在${where}答錯的題`,
    };
  });

  // 日檢錯題沒有時間戳，用天數輪：每天考到不同的那兩題
  const wrongIds = Object.entries(input.jlpt).filter(([, ok]) => !ok).map(([id]) => id);
  const wrongQs = jlptQuestions.filter(q => wrongIds.includes(q.id));
  const jlpt: QuizItem[] = [0, 1].map(i => wrongQs[(day + i) % Math.max(1, wrongQs.length)])
    .filter((q, i, a) => q && a.indexOf(q) === i)
    .map(q => ({
      kind: 'jlpt', ref: q!.id, name: clip(q!.choices[0], 10),
      text: `${q!.level} 題目「${clip(q!.q, 80)}」，正解「${q!.choices[0]}」`,
      from: `出自：你在日檢 ${q!.level} 答錯的題`,
    }));

  // 只看最近 5 份分析，理由同 reports.ts 的 chatMemory：半年前的毛病拿出來考像在翻舊帳
  const seen = new Set<string>();
  const weak: QuizItem[] = [];
  for (const r of input.reports.slice(0, 5)) {
    for (const im of r.report.improvements) {
      if (weak.length >= 2 || !im.issue || seen.has(im.issue)) continue;
      seen.add(im.issue);
      weak.push({
        kind: 'weak', ref: im.issue, name: clip(im.better || im.issue, 10),
        text: `${clip(im.issue, 60)}${im.better ? ` → 較好的說法「${clip(im.better, 60)}」` : ''}`,
        from: '出自：你的 AI 會話分析',
      });
    }
  }

  // 圖鑑上自己說不出來的詞。最近考的圖鑑優先，最多 3 個：
  // 圖鑑是會員內容，讓它出現在ゆい的小考裡，才是「和你的紀錄連在一起」而不是一本獨立的書
  const maps: QuizItem[] = Object.entries(input.mapQuiz ?? {})
    .sort((a, b) => b[1].at - a[1].at)
    .flatMap(([id, r]) => {
      const m = wordMapById(id);
      if (!m) return [];
      return r.miss.map(ja => m.words.find(w => w[0] === ja)).filter(Boolean).map(w => ({
        kind: 'map' as const, ref: mapMissKey(id, w![0]), name: w![0],
        text: `${w![0]}${w![1] ? `（${w![1]}）` : ''}＝${w![2]}`,
        from: `出自：「${m.title}」圖鑑・實戰測驗答錯的詞`,
      }));
    })
    .filter(it => !words.some(w => w.ref === it.name))   // 單字本裡已經有的不重複出
    .slice(0, 3);

  return [...words, ...maps, ...misses, ...jlpt, ...weak].slice(0, 10);
}

/**
 * 後端只認 word／miss／jlpt／weak 四種（functions/src/quiz.ts 的 KINDS），不認的整筆丟掉。
 * 圖鑑的詞性質就是「還不熟的單字」，當 word 送上去：不用為了一個標籤重新部署後端，
 * 舊版後端也出得了題。出處小標和寫回看的是手機這邊的 kind，不受影響。
 */
export function toServerKind(kind: QuizItem['kind']): 'word' | 'miss' | 'jlpt' | 'weak' {
  return kind === 'map' ? 'word' : kind;
}
