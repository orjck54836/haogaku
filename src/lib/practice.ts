import { Lesson } from '../content/types';

/**
 * 課後跟ゆい演一次：上完主題課，ゆい扮演那個情境的對方，讓他用剛學的句子說說看。
 *
 * ## 為什麼要有這個
 *
 * 後台 2026-12-11：開 App 的人 88% 上課、69% 用 AI 會話，兩樣是最常用的，
 * 但彼此沒接上——課上完就走，D7 卡在 13%、D30 是 0。
 * 課學到的是「看得懂、選得出來」，會話才是「說得出來」；剛學完的那幾分鐘是最有話可說的時候。
 *
 * 只給主題課：五十音和文法課沒有「對方」可以演。
 */
export type PracticePhrase = { ja: string; zh: string };
export type Practice = { lessonId: string; title: string; phrases: PracticePhrase[] };

/**
 * 一場演幾句（使用者說幾句）。後端整場只扣 1 次、之後 4 次免費（PRACTICE_FREE），
 * 兩邊要一起改：手機多給一句，後端那句就會照一般會話再扣一次。
 * 4 句大約 2 分鐘，剛好夠把一堂課的情境走一遍，又短到上完課還願意多花這點時間
 */
export const PRACTICE_TURNS = 4;

/** 最多幾句。後端 learner 也只收這麼多；條子上再多就要橫向捲很久才找得到 */
export const PRACTICE_MAX = 6;

/**
 * 從這堂課挑出「他剛學的說法」。
 *
 * **選擇題的正解優先**：題目是「店員這樣問，你怎麼回」，正解一定是他這一方要說的話。
 * 講解卡的句子兩邊都有（「お弁当は温めますか？」是店員說的），排前面的話條子第一句就叫他念店員的台詞，
 * 所以只拿來補不夠的。正解要有假名（「店員在問什麼？」那種題目的選項是中文）、要有中文（`sub`）——
 * 條子上只有日文，初學者不知道什麼時候用。太長的不收：一整段念不出口，放在條子上只會被跳過。
 */
export function practicePhrases(lesson: Lesson): PracticePhrase[] {
  const out: PracticePhrase[] = [];
  const add = (ja: string | undefined, zh: string | undefined) => {
    const j = ja?.trim(); const z = zh?.trim();
    if (!j || !z || j.length > 30 || out.some(p => p.ja === j)) return;
    out.push({ ja: j, zh: z });
  };
  for (const s of lesson.steps) {
    const o = s.type === 'choice' ? s.options[s.answer] : undefined;
    if (o && /[\u3040-\u30ff]/.test(o.text)) add(o.text, o.sub);
  }
  for (const s of lesson.steps) if (s.type === 'learn') add(s.ja, s.zh);
  return out.slice(0, PRACTICE_MAX);
}

/** 這堂課能不能練：主題課、而且挑得出至少兩句（一句的話等於只是照念那一句） */
export function canPractice(lesson: Lesson, topicId?: string): boolean {
  return lesson.kind === 'gen' && !!topicId && practicePhrases(lesson).length >= 2;
}
