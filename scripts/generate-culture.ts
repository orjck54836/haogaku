/**
 * 產生每堂主題課的「文化小知識」，存成 src/content/generated/culture.json，隨 app 一起發佈。
 * 畫面在課程完成頁（ui/CultureTip.tsx）。
 *
 * 用法（在專案根目錄）：
 *   ANTHROPIC_API_KEY=sk-ant-xxx npx tsx scripts/generate-culture.ts
 *
 * 選項和 generate-lessons 一樣：--only=ramen,cafe、--force、--model=sonnet、--dry
 *
 * key 是 `主題|類型`，**不分程度**：文化事實不會因為初級進階而不同，
 * 分開產生只會讓兩階講出互相矛盾的說法，還多花一倍的錢。
 * 一個主題一次產三則（不是一堂一次）：分開產生的話三堂常常講到同一件事。
 */
import fs from 'fs';
import path from 'path';
import Anthropic from '@anthropic-ai/sdk';
import { askJSON, cultureSchema } from '../functions/src/claude';
import { topics } from '../src/content/topics';

const MODELS: Record<string, string> = { haiku: 'claude-haiku-5-5', sonnet: 'claude-sonnet-5-5', opus: 'claude-opus-5-5' };
const CONCURRENCY = 5;
const OUT = path.join(__dirname, '../src/content/generated/culture.json');
const KINDS = ['basic', 'native', 'practice'] as const;

const arg = (name: string) => process.argv.find(a => a.startsWith(`--${name}`))?.split('=')[1];
const only = arg('only')?.split(',');
const force = process.argv.includes('--force');
const dry = process.argv.includes('--dry');
const MODEL = MODELS[arg('model') ?? 'sonnet'] ?? arg('model')!;

const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey && !dry) {
  console.error('請先設定 ANTHROPIC_API_KEY，例如：ANTHROPIC_API_KEY=sk-ant-xxx npx tsx scripts/generate-culture.ts');
  process.exit(1);
}
const baseURL = arg('base-url') ?? process.env.ANTHROPIC_BASE_URL ?? 'https://api.anthropic.com';
const client = new Anthropic({ apiKey: apiKey ?? 'dry-run', baseURL });

type Tip = { title: string; body: string; ja?: string; reading?: string; zh?: string };
const data: Record<string, Tip> = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
const save = () => { if (!dry) fs.writeFileSync(OUT, JSON.stringify(data, null, 1)); };

const SYSTEM = `你是在日本住過多年的台灣日語老師，正在替手機日語課程的每一堂課寫一則「文化小知識」，學習者上完課後看到。
讀者是台灣人，大多去過日本旅遊，但沒在日本生活過。

每個主題寫三則，分別配給三堂課：
- basic（基本說法）：這個場合的規矩、制度或流程——台灣人第一次遇到會愣住的地方
- native（道地說法）：和語言有關的文化——為什麼日本人這樣說、這句話背後的人際距離或潛規則
- practice（情境練習）：實際去的時候最派得上用場的一個眉角（時間點、付款、排隊、要不要回話…）

規則：
1. 三則要講**三件不同的事**，也不要只是換句話說
2. 要具體：寫出實際的做法、數字或場景，不寫「日本人很重視禮貌」這種每個主題都能套的話
3. 有可比較的地方就和台灣比（「台灣習慣…，日本則是…」），沒有就不要硬比
4. **只寫你確定的事**。會因地區、店家或年份而不同的，寫「很多店」「一般來說」；價格寫大約的範圍。
   不寫最近才有、可能已經改掉的制度。不寫刻板印象或貶低任何一方的說法
5. title：12 字以內的繁體中文標題，讀起來要讓人想點開（例：「為什麼店員不收你的小費」）
6. body：60〜120 字，繁體中文（台灣用語），一段，不要條列
7. ja：和這則有關、學了真的用得到的一個日文詞或短句（可以留空）；reading 是它的平假名讀音（假名詞照抄）；zh 是中文意思

只輸出 JSON：{"tips":[{"kind":"basic","title":"","body":"","ja":"","reading":"","zh":""}, …三則]}`;

const cut = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

async function gen(title: string, focus: string): Promise<Record<string, Tip>> {
  const r = await askJSON(client, {
    model: MODEL, maxTokens: 8000, effort: 'medium', schema: cultureSchema,
    system: SYSTEM,
    messages: [{ role: 'user', content: `主題：${title}\n這個主題的課程涵蓋：${focus}` }],
  });
  const out: Record<string, Tip> = {};
  for (const x of Array.isArray(r?.tips) ? r.tips : []) {
    if (!KINDS.includes(x?.kind) || out[x.kind]) continue;
    const t = cut(x.title, 20), body = cut(x.body, 200);
    if (!t || body.length < 30) continue;
    const ja = cut(x.ja, 30);
    out[x.kind] = { title: t, body, ...(ja ? { ja, reading: cut(x.reading, 40) || undefined, zh: cut(x.zh, 40) || undefined } : {}) };
  }
  if (Object.keys(out).length < 3) throw new Error('三則沒有寫齊');
  return out;
}

const jobs = topics.filter(t => (!only || only.includes(t.id)) && (force || KINDS.some(k => !data[`${t.id}|${k}`])));
console.log(`模型：${MODEL}｜端點：${baseURL}`);
console.log(`共 ${jobs.length} 個主題要產生（每個三則），同時 ${CONCURRENCY} 個`);
let done = 0; const failed: string[] = [];

async function run(t: (typeof topics)[number]) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const tips = dry
        ? Object.fromEntries(KINDS.map(k => [k, { title: '測試', body: '測試內容'.repeat(10) }]))
        : await gen(t.title, t.focus);
      for (const k of KINDS) data[`${t.id}|${k}`] = tips[k];
      save();
      console.log(`✓ [${++done}/${jobs.length}] ${t.id}　${KINDS.map(k => tips[k].title).join('／')}`);
      return;
    } catch (e: any) {
      if (e?.status === 401 || e?.status === 403) {
        console.error(`\n金鑰被拒絕（${e.status}）：${e?.message ?? e}\n金鑰要是 console.anthropic.com 發的 sk-ant-api03-，Claude Code 的登入憑證不能用`);
        process.exit(1);
      }
      console.warn(`… ${t.id} 第 ${attempt} 次失敗：${e?.message ?? e}`);
      await new Promise(r => setTimeout(r, 3000 * attempt));
    }
  }
  failed.push(t.id);
}

(async () => {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => { while (queue.length) await run(queue.shift()!); }));
  console.log(`\n完成 ${done} 個主題，檔案：src/content/generated/culture.json`);
  if (failed.length) console.log(`失敗 ${failed.length} 個，再執行一次就會補產生：${failed.join(',')}`);
})();
