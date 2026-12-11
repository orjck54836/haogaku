/**
 * 產生後台用的題目對照表 public/admin/lessons.json。
 *
 * 用法（在專案根目錄）：npm run admin-lessons
 *
 * 為什麼要有：lessonStats 只記「課程｜第幾步｜選了第幾個」，後台只看得到「第 3 步答錯 12 次」，
 * 要知道那是哪一題、大家選了哪個錯的，得回頭翻 2.7MB 的 lessons.json。
 * 這裡把每堂課的題目、選項、正解抽出來，後台直接對上去。
 *
 * **選內容的規則必須和 `src/lib/useLesson.ts` 一模一樣**：初級有手寫版就用手寫版，
 * 否則用打包的、找不到再退到另一階。對錯一階的話，後台會把 A 題的錯誤次數貼在 B 題上，
 * 比沒有對照表更糟。改了 useLesson 要回來改這裡，然後重跑、重新部署 hosting。
 *
 * 只收題目（choice），講解卡沒有對錯可看。題目文字照畫面一樣清掉括號注音。
 * 雲端現場產生、沒打包進 App 的課程對不到，後台會顯示「（題目內容不在對照表）」。
 */
import fs from 'fs';
import path from 'path';
import { allLessons } from '../src/content/curriculum';
import { stripFurigana } from '../src/lib/furigana';
import type { Step, LevelId } from '../src/content/types';
import bundledJson from '../src/content/generated/lessons.json';
import { readings, readingLessonId } from '../src/content/readings';

const bundled = bundledJson as unknown as Record<string, Step[]>;
const fallback: Record<LevelId, LevelId[]> = { L2: ['L2', 'L3'], L3: ['L3', 'L2'] };
const fromBundle = (topicId: string, kind: string, level: LevelId) => {
  for (const l of fallback[level]) { const s = bundled[`${topicId}|${kind}|${l}`]; if (s?.length) return s; }
  return null;
};

type Q = { q: string; line: string; opts: string[]; a: number };
/** 步驟序號 → 題目。用物件不用陣列：講解卡的位置留空，序號才對得上 lessonStats 的步數 */
const questions = (steps: Step[]) => {
  const out: Record<number, Q> = {};
  steps.forEach((s, i) => {
    if (s.type !== 'choice') return;
    out[i] = { q: stripFurigana(s.question), line: stripFurigana(s.line), opts: s.options.map(o => stripFurigana(o.text)), a: s.answer };
  });
  return { n: steps.length, qs: out };
};

const out: Record<string, { title: string; L2?: ReturnType<typeof questions>; L3?: ReturnType<typeof questions>; all?: ReturnType<typeof questions> }> = {};
for (const r of allLessons) {
  const l = r.lesson;
  const title = r.topic ? `${r.topic.title}・${l.title}` : l.title;
  if (l.kind !== 'gen') { out[l.id] = { title, all: questions(l.steps) }; continue; }
  const e: (typeof out)[string] = { title };
  const l2 = l.basicSteps?.length ? l.basicSteps : fromBundle(r.topic!.id, l.genKind!, 'L2');
  const l3 = fromBundle(r.topic!.id, l.genKind!, 'L3');
  if (l2) e.L2 = questions(l2);
  if (l3) e.L3 = questions(l3);
  out[l.id] = e;
}

// 讀物也借課程漏斗記「讀到第幾行」（ReadingScreen），只需要標題
for (const r of readings) out[readingLessonId(r.id)] = { title: `讀物・${r.titleZh}` };

const file = path.join(__dirname, '../public/admin/lessons.json');
fs.writeFileSync(file, JSON.stringify(out));
console.log(`${Object.keys(out).length} 堂課 → ${path.relative(process.cwd(), file)}（${(fs.statSync(file).size / 1024).toFixed(0)} KB）`);
