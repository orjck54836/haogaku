/**
 * HOT PEPPER 營業時間（`open`／`close` 兩欄日文）解析成「現在有沒有開」。
 *
 * API 沒有「營業中」參數，只給一段店家填的文字，但格式是 HOT PEPPER 後台產的，很規律：
 *   「月～金、祝前日: 11:00～15:00 （料理L.O. 14:30 …）17:00～22:00 （…）土、日、祝日: 11:00～22:00」
 * 曜日組＋冒號＋一到多段時間，括號裡是 L.O.（最後點餐），丟掉。「翌」代表跨到隔天。
 *
 * **後端那份是 prebuild 複製過去的**（functions/package.json），只改 src 這份。不 import 任何東西，兩邊才都跑得動。
 *
 * 三條取捨：
 * - **祝日不另外算**：日本國定假日照當天星期幾的規則推。要準得接 season.ts 的祝日計算，
 *   但後端沒有那份；假日一年十幾天，畫面上寫「依營業時間推算」。
 * - **公休只認得「固定星期幾」**（「月」「日曜日」「毎週火曜」）。「第2火曜」「不定休」「年末年始」讀不懂的照營業時間算，
 *   寧可偶爾說錯「營業中」，也不要把整區店都標成「不確定」——那樣這個篩選就沒用了。
 * - **一律用日本時間**：人在台灣先查的話差一小時，畫面要講「日本時間」。
 */

export type OpenState = { state: 'open' | 'closed' | 'unknown'; /** 營業中：今天這段幾點收（"23:00"）；沒開：下一次幾點開 */ until?: string; next?: string; nextDay?: number };

const DAYS = '月火水木金土日';
// JS 的 getDay()：0=日。這裡的索引 0=月，和 DAYS 對齊
const idxOf = (c: string) => DAYS.indexOf(c);

/** 「月～金、祝前日」→ 涵蓋哪幾天（0=月…6=日）。只有祝日／祝前日的組回空陣列 */
function daysOf(spec: string): number[] {
  const out = new Set<number>();
  for (const part of spec.split(/[、・,，]/)) {
    const m = part.trim().match(/^([月火水木金土日])(?:曜日?)?(?:[～〜~-]([月火水木金土日])(?:曜日?)?)?$/);
    if (!m) continue;
    const a = idxOf(m[1]); const b = m[2] ? idxOf(m[2]) : a;
    for (let i = a; ; i = (i + 1) % 7) { out.add(i); if (i === b) break; }
  }
  return [...out];
}

type Range = { from: number; to: number }; // 分鐘，to 可以超過 1440（翌）

/** 解析成一週七天各自的時間段。完全讀不出來回 null */
export function parseHours(open: string): Range[][] | null {
  if (!open) return null;
  const text = open.replace(/[（(][^）)]*[）)]/g, ' ').replace(/：/g, ':');
  const week: Range[][] = [[], [], [], [], [], [], []];
  const dayRe = /((?:[月火水木金土日](?:曜日?)?(?:[～〜~-][月火水木金土日](?:曜日?)?)?|祝日|祝前日|祝後日)(?:[、・,，]\s*(?:[月火水木金土日](?:曜日?)?(?:[～〜~-][月火水木金土日](?:曜日?)?)?|祝日|祝前日|祝後日))*)\s*:\s*/g;
  const timeRe = /(\d{1,2}):(\d{2})\s*[～〜~-]\s*(翌)?\s*(\d{1,2}):(\d{2})/g;
  const ranges = (s: string) => [...s.matchAll(timeRe)].map(m => {
    const from = +m[1] * 60 + +m[2];
    let to = +m[4] * 60 + +m[5];
    if (m[3] || to <= from) to += 1440; // 「翌」或 23:00～2:00 這種沒寫翌的
    return { from, to };
  });

  const heads = [...text.matchAll(dayRe)];
  if (!heads.length) {
    // 沒寫曜日：每天一樣
    const r = ranges(text);
    if (!r.length) return null;
    return week.map(() => r);
  }
  let any = false;
  heads.forEach((h, i) => {
    const body = text.slice(h.index! + h[0].length, i + 1 < heads.length ? heads[i + 1].index : undefined);
    const r = ranges(body);
    for (const d of daysOf(h[1])) { week[d] = week[d].concat(r); if (r.length) any = true; }
  });
  return any ? week : null;
}

/** 公休欄裡固定的星期幾（「月」「火曜日」「毎週水曜」）。「第2火曜」這種隔週的不算 */
export function closedDays(close: string): number[] {
  if (!close || /第\s*\d|隔週|不定/.test(close)) return [];
  const t = close.replace(/[▼■◆●※]/g, '');
  // 整欄就是一個曜日（「月」「日」）
  const bare = t.trim().match(/^([月火水木金土日])(?:曜日?)?[、・,]?$/);
  if (bare) return [idxOf(bare[1])];
  return [...t.matchAll(/([月火水木金土日])曜/g)].map(m => idxOf(m[1]));
}

const hhmm = (min: number) => `${Math.floor((min % 1440) / 60)}:${String(min % 60).padStart(2, '0')}`;

/** 現在（日本時間）開不開。now 給測試用 */
export function openState(open: string, close: string, now = new Date()): OpenState {
  const week = parseHours(open);
  if (!week) return { state: 'unknown' };
  const jst = new Date(now.getTime() + 9 * 3600 * 1000);
  const today = (jst.getUTCDay() + 6) % 7; // 轉成 0=月
  const min = jst.getUTCHours() * 60 + jst.getUTCMinutes();
  const off = closedDays(close);
  const dayRanges = (d: number) => (off.includes(d) ? [] : week[d]);

  // 今天的時段，加上昨天跨過午夜還沒收的
  const y = (today + 6) % 7;
  for (const r of dayRanges(y)) if (r.to > 1440 && min < r.to - 1440) return { state: 'open', until: hhmm(r.to) };
  for (const r of dayRanges(today)) if (min >= r.from && min < r.to) return { state: 'open', until: hhmm(r.to) };

  // 沒開：找下一次開門（今天稍晚，或之後六天內）
  for (let k = 0; k < 7; k++) {
    const d = (today + k) % 7;
    const r = dayRanges(d).filter(x => k > 0 || x.from > min).sort((a, b) => a.from - b.from)[0];
    if (r) return { state: 'closed', next: hhmm(r.from), nextDay: k };
  }
  return { state: 'closed' };
}
