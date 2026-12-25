/**
 * 拍照圖鑑的本機試玩伺服器。prompt、清理、張數規則都用 functions/src/photoMap.ts 那一份，
 * 所以在這裡試到的品質就是部署後的品質，但不用部署、不動正式資料庫。
 *
 *   npx tsx scripts/photo-map-server.ts          真的叫 AI，要有 ANTHROPIC_API_KEY
 *   npx tsx scripts/photo-map-server.ts --mock   不叫 AI，不管什麼照片都回範例便當，只看畫面
 *
 * 選項：
 *   --lan      讓同一個 Wi-Fi 的手機也連得到。預設只有這台電腦（含模擬器）：開著的話同網路的人都能花你的 AI 錢
 *   --member   當成會員（每月 30 張）；不給就是免費 3 張
 *
 * App 在開發模式會先找這台伺服器，沒開才打正式後端（src/lib/ai.ts 的 aiPhotoMap）。
 * 張數記在記憶體，重開就歸零。
 */
import http from 'http';
import Anthropic from '@anthropic-ai/sdk';
import { askJSON, photoSchema } from '../functions/src/claude';
import { parsePhoto, photoSystem, photoContent, cleanPhoto, spendPhoto, refundPhoto, type PhotoUsage } from '../functions/src/photoMap';
import { samplePhotoMap } from '../src/content/photoMap';

const has = (f: string) => process.argv.includes(f);
const mock = has('--mock');
const tier = has('--member') ? 'member' as const : 'free' as const;
const key = process.env.ANTHROPIC_API_KEY;
if (!key && !mock) {
  console.error('沒有 ANTHROPIC_API_KEY。要先看畫面可以加 --mock（不叫 AI）。');
  process.exit(1);
}
const client = mock ? null : new Anthropic({ apiKey: key });
const LEVEL: Record<string, string> = {
  L2: 'N5〜N4：簡單句子與常用旅行表達，用です・ます體',
  L3: 'N3〜N2：自然的生活會話，可以用常體與敬體混合，符合角色身分',
};
let usage: PhotoUsage = {};
const today = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);

async function make(body: any): Promise<{ status: number; json: any }> {
  const x = parsePhoto(body);
  if ('error' in x) return { status: 400, json: { code: 'invalid-argument', message: x.error } };
  const s = spendPhoto(usage, tier, today());
  if ('why' in s && s.why === 'tries') return { status: 400, json: { code: 'invalid-argument', message: '今天試太多次了，明天再來吧' } };
  if ('why' in s) return { status: 429, json: { code: 'resource-exhausted', message: '張數做完了' } };
  usage = s.next;
  const t0 = Date.now();
  try {
    let tok = { inTok: 0, outTok: 0 };
    let raw: any;
    if (mock) {
      await new Promise(r => setTimeout(r, 3500));
      raw = { ok: true, ...samplePhotoMap, words: samplePhotoMap.words };
    } else {
      raw = await askJSON(client!, { model: 'claude-haiku-5-5', system: photoSystem(LEVEL[body.level] ?? LEVEL.L2),
        messages: [{ role: 'user', content: photoContent(x) }], maxTokens: 3500, effort: 'low', schema: photoSchema,
        onUsage: u => { tok = { inTok: tok.inTok + u.inTok, outTok: tok.outTok + u.outTok }; } });
    }
    const r = cleanPhoto(raw);
    const ntd = (tok.inTok * 0.1 + tok.outTok * 0.5) / 1e6 * 31.5;
    console.log(`${((Date.now() - t0) / 1000).toFixed(1)} 秒・照片 ${Math.round(x.data.length * 0.75 / 1024)}KB・input ${tok.inTok}・output ${tok.outTok}・約 NT$${ntd.toFixed(3)}`);
    if (r?.ok) console.log(`  「${r.title}」${r.words.map(w => `${w.ja}=${w.zh}`).join('、')}\n   ${r.caption.ja}`);
    if (!r || !r.ok) usage = refundPhoto(usage, tier, today());
    if (!r) return { status: 500, json: { code: 'internal', message: '這張沒做成，張數已經還給你，再試一次' } };
    return { status: 200, json: { ...r, left: r.ok ? s.left : s.left + 1 } };
  } catch (e: any) {
    usage = refundPhoto(usage, tier, today());
    // 只印狀態和訊息：整包錯誤會把請求標頭（含金鑰）印出來
    console.error('AI 失敗：', e?.status ?? '', String(e?.message ?? e).slice(0, 300));
    return { status: 500, json: { code: 'internal', message: 'AI 暫時無法回應' } };
  }
}

http.createServer((req, res) => {
  const send = (status: number, json: any) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(json)); };
  if (req.method === 'GET') return send(200, { photoMap: true, mock });
  const chunks: Buffer[] = [];
  let size = 0;
  req.on('data', c => { size += c.length; if (size > 12_000_000) req.destroy(); else chunks.push(c); });
  req.on('end', async () => {
    let body: any;
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return send(400, { code: 'invalid-argument', message: '格式錯誤' }); }
    const r = await make(body);
    send(r.status, r.json);
  });
}).listen(8787, has('--lan') ? '0.0.0.0' : '127.0.0.1', () =>
  console.log(`拍照圖鑑試玩伺服器開好了（${mock ? '假資料' : '真的 AI'}・${tier === 'member' ? '會員' : '免費 3 張'}）。按 Ctrl+C 關掉。`));
