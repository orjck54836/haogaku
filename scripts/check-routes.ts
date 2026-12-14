/**
 * 檢查學習路線（src/content/routes.ts）：每個主題剛好出現一次、沒有打錯的 id，
 * 進階主題不混進初級的章。改過路線或新增主題後跑：npx tsx scripts/check-routes.ts
 */
import { topics } from '../src/content/topics';
import { routeFor } from '../src/content/routes';

let bad = 0;
for (const goal of ['travel', 'study', 'work', 'hobby'] as const) {
  const route = routeFor(goal);
  if (!route) { console.log(`${goal}：還沒有路線（照分類順序）`); continue; }
  const ids = route.flatMap(c => c.topics);
  const all = topics.map(t => t.id);
  const byId = Object.fromEntries(topics.map(t => [t.id, t]));
  const missing = all.filter(x => !ids.includes(x));
  const unknown = ids.filter(x => !all.includes(x));
  const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  // 一章裡初級和進階主題不要混：混了的話初級的人會在章的中間卡住
  const mixed = route.filter(c => new Set(c.topics.map(t => byId[t]?.minLevel === 'L3')).size > 1).map(c => c.title);
  for (const [k, v] of Object.entries({ missing, unknown, dup, mixed })) if (v.length) { bad++; console.log(`${goal} ${k}:`, v); }
  console.log(`${goal}：${route.length} 章、${ids.length} 個主題`);
}
if (bad) process.exit(1);
