/**
 * 「你的老毛病」：會話分析抓到的問題，歸成固定幾類、累計次數。
 *
 * ## 為什麼要有這個
 *
 * 每份分析只講「這一場」錯在哪。同一個人連三場都在「は／が」上卡住，
 * 只有看得到他所有紀錄的人講得出來——這是通用 AI 給不了的：它每次都從零開始。
 * 歸成類別才數得出「第 3 次」，原句每次都不一樣，拿原句比對永遠只會是第 1 次。
 *
 * ## 為什麼另外存一份，不直接從分析紀錄算
 *
 * 免費版分析只留 3 份（reports.ts 的 RETENTION），第 4 份進來最舊那份就被擠掉——
 * 從分析紀錄算的話，「老毛病」永遠只看得到最近 3 場，等於沒有「老」。
 * 所以每份分析存下來時，另外記一筆很小的 HabitEntry（類別＋一句例子）到 progress，
 * 這份不跟著分析一起被擠掉。累計次數是學習紀錄，不是付費功能（免費的不收回）。
 * 舊分析沒有這筆紀錄：算的時候把還在的分析一起併進來，所以不用遷移。
 *
 * ## 類別從哪來
 *
 * 新版後端在每個 improvement 帶 `cat`。舊版後端和舊紀錄沒有，用說明文字裡的關鍵字推——
 * 推錯的代價只是歸到別類，比整筆不算好。
 */

export type HabitCat = 'particle' | 'conj' | 'tense' | 'polite' | 'structure' | 'word' | 'other';

export const HABIT_CATS: HabitCat[] = ['particle', 'conj', 'tense', 'polite', 'structure', 'word', 'other'];

/** name 上畫面；tip 是那一類最常見的提醒，卡片上一行帶過 */
export const HABIT_LABEL: Record<HabitCat, { name: string; tip: string }> = {
  particle: { name: '助詞', tip: 'は／が、に／で 這幾組最容易混' },
  conj: { name: '動詞變化', tip: 'て形、ない形、可能形這些活用' },
  tense: { name: '時態', tip: '已經發生的事要用過去式（〜ました）' },
  polite: { name: '敬語與禮貌', tip: '對店員、長輩用です／ます，熟人才用常體' },
  structure: { name: '句型與語序', tip: '日文動詞放句尾，修飾語放在名詞前面' },
  word: { name: '用詞', tip: '中文直翻的說法，日文常常不這樣講' },
  other: { name: '其他', tip: '' },
};

/** 關鍵字推類別。順序有意義：「助詞」比「用詞」具體，先比對到的先算 */
const RULES: [HabitCat, RegExp][] = [
  ['particle', /助詞|「(?:は|が|を|に|で|へ|と|も|の|から|まで|より)」/],
  ['conj', /て形|ない形|た形|ます形|辭書形|可能形|意向形|使役|被動|活用|動詞的?變化|變化形/],
  ['tense', /過去|時態|現在式|未來|進行式|完成/],
  ['polite', /敬語|禮貌|丁寧|謙讓|尊敬|常體|口語|失禮|太隨便|客氣/],
  ['structure', /語序|句型|順序|句子結構|句尾|主語|省略|接續/],
  ['word', /用詞|單字|詞彙|不自然|直譯|直翻|中文|說法|搭配|意思/],
];

export function catOf(im: { issue?: string; explanation?: string; cat?: string }): HabitCat {
  if (im.cat && (HABIT_CATS as string[]).includes(im.cat)) return im.cat as HabitCat;
  const text = `${im.explanation ?? ''} ${im.issue ?? ''}`;
  for (const [c, re] of RULES) if (re.test(text)) return c;
  return 'other';
}

/** 一份分析留下的痕跡。ex 是那一項的「更好的說法」，卡片上用來喚起記憶，截短防文件長大 */
export type HabitEntry = { id: string; at: number; items: { c: HabitCat; ex: string }[] };

/** 一份約 100 bytes，80 份約 8KB。再往前的毛病早就改掉或該改掉了，不值得佔文件空間 */
export const MAX_HABIT_LOG = 80;

type ReportLike = { id: string; at: number; report: { improvements: { issue?: string; better?: string; explanation?: string; cat?: string }[] } };

export function habitEntry(r: ReportLike): HabitEntry {
  return {
    id: r.id, at: r.at,
    items: r.report.improvements.map(im => ({ c: catOf(im), ex: (im.better ?? '').slice(0, 40) })),
  };
}

/** 存下來的紀錄＋還在的分析（舊分析沒有紀錄），以 id 去重，新的在前 */
export function habitLog(saved: HabitEntry[], reports: ReportLike[]): HabitEntry[] {
  const ids = new Set(saved.map(e => e.id));
  const extra = reports.filter(r => !ids.has(r.id)).map(habitEntry);
  return [...saved, ...extra].sort((a, b) => b.at - a.at);
}

export function parseHabitLog(v: unknown): HabitEntry[] {
  if (!Array.isArray(v)) return [];
  return v.filter((e: any) => e && typeof e.id === 'string' && typeof e.at === 'number' && Array.isArray(e.items))
    .map((e: any) => ({
      id: e.id, at: e.at,
      items: e.items.filter((x: any) => x && (HABIT_CATS as string[]).includes(x.c))
        .map((x: any) => ({ c: x.c as HabitCat, ex: typeof x.ex === 'string' ? x.ex.slice(0, 40) : '' })),
    }))
    .slice(0, MAX_HABIT_LOG);
}

export type Habit = {
  cat: HabitCat;
  total: number;
  /** 最近 30 天、再往前 30 天各幾次：看得出是在改善還是越來越常犯 */
  recent: number;
  before: number;
  /** 最近一次的例子 */
  ex: string;
  lastAt: number;
};

const DAY = 86400000;

/**
 * 排在前面的毛病。至少出現 2 次才算——出現一次的是「這場的錯」，不是「老毛病」，
 * 列出來只會讓才聊過一場的人覺得被貼標籤。「其他」不列：講不出那是什麼的毛病沒辦法改。
 */
export function topHabits(log: HabitEntry[], now = Date.now(), n = 3): Habit[] {
  const m = new Map<HabitCat, Habit>();
  for (const e of log) {          // 新的在前，所以第一次碰到的 ex 就是最近一次的
    for (const it of e.items) {
      if (it.c === 'other') continue;
      const h = m.get(it.c) ?? { cat: it.c, total: 0, recent: 0, before: 0, ex: it.ex, lastAt: e.at };
      h.total++;
      if (now - e.at < 30 * DAY) h.recent++;
      else if (now - e.at < 60 * DAY) h.before++;
      m.set(it.c, h);
    }
  }
  return [...m.values()].filter(h => h.total >= 2)
    .sort((a, b) => b.total - a.total || b.lastAt - a.lastAt).slice(0, n);
}

/** 一句趨勢。資料不夠比的時候不講，免得兩場對一場也在說「進步了」 */
export function trendOf(h: Habit): { text: string; good: boolean } | null {
  if (h.before >= 2 && h.recent < h.before) return { text: `這個月 ${h.recent} 次，上個月 ${h.before} 次，在進步`, good: true };
  if (h.recent >= 2 && h.recent > h.before) return { text: `最近 30 天出現 ${h.recent} 次`, good: false };
  return null;
}

/** 到這份分析為止，這一類一共出現過幾次（含這一份）。分析頁用來講「這是你第 3 次」 */
export function nthTime(log: HabitEntry[], cat: HabitCat, at: number): number {
  let n = 0;
  for (const e of log) if (e.at <= at) for (const it of e.items) if (it.c === cat) n++;
  return n;
}

/**
 * 給 AI 會話的一行（塞進 learner.weak 的第一格，後端每格截 50 字）。
 * 走既有的 weak 欄位，不用改後端：舊後端照樣會把它當成「反覆出現的問題」盯著。
 */
export function habitMemo(habits: Habit[]): string {
  if (!habits.length) return '';
  return `最常卡的類型：${habits.map(h => `${HABIT_LABEL[h.cat].name}（${h.total} 次）`).join('、')}`.slice(0, 50);
}
