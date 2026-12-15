import { ChoiceStep, LevelId } from '../content/types';
import { allLessons } from '../content/curriculum';
import { routeFor, Chapter } from '../content/routes';
import type { Goal } from '../state/data';
import { LessonMiss, missKey } from './learner';
import { localLesson } from './useLesson';

/**
 * 章末總複習：走完一章後，把這章 4〜5 個主題的題目混在一起考 10 題，再混進他之前答錯的題。
 *
 * 2026-12-15 後台：重度使用者第一次就答對 87〜96%，一堂課 1〜3 分鐘。原因是每堂課的題目
 * 就是一分鐘前講解卡剛教的那幾句，考到的是「認得」不是「記得」。同一批題目隔幾天、
 * 不先看講解卡、四個主題混在一起考，難度自然就上來了，**不用生新內容**。
 * 另外錯題原本只有ゆい小考會用到，caylee 累積了 20 題沒人叫她回來補。
 *
 * 選項順序打亂：原題的正解位置他看過一次，同一題再考時不該靠「上次是第三個」答對。
 */

/** 一份幾題。和一堂課的題數（5〜8）相比多一點，但不到要分兩次做的長度 */
export const REVIEW_SIZE = 10;
/** 一份最多放幾題錯題。全塞錯題的話一份總複習只剩他最不會的東西，做完只有挫折 */
export const REVIEW_MISS_MAX = 4;

export type ReviewItem = {
  step: ChoiceStep;
  /** 原本那堂課。答錯時照樣記進 misses，答對錯題時用它移掉 */
  lessonId: string;
  topicId: string;
  /** 從他自己的錯題來的：畫面標「你之前答錯的題」，這是「記得你」的那一半 */
  miss?: { key: string; chapter: number };
};

/**
 * 存紀錄的 key。章的編號是畫面上的身分（路線改了就變），所以用目標＋這章第一個主題 id，
 * 和「存資料一律用主題 id」同一條規則
 */
export const reviewKey = (goal: Goal, ch: Pick<Chapter, 'topics'>) => `${goal}|${ch.topics[0]}`;

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** 打亂選項，正解的 index 跟著搬 */
function shuffleOptions(s: ChoiceStep): ChoiceStep {
  const order = shuffle(s.options.map((_, i) => i));
  return { ...s, options: order.map(i => s.options[i]), answer: order.indexOf(s.answer) };
}

type Pool = { step: ChoiceStep; lessonId: string; topicId: string };

function choicesOfTopic(topicId: string, level: LevelId): Pool[] {
  return allLessons
    .filter(r => r.topic?.id === topicId && r.lesson.kind === 'gen')
    .flatMap(r => (localLesson(r.lesson.id, level)?.steps ?? [])
      .filter((s): s is ChoiceStep => s.type === 'choice')
      .map(step => ({ step, lessonId: r.lesson.id, topicId })));
}

/**
 * 出一份第 n 章的總複習。
 * 錯題可以來自這章**和之前的章**：前幾章的錯題隔得越久越該拿出來，這章的排前面
 */
export function buildChapterReview(goal: Goal, n: number, level: LevelId, misses: LessonMiss[]): ReviewItem[] {
  const route = routeFor(goal);
  const ch = route?.[n - 1];
  if (!route || !ch) return [];

  const used = new Set<string>();
  const items: ReviewItem[] = [];

  // 錯題：比對回原本那一題（missKey 一樣），找不到的（課程內容重產過）就跳過
  const missItems = route.slice(0, n).flatMap((c, i) => {
    const byKey = new Map(c.topics.flatMap(tid => choicesOfTopic(tid, level))
      .map(p => [missKey({ lessonId: p.lessonId, question: p.step.question, line: p.step.line }), p] as const));
    return misses.flatMap(m => {
      const key = missKey(m);
      const p = byKey.get(key);
      return p ? [{ ...p, miss: { key, chapter: i + 1 } }] : [];
    });
  });
  missItems.sort((a, b) => b.miss.chapter - a.miss.chapter);
  for (const it of missItems.slice(0, REVIEW_MISS_MAX)) {
    used.add(it.miss.key);
    items.push(it);
  }

  // 其他題輪流從每個主題拿：只從一個主題抽的話，一份總複習可能有一半是便利商店
  const pools = ch.topics.map(tid => shuffle(choicesOfTopic(tid, level)
    .filter(p => !used.has(missKey({ lessonId: p.lessonId, question: p.step.question, line: p.step.line })))));
  let i = 0;
  while (items.length < REVIEW_SIZE && pools.some(p => p.length)) {
    const p = pools[i++ % pools.length].shift();
    if (p) items.push(p);
  }

  return shuffle(items).map(it => ({ ...it, step: shuffleOptions(it.step) }));
}
