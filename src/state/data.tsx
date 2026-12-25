import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { syncPlan, freeEntitlement, fetchTrialOffer, iapSupported, type Entitlement, type TrialOffer } from '../lib/iap';
import { useAuth } from './auth';
import { loadPhotoMaps } from '../lib/photoMaps';
import { LevelId } from '../content/types';
import { today, addDays, yesterday, dayString } from '../lib/date';
import { setSpeechRate } from '../lib/speech';
import { rankOf, checkinXp, JLPT_XP, MAP_QUIZ_XP, MAP_TALK_XP, MACHINE_XP, CHAPTER_REVIEW_XP, EAT_VISIT_XP, EAT_VISIT_DAILY, LEGACY_CHECKIN_XP } from '../lib/rank';
import { drawLuck, pickPhrase, luckLines, LUCKS, Luck } from '../content/omikuji';

export type OmikujiDraw = {
  day: string; luck: Luck; id: string;
  /** luckLines[luck] 的第幾行 */
  line: number;
  xp: number;
  /** 這支是不是第一次抽到（籤帳多一支）。畫面要講「新收藏」 */
  fresh: boolean;
};

function parseDraw(x: any): OmikujiDraw | null {
  if (!x || typeof x !== 'object' || typeof x.day !== 'string' || typeof x.id !== 'string') return null;
  if (!LUCKS.includes(x.luck)) return null;
  return { day: x.day, luck: x.luck, id: x.id, line: Number(x.line) || 0, xp: Number(x.xp) || 0, fresh: x.fresh === true };
}
import { settle, recordDay, liveStreak, backfillDays, MAX_FREEZES } from '../lib/streak';
import { ReviewState, emptyReview } from '../lib/review';
import { isReadingLesson, readingById } from '../content/readings';
import { lessonRef } from '../content/curriculum';
import { track, setUserProps } from '../lib/analytics';
import { metaFirstLesson } from '../lib/metaAds';
import { practicedToday, reminderHour, setYuiReminder, setStreakReminder } from '../lib/reminders';
import { InboxMsg, nextDelivery, parseInbox, YUI_SCENARIO, yuiEventFor, yuiDailyFor, yuiSeasonFor, yuiWeeklyFor, yuiQuizInvite, EVENT_DELAY_MS, INBOX_TTL_MS } from '../lib/inbox';
import { LessonMiss, MAX_MISSES, missKey, mapMissKey, quizMaterial, QUIZ_MIN } from '../lib/learner';
import { scenarioById } from '../content/scenarios';
import { PlanId, planById, guestLimits, plans, IAP_AVAILABLE } from '../content/plans';
import { HabitEntry, habitEntry, parseHabitLog, MAX_HABIT_LOG } from '../lib/habits';
import { SavedReport, addReport, trimReports, makeReport, retentionOf, fetchReports, pushReport, dropReport, pruneReports, ChatNote, addChatNote } from '../lib/reports';
import type { ChatReport } from '../lib/ai';
import type { PlacementResult, PlacementQ } from '../lib/placement';

/** 上完一堂課的成績。欄位名短：一個人最多存 50 筆，跟著整份 users 文件來回傳 */
export type LessonResult = {
  id: string;
  /** 內容版本（初級／進階）。非主題課兩階內容一樣，不帶 */
  v?: LevelId;
  at: number;
  /** 這次實際作答的題數：從中間接著上的話，前面沒答的不算 */
  q: number;
  /** 第一次就答對的題數 */
  ok: number;
  /** App 在前景的秒數。切出去的時間不算，不然去回個訊息就變成「這堂課要 40 分鐘」 */
  sec: number;
  /** 這堂以前上完過 */
  again?: boolean;
};
export const MAX_LESSON_LOG = 50;

export type Goal = 'travel' | 'study' | 'work' | 'hobby';

/** 學習目標的中文說法。畫面和 AI 會話的 prompt 都要用，所以放在型別旁邊共用 */
export const goalLabel: Record<Goal, string> = {
  travel: '去日本旅行', study: '留學或打工度假', work: '日商工作', hobby: '興趣',
};

export type Profile = {
  onboarded: boolean;
  nickname: string;       // 暱稱（顯示在 app 裡）
  jaName: string;         // 日文稱呼，例如「ケン」，選填
  intro: string;          // 一句話自我介紹，選填
  /**
   * 大頭照的網址（Firebase Storage）。空字串代表沒設，畫面退回名字首字的色塊。
   * 這裡只存網址不存圖：users/{uid} 是整份重寫的，圖塞進來等於每次加 XP 都重傳一次。
   */
  photo: string;
  goal: Goal;
  startLevel: LevelId;
  dailyGoal: number;      // 每日 XP 目標
  speechRate: number;     // 語音速度
  /** 要不要出現在排行榜上。預設參加，但隨時可以退出 */
  leaderboard: boolean;
  /**
   * 目前的付費方案。
   * **這個值只拿來顯示畫面**，不能用它決定額度——它存在手機上，改得動。
   * 真正的額度一律由 Cloud Functions 依驗證過的訂閱收據決定。
   */
  plan: PlanId;
};

export type Progress = {
  completed: string[];
  xp: number;
  streak: number;
  lastDay: string | null;
  todayXp: { date: string; xp: number };
  resume: { lessonId: string; step: number } | null;
  chats: number;          // 完成的 AI 會話次數
  aiRemaining: number | null;
  /** 評價詢問的紀錄，見 lib/review.ts */
  review: ReviewState;
  /**
   * 沒做分析就離開的 AI 會話留下的線索，見 lib/reports.ts 的 ChatNote。
   * 放在 progress 而不是另開子集合：最多 6 筆、每筆百來字，
   * 跟著 commit 一起走就有同步和離線快取，不值得為它多一次讀寫。
   */
  chatNotes: ChatNote[];
  /**
   * ゆい主動傳來、還沒打開的那則訊息（見 lib/inbox.ts）。只留一則，打開或按掉就清成 null。
   * 放 progress 跟著雲端走：換手機也看得到同一則，而且「重設進度」會一起清掉。
   */
  inbox: InboxMsg | null;
  /** 「第一次見面」那則送過了沒。只送一次：按掉之後每上完一堂課又跳出來就是騷擾 */
  yuiWelcomed: boolean;
  /**
   * ゆい最近一次因為上課／讀物傳訊息是哪一天（見 lib/inbox.ts 的 yuiEventFor）。
   * 一天最多一則：一天上三堂課就被敲三次，朋友變成客服機器人
   */
  yuiEventDay: string | null;
  /** ゆい每日問候送過、或那天已經讀過她一則訊息的日子（見 yuiDaily） */
  yuiDailyDay: string | null;
  /**
   * 課程裡答錯、還沒補回來的題（見 lib/learner.ts）。小考的素材之一，答對就移掉。
   * 放 progress 跟著雲端走：最多 20 筆、每筆一兩句話，不值得另開集合
   */
  misses: LessonMiss[];
  /**
   * 最近上完的課（新的在前，最多 MAX_LESSON_LOG 筆）。`completed` 只有 id，
   * 看不出哪天上的、答得怎樣；後台查單一學生的學習歷程讀這份（adminLearner）。
   * 放 progress 跟著雲端走：後台讀不了手機本機的東西
   */
  lessonLog: LessonResult[];
  /** 最後一次做ゆい小考的日子。邀請隔天才再發一次，天天考就從朋友變成老師 */
  quizDay: string | null;
  /**
   * 每份會話分析留下的毛病類別（見 lib/habits.ts）。和 reports 分開存：
   * 免費版分析只留 3 份，跟著分析一起被擠掉的話「老毛病」永遠只看得到最近 3 場
   */
  habitLog: HabitEntry[];
  /** 有學習的日子，最近兩週。週曆用（見 lib/streak.ts） */
  days: string[];
  /** 被保護卡補起來的日子 */
  frozenDays: string[];
  /** 手上的連續保護卡，0〜MAX_FREEZES */
  freezes: number;
  /** 累計簽到天數。不會因為漏一天歸零（理由見 rank.ts 的 CHECKIN_XP） */
  checkins: number;
  lastCheckin: string | null;
  /**
   * 今天抽到的籤（見 content/omikuji.ts）。只留最後一次：畫面只需要「今天抽到什麼」，
   * 而重開 App 時要能原樣顯示，不能重抽——重抽得到的話大家都會抽到大吉才停。
   */
  omikuji: OmikujiDraw | null;
  /** 籤帳：抽過的籤 id。累計、不會因為重設以外的事變少 */
  omikujiSeen: string[];
  /**
   * 日檢測驗每一題**最近一次**有沒有答對（key 是題目 id，見 content/jlpt.ts）。
   * 存最近一次而不是最好的一次：「只練錯題」要的是「現在還不會的」，以前對過一次不代表現在會。
   */
  jlpt: Record<string, boolean>;
  /** 拿過 XP 的題目。和上面分開存：只看 jlpt 的話「錯一次再對一次」就能重複拿分 */
  jlptXp: string[];
  /** 最近一次程度測驗（見 lib/placement.ts）。沒測過是 null */
  placement: PlacementResult | null;
  /**
   * 歷次測驗的詞彙量（新的在前，最多 MAX_PLACEMENT_LOG 筆）。
   * 結果頁拿來講「比上次多了 400 字」：只給一個數字的話，重測看不出自己有在進步
   */
  placementLog: PlacementLogRow[];
  /**
   * 單字圖鑑的中翻日測驗，key 是圖鑑 id（見 lib/mapQuiz.ts）。
   * `ok` 是**曾經答對過的詞**（聯集）：圖鑑上的「學會 n/18」、出題優先順序、XP 只給第一次都看它。
   * 2026-12-09 才加，舊資料沒有這欄
   */
  mapQuiz: Record<string, MapQuizRecord>;
  /**
   * 單字圖鑑的情境對話練完幾次，key 是圖鑑 id（見 content/mapDialogues.ts）。
   * 圖鑑頁拿來標「練過 n 次」；XP 只給第一次（`MAP_TALK_XP`）。2026-12-10 才加
   */
  mapTalk: Record<string, { n: number; at: number }>;
  /**
   * 課後跟ゆい演一次，key 是主題 id（見 lib/practice.ts）。單元進度條的第四格「實戰」看它打勾。
   * 不放進 completed：那份是「完成課程」的統計，混進去數字會灌水。2026-12-11 才加
   */
  practice: Record<string, { n: number; at: number }>;
  /** 「看懂日本」的機器玩完幾次、最多幾關一次到位，key 是機器 id（見 content/ticketMachine.ts）。2026-12-25 才加 */
  machines: Record<string, { n: number; at: number; best: number }>;
  /**
   * 章末總複習（lib/chapterReview.ts），key 是 `reviewKey()`（目標＋這章第一個主題 id，章號會變不能當 key）。
   * `ok`／`q` 是最近一次的成績、`best` 是最好的那次。不放進 completed，理由同 practice。2026-12-15 才加
   */
  chapterReview: Record<string, ChapterReviewRecord>;
  /**
   * 日本美食收藏和去過的店，key 是 HOT PEPPER 的店家 id。只存畫面列清單用得到的名字和地區，
   * 營業時間這類會變的資料點進去才向後端拿（`fetchShop`）。2026-12-20 才加
   */
  eats: Record<string, EatRecord>;
};
/** visits 是按過幾次「我去過了」，firstVisit 是第一次的時間（美食地圖照它排） */
export type EatRecord = { name: string; area: string; genre: string; saved: boolean; visits: number; firstVisit: number; at: number;
  /** 自己給這家的評價（台灣旅客評價，彙總在後端 eatStats）。存一份在本機是為了重開能看到「你評了推薦」 */
  rec?: 'up' | 'ok' | 'down'; tags?: string[] };
export type ChapterReviewRecord = { n: number; at: number; ok: number; q: number; best: number };
/**
 * `miss` 是**最近一次還答錯的詞**：答對就移掉，所以它是「現在還不會」的那份。
 * 和 ok 分開存是因為兩件事不一樣——答對過一次之後又忘了，ok 裡有它、miss 裡也有它。
 * ゆい小考從這裡挑素材（learner.ts 的 quizMaterial），圖鑑上答錯的詞才會回來找他。
 */
export type MapQuizRecord = { best: number; total: number; ok: string[]; miss: string[]; at: number };
const MAX_MAP_MISS = 18;
/**
 * cefr／from／q 是 2026-12-09 才加的：後台要看每個人每一題怎麼答（adminLearner）。
 * 舊紀錄只有 at／vocab
 */
export type PlacementLogRow = { at: number; vocab: number; cefr?: string; from?: string; q?: PlacementQ[] };
export const MAX_PLACEMENT_LOG = 10;

export type Word = {
  ja: string; zh?: string; source: string; savedAt: number;
  box: number;            // 熟練度 0〜4
  due: string;            // 下次複習日 YYYY-MM-DD
  /**
   * 以下兩個是手打新增的單字才有的，選填所以舊資料不必遷移。
   * kana 含漢字時才有意義（假名詞本身就是讀音），examples 產生失敗時是空的——
   * 例句失敗不該讓單字存不進去，留著讓畫面給一顆重試。
   */
  kana?: string;
  examples?: { ja: string; kana: string; zh: string }[];
  /**
   * 收藏當下他正在讀的那一句（目前只有讀物會帶）。選填，舊資料不必遷移。
   * `source` 只講得出「讀物・某篇」，複習時想不起來的往往不是意思，是「在哪裡看過」——
   * 把原句還給他，記憶才接得回去。這也是通用 AI 給不了的：它不知道他在哪一句停下來查字。
   */
  ctx?: { ja: string; zh?: string };
};

/**
 * 會話分析的歷史另外開一個欄位，不塞在 progress 裡。
 * progress 整份會被「重設進度」清掉，而分析是內容不是進度；
 * 而且它是這份文件裡唯一會長大的東西，分開才看得出文件大小是誰撐起來的。
 */
type Store = { profile: Profile; progress: Progress; words: Word[]; reports: SavedReport[] };

function parseMapTalk(v: unknown): Record<string, { n: number; at: number }> {
  if (!v || typeof v !== 'object') return {};
  const out: Record<string, { n: number; at: number }> = {};
  for (const [k, r] of Object.entries(v as Record<string, any>)) {
    if (r && typeof r.n === 'number') out[k] = { n: r.n, at: typeof r.at === 'number' ? r.at : 0 };
  }
  return out;
}

function parseMachines(v: unknown): Record<string, { n: number; at: number; best: number }> {
  return Object.fromEntries(Object.entries(parseMapTalk(v)).map(([k, r]) => {
    const best = (v as Record<string, any>)[k].best;
    return [k, { ...r, best: typeof best === 'number' ? best : 0 }];
  }));
}

function parseEats(v: unknown): Record<string, EatRecord> {
  if (!v || typeof v !== 'object') return {};
  const out: Record<string, EatRecord> = {};
  const num = (x: unknown) => (typeof x === 'number' ? x : 0);
  const str = (x: unknown) => (typeof x === 'string' ? x : '');
  for (const [k, r] of Object.entries(v as Record<string, any>)) {
    if (!r || typeof r.name !== 'string') continue;
    out[k] = { name: r.name, area: str(r.area), genre: str(r.genre), saved: !!r.saved, visits: num(r.visits), firstVisit: num(r.firstVisit), at: num(r.at),
      ...(['up', 'ok', 'down'].includes(r.rec) ? { rec: r.rec, tags: Array.isArray(r.tags) ? r.tags.filter((x: unknown) => typeof x === 'string') : [] } : {}) };
  }
  return out;
}

function parseChapterReview(v: unknown): Record<string, ChapterReviewRecord> {
  if (!v || typeof v !== 'object') return {};
  const out: Record<string, ChapterReviewRecord> = {};
  for (const [k, r] of Object.entries(v as Record<string, any>)) {
    if (!r || typeof r.n !== 'number') continue;
    const num = (x: unknown) => (typeof x === 'number' ? x : 0);
    out[k] = { n: r.n, at: num(r.at), ok: num(r.ok), q: num(r.q), best: num(r.best) };
  }
  return out;
}

function parseMapQuiz(v: unknown): Record<string, MapQuizRecord> {
  if (!v || typeof v !== 'object') return {};
  const out: Record<string, MapQuizRecord> = {};
  for (const [k, r] of Object.entries(v as Record<string, any>)) {
    if (r && typeof r.best === 'number' && Array.isArray(r.ok)) {
      out[k] = { best: r.best, total: typeof r.total === 'number' ? r.total : r.best,
        ok: r.ok.filter((x: unknown) => typeof x === 'string'),
        miss: Array.isArray(r.miss) ? r.miss.filter((x: unknown) => typeof x === 'string') : [],
        at: typeof r.at === 'number' ? r.at : 0 };
    }
  }
  return out;
}

function isMember(entPlan: PlanId, profilePlan: PlanId) {
  return entPlan !== 'free' || profilePlan !== 'free';
}

const emptyStore: Store = {
  profile: { onboarded: false, nickname: '', jaName: '', intro: '', photo: '', goal: 'travel', startLevel: 'L2', dailyGoal: 50, speechRate: 1.0, leaderboard: true, plan: 'free' },
  progress: { completed: [], xp: 0, streak: 0, lastDay: null, todayXp: { date: '', xp: 0 }, resume: null, chats: 0, aiRemaining: null, review: emptyReview, chatNotes: [], inbox: null, yuiWelcomed: false, yuiEventDay: null, yuiDailyDay: null, misses: [], lessonLog: [], quizDay: null, habitLog: [],
    // 新的人先送一張：第一週最容易斷，斷在第三天的人幾乎不會再開始第二次
    days: [], frozenDays: [], freezes: 1, checkins: 0, lastCheckin: null, omikuji: null, omikujiSeen: [], jlpt: {}, jlptXp: [], placement: null, placementLog: [], mapQuiz: {}, mapTalk: {}, practice: {}, machines: {}, chapterReview: {}, eats: {} },
  words: [],
  reports: [],
};

const INTERVALS = [0, 1, 3, 7, 14]; // 熟練度對應的複習間隔（天）

/**
 * 一輪複習最多幾個。
 *
 * 幾天沒開的人回來會看到「待複習 80」，而那個數字本身就是讓人關掉 App 的理由——
 * 待辦堆太高，第一個都不想開始。所以入口只講「這一輪」的量，一輪做完想繼續再給下一批；
 * 沒排進這輪的字照樣留在待複習裡，明天自然輪到，不會不見。
 * 20 是一輪大約 5 分鐘：首頁「下一站」那種順手做完的長度。
 */
export const REVIEW_BATCH = 20;

/** 這一輪要複習哪幾個：拖最久的先，同一天到期的熟練度低的先（最快忘掉的那些） */
export function reviewBatch(due: Word[]): Word[] {
  return [...due].sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.box - b.box)).slice(0, REVIEW_BATCH);
}
const localKey = (uid: string) => `haogaku-v2-${uid}`;

/**
 * 排行榜用的公開資料。
 *
 * **刻意和 users/{uid} 分開**：users 裡有單字本、學習目標、自我介紹，
 * 那些不該被別人讀到。排行榜另開一個集合，只放榜上真的要顯示的欄位，
 * 規則才能開放「登入者皆可讀」而不外洩其他東西（見 firestore.rules）。
 *
 * 沒填暱稱的人用「學習者」，不要退回 email 或 uid——那是個人資料。
 */
export type LeaderRow = {
  uid: string;
  name: string;
  jaName: string;
  /**
   * 大頭照網址。空字串代表沒設，榜上退回段位印章。
   *
   * 這是榜上唯一一個「使用者自己上傳的內容」，所以它是參加排行榜的**代價之一**：
   * 參加 = 暱稱、XP、照片都會被其他登入者看到。設定頁那一列有寫清楚。
   */
  photo: string;
  xp: number;
  lv: number;
  streak: number;
  lessons: number;
  /**
   * 程度測驗的 CEFR（A1〜C2），沒測過是空字串。
   * 選填：這個欄位加進來之前推上去的那筆沒有它，一樣當「未測」
   */
  cefr?: string;
  updatedAt: number;
};

/**
 * 該不該把這個人放上排行榜。
 * 除了本人意願，還擋掉兩種：還沒走完引導的（名字都還沒取），
 * 以及一分都還沒賺的——榜尾塞一排 0 分的人會讓榜單看起來像殭屍名冊。
 */
function shouldPublish(s: Store): boolean {
  return s.profile.leaderboard && s.profile.onboarded && s.progress.xp > 0;
}

function leaderRow(uid: string, s: Store): Omit<LeaderRow, 'uid'> {
  return {
    name: (s.profile.nickname || '').trim().slice(0, 12) || '學習者',
    jaName: (s.profile.jaName || '').trim().slice(0, 12),
    photo: s.profile.photo || '',
    xp: s.progress.xp,
    lv: rankOf(s.progress.xp).n,
    // 用畫面上的那個數字：存著的 streak 斷了也不會自己歸零，榜上會一直掛著三個月前的火
    streak: liveStreak(s.progress, today()),
    lessons: s.progress.completed.filter(id => !isReadingLesson(id)).length,
    cefr: s.progress.placement?.cefr ?? '',
    updatedAt: Date.now(),
  };
}

/**
 * usage/{uid} 的日期界線。
 * 後端用 UTC+8 算（functions 的 `taipeiDate()`），這裡要用同一條公式——
 * 拿手機本機日期去比，出國的人會跨錯一天，看到的剩餘次數跟實際能用的不一樣。
 */
const taipeiDay = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);

/** 距離下一個台北午夜還有多久（毫秒）。和 `taipeiDay()` 用同一條位移才不會差一小時 */
const msToTaipeiMidnight = () => {
  const day = 86_400_000;
  return day - ((Date.now() + 8 * 3600_000) % day);
};

/** 推上排行榜；不該上榜的人要主動把舊那筆刪掉，否則會永遠停在最後一次的分數 */
function publishLeader(uid: string, s: Store) {
  if (shouldPublish(s)) setDoc(doc(db, 'leaderboard', uid), leaderRow(uid, s)).catch(() => {});
  else deleteDoc(doc(db, 'leaderboard', uid)).catch(() => {});
}

type DataCtx = Store & {
  /**
   * 是不是訂閱會員，會員專區照這個開。後端的 entitlement 和 `profile.plan` 有一個是付費就算：
   * entitlement 冷啟動要等網路、離線時停在 free，付了錢的人在捷運上看到鎖是最糟的；
   * `profile.plan` 每次對完後端都會被覆蓋（包含降回免費），所以是「上一次確認過的方案」。
   * 只拿來開零成本的內容，要花錢的額度一律後端判斷。
   */
  member: boolean;
  /** 在 App Store 免費試用裡、還沒扣過款。`member` 這時也是 true */
  trialActive: boolean;
  /** 這個 Apple ID 還能用的免費試用（天數和價錢都是商店回的）。沒有、用過了、問不到都是 null */
  trialOffer: TrialOffer | null;
  loaded: boolean;
  /**
   * 手機上沒有快取、雲端又讀不到。這時**不能當成新使用者**：照常進引導頁的話，
   * 走完那一步會把一份空白資料整份寫上雲端，蓋掉他原本的進度和單字本
   * （重裝、換手機後第一次開啟剛好斷線，就是這個狀況）。畫面要停在重試，不要往下走。
   */
  loadFailed: boolean;
  retryLoad: () => void;
  setProfile: (p: Partial<Profile>) => void;
  /** 重新跟後端對一次方案資格。購買完、或 App 回到前景時呼叫 */
  refreshPlan: () => Promise<PlanId>;
  /**
   * 後端認定的方案資格（含下一期會變成什麼）。
   *
   * **判斷「他現在是不是這個方案」一律用這個，不要用 `profile.plan`**：
   * 後者是存在手機上的顯示值，而同一個訂閱群組裡降級是排程的——
   * 按下標準版之後這一期結束前他仍然是高級版，兩個值會不一樣。
   * 不另外存檔，每次冷啟動和回前景重讀。
   */
  entitlement: Entitlement;
  /** 重新讀一次今天還剩幾次 AI。冷啟動、回前景、方案變動後呼叫 */
  refreshQuota: () => Promise<void>;
  addXp: (n: number) => void;
  /** 課程裡第一次答錯某題時記下來，ゆい小考會拿來出題 */
  recordMiss: (m: Omit<LessonMiss, 'at'>) => void;
  recordLessonResult: (r: Omit<LessonResult, 'at'>) => void;
  /** 小考答完：答對的錯題移掉、記下今天考過 */
  finishQuiz: (resolvedMisses: string[]) => void;
  completeLesson: (id: string) => void;
  setResume: (lessonId: string, step: number) => void;
  clearResume: () => void;
  recordChat: () => void;
  setAiRemaining: (n: number) => void;
  setReview: (r: Partial<ReviewState>) => void;
  saveReport: (scenarioId: string, report: ChatReport, lessonId?: string) => void;
  /** 沒做分析就離開的會話，留一筆「聊到哪」。下次進同一個情境時當記憶用 */
  saveChatNote: (scenarioId: string, turns: number, tail: string) => void;
  /** 一場會話結束時，留一則下次由ゆい主動傳的訊息 */
  queueYui: (m: { ja: string; zh: string; from: string }) => void;
  /** 打開或按掉ゆい的訊息 */
  clearInbox: () => void;
  removeReport: (id: string) => void;
  isSaved: (ja: string) => boolean;
  toggleWord: (w: { ja: string; kana?: string; zh?: string; source: string; ctx?: { ja: string; zh?: string } }) => void;
  /** 手打新增。已經收藏過的回 false，讓畫面知道要說「已經在單字本裡了」 */
  addWord: (w: Omit<Word, 'savedAt' | 'box' | 'due'>) => boolean;
  /** 補上 AI 產生的內容（例句失敗後重試用），不動複習進度 */
  fillWord: (ja: string, patch: Pick<Word, 'kana' | 'zh' | 'examples'>) => void;
  removeWord: (ja: string) => void;
  reviewWord: (ja: string, known: boolean) => void;
  dueWords: () => Word[];
  todayXp: () => number;
  streak: () => number;
  /** 日檢測驗答一題。回這次拿到的 XP（只有第一次答對才有） */
  answerJlpt: (qid: string, correct: boolean) => number;
  /** 程度測驗做完。不給 XP：可以無限重測，給了就是刷分 */
  /** 圖鑑測驗交卷：記最佳成績和答對過的詞，第一次答對的詞才給 XP。回這次拿到的 XP */
  finishMapQuiz: (mapId: string, right: string[], wrong: string[], total: number) => number;
  /** 情境對話練完一輪，回傳拿到的 XP（只有第一次有） */
  finishMapTalk: (mapId: string) => number;
  /** 「看懂日本」的機器玩完一輪。回傳拿到的 XP（每台只有第一次有） */
  finishMachine: (id: string, perfect: number) => number;
  /** 課後練習演完一場（主題 id）。同一場呼叫兩次也只記一次由呼叫端負責 */
  finishPractice: (topicId: string) => void;
  /** 章末總複習做完：記成績、答對的錯題移掉。回傳這次的完成 XP（只有第一次做完給） */
  finishChapterReview: (key: string, score: { ok: number; q: number }, resolvedMisses: string[]) => number;
  /** 日本美食：收藏／取消收藏一家店（想去的店） */
  toggleEatSaved: (shop: { id: string; name: string; genre: string }, area: string) => void;
  /** 日本美食「我去過了」。回這次拿到的 XP（每家第一次、一天最多 EAT_VISIT_DAILY 家） */
  visitEat: (shop: { id: string; name: string; genre: string }, area: string) => number;
  /** 記下自己給這家店的評價（送後端由畫面負責，這裡只存本機那份） */
  setEatReview: (shopId: string, rec: 'up' | 'ok' | 'down', tags: string[]) => void;
  savePlacement: (r: PlacementResult, q?: PlacementQ[], from?: string) => void;
  /** 今天簽到＝抽籤。已經簽過回 null（今天的結果在 progress.omikuji） */
  checkin: () => OmikujiDraw | null;
  checkedInToday: boolean;
  resetProgress: () => void;
};

const Ctx = createContext<DataCtx | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  // ゆい小考要認得拍照圖鑑裡還不會的詞，所以登入就先讀，不等他打開那一頁
  useEffect(() => { if (user?.uid) loadPhotoMaps(); }, [user?.uid]);
  const [store, setStore] = useState<Store>(emptyStore);
  const [entitlement, setEntitlement] = useState<Entitlement>(freeEntitlement);
  const [trialOffer, setTrialOffer] = useState<TrialOffer | null>(null);
  const offerAt = useRef(0);
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const ref = useRef<Store>(emptyStore);
  /**
   * 手機上這份資料最後一次被改動的時間，跟著存進 AsyncStorage。
   *
   * 載入時拿它和雲端的 `updatedAt` 比，**新的那份贏**。以前是雲端無條件蓋過本機，
   * 但雲端那份有可能比較舊：寫入有 1.5 秒 debounce、Firestore 沒有離線持久化，
   * 所以「離線練完就關掉」或「上完課馬上滑掉 app」的那些變動只存在手機上，
   * 下次開啟就被雲端的舊資料洗掉。
   */
  const localAt = useRef(0);
  /**
   * 這個帳號的雲端文件有沒有成功讀過一次。**沒讀過之前不寫 users/{uid}**：
   * 不知道雲端有什麼就整份覆蓋，等於拿手機上（可能是空的、可能是舊的）那份去賭。
   */
  const cloudReady = useRef(false);
  const uidRef = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 切換帳號時：先讀手機快取，再讀雲端
  useEffect(() => {
    let cancelled = false;
    const uid = user?.uid ?? null;
    uidRef.current = uid;
    setLoaded(false);
    setLoadFailed(false);
    // 上一個帳號還沒送出的那次寫入不能留到現在才跑：那時 ref 裡已經是別人的資料
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    localAt.current = 0;
    cloudReady.current = false;
    if (!uid) { ref.current = emptyStore; setStore(emptyStore); setEntitlement(freeEntitlement); return; }

    (async () => {
      let local: Store | null = null;
      try {
        const raw = await AsyncStorage.getItem(localKey(uid));
        if (raw) {
          const parsed = JSON.parse(raw);
          local = merge(parsed);
          // 舊版存的快取沒有這個欄位，當成 0：那些人維持原本「雲端為準」的行為
          localAt.current = Number(parsed?.updatedAt) || 0;
        }
      } catch { /* 忽略 */ }
      if (!cancelled && local) { ref.current = local; setStore(local); }

      try {
        const snap = await getDoc(doc(db, 'users', uid));
        if (cancelled) return;
        cloudReady.current = true;
        if (snap.exists()) {
          const cloudAt = Number(snap.data().updatedAt) || 0;
          if (local && localAt.current > cloudAt) {
            // 手機上那份比較新（上次的寫入沒送到）：留著它，並且補送上去
            pushCloud(uid);
          } else {
            const cloud = merge(snap.data() as Partial<Store>);
            ref.current = cloud; setStore(cloud);
            localAt.current = cloudAt;
            saveLocal(uid, cloud);
          }
        } else if (local) {
          pushCloud(uid);
        }
      } catch (e: any) {
        if (cancelled) return;
        // 權限被拒不是斷線：之後的寫入一樣會被規則擋下，蓋不到任何東西，照舊往下走就好
        if (e?.code === 'permission-denied') cloudReady.current = true;
        // 沒有快取又讀不到雲端：停在重試畫面，不要把他當新使用者（見 loadFailed 的說明）
        else if (!local) { setLoadFailed(true); return; }
        // 有快取的離線啟動照常用快取；雲端等 reconcile() 讀到之後才寫
      }

      // 分析紀錄在子集合，要另外讀一次；失敗（離線）時保留手機上的快取
      try {
        const plan = ref.current.profile.plan;
        const cloud = await fetchReports(uid, plan);
        if (cancelled) return;
        if (cloud) {
          // 舊版把紀錄存在 users 文件裡，雲端還沒有就先把手機上那份搬上去
          const local = ref.current.reports;
          const merged = cloud.length ? cloud : local;
          if (!cloud.length && local.length) local.forEach(r => pushReport(uid, r));
          const next = { ...ref.current, reports: trimReports(merged, plan) };
          ref.current = next; setStore(next);
          saveLocal(uid, next);
          // 超出額度的舊紀錄留在雲端會一直計費，而且使用者看不到也刪不掉
          if (cloud.length > next.reports.length) pruneReports(uid, next.reports);
        }
      } catch { /* 離線時使用快取 */ }

      if (!cancelled) setLoaded(true);

      /**
       * 對一次方案資格。
       *
       * 續訂、取消、退款**都不會通知 App**，所以不主動問就會停在上一次的狀態：
       * 取消的人還看得到付費標記，續訂的人反而以為自己掉回免費。
       *
       * 這裡更新的只是畫面上的顯示值——真正的額度是後端自己讀 entitlements 決定的，
       * 所以這一步失敗（離線）不影響任何功能，安靜吞掉就好。
       * 放在 setLoaded 之後：它可能要跟 App Store 來回一趟，不該卡住第一次進畫面。
       */
      if (!cancelled) syncAllRef.current();
    })();
    return () => { cancelled = true; };
  }, [user?.uid, reload]);

  /**
   * App 從背景回來時再對一次方案。
   *
   * 購買、取消、退款**有可能發生在 App 外面**：使用者去「設定 → 訂閱」取消，
   * 或是在 App Store 的付款表單上完成付款、我們的監聽卻沒收到（網路斷在那一刻）。
   * 只在冷啟動對一次的話，這些人會一直看到錯的方案標記，而且重開 App 才會好。
   */
  useEffect(() => {
    if (!user?.uid) return;
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') {
        // 啟動時離線、雲端一直沒讀到的人：回前景是最自然的重試時機
        if (!cloudReady.current && uidRef.current) void syncCloud(uidRef.current);
        syncAllRef.current();
        // 前一晚開著 App 放到隔天的人，冷啟動那次結算不會再跑
        settleRef.current();
        dailyRef.current();
      } else {
        // 切到背景之後 JS 的 timer 隨時會被凍住，而 app 在背景被系統收掉是常態——
        // 等那 1.5 秒的 debounce 等於賭它不會被收。趁還在跑先送出去
        flushPending();
      }
    });
    return () => sub.remove();
  }, [user?.uid]);

  /**
   * 跨過台北午夜時把剩餘次數對回來。
   *
   * 後端的額度是**比日期字串**決定的（functions 的 `taipeiDate()`），過 12 點
   * 那一刻就是新的一天，不需要任何排程、也不用重開 App——這部分本來就是對的。
   * 但畫面上那個數字只在冷啟動、回前景、呼叫完 AI 時才重讀，所以**一直開著 App
   * 跨過午夜的人**（晚上十一點多在練的那種）右上角會停在「0 次」。
   * 功能是好的，可是他看到 0 就不會再按，等於白擋。
   *
   * 分段醒（最多 30 分鐘）而不是一口氣排到午夜：長 timer 被系統延後或丟掉的話
   * 整晚都不會再對一次。醒來只比一個日期字串，對不上才去讀 Firestore，
   * 所以多醒幾次不花錢。
   */
  useEffect(() => {
    if (!user?.uid) return;
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      // +1 秒：剛好壓在邊界上醒來，有機會還比到舊的那一天
      timer = setTimeout(tick, Math.min(msToTaipeiMidnight() + 1_000, 30 * 60_000));
    };
    const tick = () => {
      // quotaDay 還空的代表第一次 refreshQuota 還沒回來（它自己會把數字補上）
      if (quotaDay.current && quotaDay.current !== taipeiDay()) refreshQuotaRef.current();
      arm();
    };
    arm();
    return () => clearTimeout(timer);
  }, [user?.uid]);

  function commit(fn: (s: Store) => Store) {
    const next = fn(ref.current);
    ref.current = next;
    setStore(next);
    const uid = uidRef.current;
    if (!uid) return;
    localAt.current = Date.now();
    saveLocal(uid, next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { timer.current = null; void syncCloud(uid); }, 1500);
  }

  /** 存手機快取。updatedAt 一起存，下次載入才比得出手機和雲端誰新 */
  function saveLocal(uid: string, s: Store) {
    AsyncStorage.setItem(localKey(uid), JSON.stringify({ ...s, updatedAt: localAt.current })).catch(() => {});
  }

  /** 把目前這份寫上雲端。呼叫前要確定 cloudReady（或剛讀過雲端） */
  function pushCloud(uid: string) {
    const cur = ref.current;
    // reports 不進這份文件：commit 是整份重寫，分析跟著走的話每加一次 XP
    // 都會重傳全部紀錄。它有自己的子集合，寫入只在產生那一次（lib/reports.ts）
    const { reports, ...rest } = cur;
    // 用 Date.now() 而不是 localAt：寫成功之後雲端要比手機「新一點」，
    // 下次載入才會走雲端那條路（內容一樣，但那條路才收得到別台裝置的變動）
    setDoc(doc(db, 'users', uid), { ...rest, updatedAt: Date.now() }).catch(() => {});
    // 排行榜跟著同一個 debounce 走：每加一次 XP 就寫一次雲端太浪費，
    // 而且榜單本來就不需要即時。退出排行榜的人要把既有的那筆刪掉，
    // 只停止更新的話他會永遠卡在榜上最後一次的分數。
    publishLeader(uid, cur);
  }

  /**
   * 啟動時沒讀到雲端的人，寫之前先補讀一次。
   * 規則和啟動時一樣：雲端比較新就收下來（別台裝置的進度），手機比較新就留著等下面推上去。
   */
  async function reconcile(uid: string): Promise<boolean> {
    if (cloudReady.current) return true;
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (uidRef.current !== uid) return false;
      if (snap.exists()) {
        const cloudAt = Number(snap.data().updatedAt) || 0;
        if (cloudAt > localAt.current) {
          // 分析紀錄不在這份文件裡，留手機上那份
          const cloud = { ...merge(snap.data() as Partial<Store>), reports: ref.current.reports };
          ref.current = cloud; setStore(cloud);
          localAt.current = cloudAt;
          saveLocal(uid, cloud);
        }
      }
      cloudReady.current = true;
      return true;
    } catch {
      return false;   // 還是離線：這次不寫，下一次 commit 或回前景再試
    }
  }

  async function syncCloud(uid: string) {
    if (!(await reconcile(uid))) return;
    // 等的期間換了帳號：ref 裡已經是別人的資料，不能寫到這個 uid 底下
    if (uidRef.current !== uid) return;
    pushCloud(uid);
  }

  /** 有還沒送出的變動就立刻送，不等 debounce */
  function flushPending() {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    if (uidRef.current) void syncCloud(uidRef.current);
  }

  useEffect(() => { setSpeechRate(store.profile.speechRate); }, [store.profile.speechRate]);

  // 分析報表的拆分維度。plan 用 profile.plan 就夠：這裡只拿來分群看，不拿來判斷權限
  useEffect(() => {
    if (!loaded) return;
    const p = store.profile;
    setUserProps({ level: p.startLevel, plan: p.plan, goal: p.goal, account: user?.isAnonymous ? 'guest' : 'member' });
  }, [loaded, store.profile.startLevel, store.profile.plan, store.profile.goal, user?.isAnonymous]);

  /**
   * 載入完成後推一次排行榜。
   *
   * 不能只靠 commit 推：commit 只在資料有變動時跑，所以在這版之前就已經在用的人、
   * 或換了手機剛同步下來的人，會一直不在榜上，直到他下次賺到 XP 為止。
   * 開 app 就推一次，榜單才會反映真實的使用者。
   */
  useEffect(() => {
    const uid = uidRef.current;
    if (!loaded || !uid) return;
    publishLeader(uid, ref.current);
  }, [loaded]);

  /**
   * 跟後端對一次方案資格，回傳對完之後的方案。
   *
   * **`profile.plan` 只是顯示值，權威在 `entitlements/{uid}`。** 所以這裡一律用
   * 後端的答案覆蓋本地，包含「降回免費」——取消或退款的人不該留著付費標記。
   *
   * 用 ref 包起來是因為 effect（冷啟動、回前景）要呼叫它，
   * 而它依賴 commit；放進 deps 會讓那兩個 effect 每次 render 都重跑。
   */
  async function refreshPlan(): Promise<PlanId> {
    const uid = uidRef.current;
    if (!uid) return ref.current.profile.plan;
    // 同時只跑一趟：這個函式掛在「回前景」上，而購買流程本身會讓 App 離開再回到前景
    // （Apple 的付款表單、雙重驗證都是另一個行程），事件會連著來好幾次。
    // 不擋的話每一次都各自跟 StoreKit 和後端來回一趟，疊起來把購買流程卡住
    if (planInFlight.current) return planInFlight.current;
    planInFlight.current = (async () => {
    try {
      const ent = await syncPlan(uid);
      setEntitlement(ent);
      const plan = ent.plan;
      if (plan !== ref.current.profile.plan) {
        commit(s => ({ ...s, profile: { ...s.profile, plan }, reports: trimReports(s.reports, plan) }));
      }
      return plan;
    } catch {
      // 離線時維持現狀：顯示值舊一點沒關係，額度本來就是後端說了算
      return ref.current.profile.plan;
    }
    })();
    try { return await planInFlight.current; } finally { planInFlight.current = null; }
  }
  const planInFlight = useRef<Promise<PlanId> | null>(null);
  const refreshPlanRef = useRef(refreshPlan);
  refreshPlanRef.current = refreshPlan;

  /**
   * 重新讀一次「今天還剩幾次 AI」。
   *
   * `aiRemaining` 原本只在呼叫 AI 回來那一刻被更新，而它又跟著 progress 存進手機和雲端，
   * 於是右上角那顆鈕會停在**上一次呼叫 AI 時**的數字：跨過午夜沒有歸零、
   * 在另一台手機用掉的次數看不到、剛升級完額度變大也不會變。
   *
   * 直接讀 `usage/{uid}`（firestore.rules 開了本人唯讀），不另外打一支 Cloud Function：
   * 一次 Firestore 讀取約 NT$0.00002，比為了一個數字喚醒一個實例便宜太多。
   * 上限用 plans.ts 的 aiPerDay——它和後端的 PLAN_ALLOWANCE 是同一組數字（兩邊要一起改）。
   */
  async function refreshQuota(planOverride?: PlanId) {
    const uid = uidRef.current;
    if (!uid) return;
    try {
      const snap = await getDoc(doc(db, 'usage', uid));
      const data = snap.data();
      // 日期界線要和後端的 taipeiDate() 一致：用本機時區算，出國的人會跨錯一天
      const day = taipeiDay();
      const used = data && data.date === day ? Number(data.count) || 0 : 0;
      const plan = planOverride ?? ref.current.profile.plan;
      const limit = userRef.current?.isAnonymous ? guestLimits.aiPerDay : planById(plan).aiPerDay;
      const left = Math.max(0, limit - used);
      // 記下這個數字算的是哪一天，跨午夜的 timer 靠它判斷該不該重讀
      quotaDay.current = day;
      if (left !== ref.current.progress.aiRemaining) {
        commit(s => ({ ...s, progress: { ...s.progress, aiRemaining: left } }));
      }
    } catch { /* 離線時維持現狀：這只是顯示值，擋不擋得住一律由後端決定 */ }
  }
  /** 目前畫面上那個剩餘次數是哪一天算的（台北日）。空字串代表還沒讀過 */
  const quotaDay = useRef('');
  const refreshQuotaRef = useRef(refreshQuota);
  refreshQuotaRef.current = refreshQuota;
  const userRef = useRef(user);
  userRef.current = user;

  /** 方案對完順手把次數也對一次：升級當下後端會重置當天用量，不重讀會看到舊數字 */
  async function syncPlanAndQuota() {
    const plan = await refreshPlanRef.current();
    void refreshTrialOffer(plan);
    await refreshQuotaRef.current(plan);
    return plan;
  }
  /**
   * 問商店還有沒有免費試用可以用。沒訂閱的人才問，而且 10 分鐘內不重問：
   * 這個掛在回前景上，付款表單本身就會讓 App 離開又回來。
   */
  async function refreshTrialOffer(plan: PlanId) {
    if (plan !== 'free') { offerAt.current = 0; setTrialOffer(null); return; }
    if (!IAP_AVAILABLE || !iapSupported() || Date.now() - offerAt.current < 10 * 60_000) return;
    offerAt.current = Date.now();
    try {
      const items = plans.flatMap(p => (p.productId ? [{ planId: p.id, sku: p.productId.monthly }] : []));
      setTrialOffer(await fetchTrialOffer(items));
    } catch { offerAt.current = 0; setTrialOffer(null); }
  }
  const syncAllRef = useRef(syncPlanAndQuota);
  syncAllRef.current = syncPlanAndQuota;

  const withProgress = (fn: (p: Progress) => Progress) => commit(s => ({ ...s, progress: fn(s.progress) }));

  /**
   * 上完課、讀完讀物後，ゆい順口傳一句（見 lib/inbox.ts 的 yuiEventFor）。
   *
   * 不蓋掉還沒讀的 welcome／followup：那兩種是專門寫給他的（接上一場聊的事），
   * 比一句「今天吃了什麼」重要得多。蓋掉的只有前幾天沒回的 event。
   */
  const yuiAfter = (lessonId: string) => {
    const p = ref.current.progress;
    const day = today();
    if (p.yuiEventDay === day) return;
    const now = Date.now();
    // 每日問候可以蓋：剛上完便利商店時問「今天吃了什麼」，比早上那句「おはよう」貼近
    if (p.inbox && p.inbox.kind !== 'event' && p.inbox.kind !== 'daily' && now < p.inbox.deliverAt + INBOX_TTL_MS) return;
    let line;
    if (isReadingLesson(lessonId)) {
      const r = readingById(lessonId.replace(/^read-/, ''));
      line = r ? yuiEventFor({ kind: 'reading', title: r.title, titleZh: r.titleZh }) : null;
    } else {
      const r = lessonRef(lessonId);
      line = r ? yuiEventFor({ kind: 'lesson', lessonKind: r.lesson.kind, category: r.topic?.cat }) : null;
    }
    if (!line) return;
    withProgress(q => ({
      ...q, yuiWelcomed: true, yuiEventDay: day,
      inbox: { id: `e${now}`, ja: line.ja, zh: line.zh, kind: 'event', from: lessonId, deliverAt: now + EVENT_DELAY_MS },
    }));
  };

  /**
   * 從沒聊過的人，一進 App 就有一則ゆい的訊息在首頁等著。
   *
   * AI 會話用的人少，最大的原因是要自己決定「去聊」和「聊什麼」。
   * 這則讓他什麼都不用決定：ゆい先開口了，回她就好。
   * 用「交朋友」情境本來就有的開場白，不花 API。
   *
   * 不等第一堂課：原本排在第一堂課之後，但沒上完課就離開的人（最多的那一群）
   * 永遠看不到它。新手設定一走完就送，新手會被直接帶進第一堂課，
   * 回到首頁時最上面就是她的訊息。
   * 已經在用、但從沒聊過的老使用者也會收到一次（更新後第一次開 App）。
   */
  const onboarded = store.profile.onboarded;
  useEffect(() => {
    if (!loaded || !onboarded) return;
    const p = ref.current.progress;
    if (p.yuiWelcomed || p.inbox) return;
    if (p.chats > 0 || p.chatNotes.length > 0 || ref.current.reports.length > 0) return;
    const sc = scenarioById(YUI_SCENARIO);
    if (!sc?.opening) return;
    const now = Date.now();
    withProgress(q => ({
      ...q, yuiWelcomed: true,
      inbox: { id: String(now), ja: sc.opening!, zh: sc.openingZh ?? '', kind: 'welcome', deliverAt: now },
    }));
  }, [loaded, onboarded]);

  /**
   * 那天沒別的訊息時，ゆい傳一句問候（內容見 inbox.ts 的 yuiDailyFor）。
   * 開 App 和回前景時各問一次：前一晚開著放到隔天的人，冷啟動那次不會再跑。
   *
   * 一天一則，而且那天讀過她任何一則（clearInbox 會記下日期）就不再傳——
   * 剛回完她的事件訊息，過一下又跳一句「おはよう」，就從朋友變成機器人。
   * 還沒送達或還沒過期的其他訊息（今晚的 followUp、40 秒後的事件訊息）不蓋。
   * 新人讓給開場白：還沒打過招呼的人，第一則要是「交朋友」那句。
   */
  function yuiDaily() {
    if (!loadedRef.current || !ref.current.profile.onboarded) return;
    const p = ref.current.progress;
    const day = today();
    if (p.yuiDailyDay === day) return;
    if (!p.yuiWelcomed && p.chats === 0 && p.chatNotes.length === 0 && ref.current.reports.length === 0) return;
    const now = Date.now();
    if (p.inbox && p.inbox.kind !== 'daily' && p.inbox.kind !== 'quiz' && now < p.inbox.deliverAt + INBOX_TTL_MS) return;
    // 紀錄夠出題、而且昨天和今天都沒考過，這天的問候換成小考邀請。
    // 隔天才一次：天天被考就從朋友變成老師，而問候本身也是讓人回來的理由
    // 節日、節氣交節那天換成講節令（見 yuiSeasonFor），排在週日回顧和小考前面：
    // 一年只有四十幾天，撞到時那兩樣隔天就有下一次，節令過了就要等一年
    const season = yuiSeasonFor(day);
    const material = quizMaterial({ words: ref.current.words, misses: p.misses, jlpt: p.jlpt, reports: ref.current.reports, mapQuiz: p.mapQuiz });
    // 週日換成回顧（見 yuiWeeklyFor），排在小考前面：一週一次，小考隔天就有下一次
    const weekly = !season && new Date(now).getDay() === 0 ? yuiWeeklyFor({
      lessons: p.lessonLog.filter(r => now - r.at < 7 * 86400000 && !isReadingLesson(r.id)).length,
      words: ref.current.words.filter(w => now - w.savedAt < 7 * 86400000).map(w => w.ja),
    }) : null;
    const quiz = !season && !weekly && material.length >= QUIZ_MIN && p.quizDay !== day && p.quizDay !== yesterday();
    const line = season ?? weekly ?? (quiz ? yuiQuizInvite(material) : yuiDailyFor(new Date(now)));
    withProgress(q => ({
      ...q, yuiWelcomed: true, yuiDailyDay: day,
      inbox: { id: `${quiz ? 'q' : 'd'}${now}`, ja: line.ja, zh: line.zh, kind: quiz ? 'quiz' : 'daily', deliverAt: now },
    }));
  }
  const dailyRef = useRef(yuiDaily);
  dailyRef.current = yuiDaily;
  useEffect(() => { if (loaded && onboarded) dailyRef.current(); }, [loaded, onboarded]);


  // 訊息變了就讓提醒重排：送達那天的提醒會換成她的訊息
  const inboxId = store.progress.inbox?.id ?? '';
  useEffect(() => {
    if (loaded) void setYuiReminder(ref.current.progress.inbox);
  }, [loaded, inboxId]);

  /**
   * 結算連續紀錄：漏掉的日子保護卡夠補就補上。
   * 要在載入完成後跑（之前 ref 裡可能還是空白資料），回前景再跑一次。
   */
  function settleStreak() {
    if (!loadedRef.current) return;
    const { next, used } = settle(ref.current.progress, today());
    if (!used) return;
    track('streak_freeze_used', { n: used, streak: next.streak });
    withProgress(p => ({ ...p, ...next }));
  }
  const loadedRef = useRef(false);
  loadedRef.current = loaded;
  const settleRef = useRef(settleStreak);
  settleRef.current = settleStreak;
  useEffect(() => { if (loaded) settleRef.current(); }, [loaded]);

  // 晚上那則提醒要知道「連續幾天、最後是哪天」才講得出「連續 12 天就要斷了」
  const { streak: rawStreak, lastDay } = store.progress;
  useEffect(() => {
    if (loaded) void setStreakReminder(rawStreak, lastDay);
  }, [loaded, rawStreak, lastDay]);

  const member = isMember(entitlement.plan, store.profile.plan);
  const trialActive = entitlement.plan !== 'free' && !!entitlement.trial;
  const value: DataCtx = {
    ...store,
    member,
    trialActive,
    trialOffer: member ? null : trialOffer,
    loaded,
    loadFailed,
    retryLoad: () => setReload(n => n + 1),
    entitlement,
    // 方案變動時順手砍一次：降級後畫面不該還看得到超出額度的分析
    refreshPlan,
    refreshQuota: () => refreshQuotaRef.current(),
    setProfile: p => {
      commit(s => {
        const profile = { ...s.profile, ...p };
        return { ...s, profile, reports: trimReports(s.reports, profile.plan) };
      });
      // 降級砍掉的那幾筆也要從雲端清掉
      if (uidRef.current) pruneReports(uidRef.current, ref.current.reports);
    },
    addXp: n => {
      const t = today();
      // 先結算再記今天：前一晚開著 App 到隔天才上課的人，回前景那次結算可能還沒跑
      const settled = settle(ref.current.progress, t).next;
      const { next, earned } = recordDay(settled, t);
      if (earned) track('streak_freeze_earned', { streak: next.streak });
      if (next.streak !== settled.streak) track('streak_day', { streak: next.streak });
      withProgress(p => {
        const todayXp = p.todayXp.date === t ? p.todayXp.xp + n : n;
        return { ...p, ...next, xp: p.xp + n, todayXp: { date: t, xp: todayXp } };
      });
    },
    completeLesson: id => {
      // 只在第一次完成時記：重做一次不是新的學習行為，算進去會讓留存率看起來比實際好
      const first = !ref.current.progress.completed.includes(id);
      // 要在寫入之前數：commit 會同步改掉 ref，寫完再數的話第一堂課時已經是 1，
      // first_lesson_complete 和 Meta 的「完成教學」就永遠不會送出（11 月初到 12/09 都是這樣漏掉的）
      const doneBefore = ref.current.progress.completed.filter(x => !isReadingLesson(x)).length;
      withProgress(p => ({
        ...p, resume: null, completed: p.completed.includes(id) ? p.completed : [...p.completed, id],
      }));
      // 今天練到東西了：把今晚那一則「今天的日語還沒練」取消掉。
      // 重做一次也算——重點是「他今天有打開來練」，不是這堂是不是第一次完成
      practicedToday();
      if (first) {
        track(isReadingLesson(id) ? 'reading_complete' : 'lesson_complete', { level: ref.current.profile.startLevel });
        // 「有沒有完成第一堂課」是留存最強的單一指標，所以另外送一筆。
        // GA4 的轉換要能單獨選一個事件名，混在 lesson_complete 的參數裡挑不出來。
        if (!isReadingLesson(id) && doneBefore === 0) {
          track('first_lesson_complete', { level: ref.current.profile.startLevel });
          // 同一個時間點也回報給 Meta：之後廣告可以改成找「會上完第一堂」的人，而不只是會裝的人
          metaFirstLesson();
        }
        yuiAfter(id);
      }
    },
    setResume: (lessonId, step) => withProgress(p => ({ ...p, resume: { lessonId, step } })),
    clearResume: () => withProgress(p => ({ ...p, resume: null })),
    recordChat: () => {
      // 練過一場 AI 會話也是練：不算的話，今晚還是會跳「今天的日語還沒練」
      practicedToday();
      withProgress(p => ({ ...p, chats: p.chats + 1 }));
    },
    // 後端回來的剩餘次數也要記下「這是哪一天的」：跨午夜的 timer 靠 quotaDay 判斷
    // 該不該重讀，而冷啟動時 refreshQuota 要是失敗了（離線），它會一直是空字串，
    // 之後就算靠這條路把數字補上，午夜那一刻也不會再對一次
    setAiRemaining: n => { quotaDay.current = taipeiDay(); withProgress(p => ({ ...p, aiRemaining: n })); },
    setReview: r => withProgress(p => ({ ...p, review: { ...p.review, ...r } })),
    /**
     * 中途離開也要留下痕跡。
     *
     * 不經過 AI、不扣額度：只是把輪數和他最後說的話記下來，
     * 下一場在同一個情境時組進 prompt（見 chatMemory）。
     * 一輪就走的通常是點錯進來，記了只會讓 AI 硬接一句沒頭沒尾的話。
     */
    saveChatNote: (scenarioId, turns, tail) => {
      if (turns < 2 || !tail.trim()) return;
      withProgress(p => ({ ...p, chatNotes: addChatNote(p.chatNotes, { scenarioId, at: Date.now(), turns, tail: tail.trim().slice(0, 120) }) }));
    },
    queueYui: ({ ja, zh, from }) => {
      if (!ja.trim()) return;
      // 送達時間要對齊每日提醒（見 nextDelivery），所以要先讀使用者設的鐘點
      void reminderHour().then(hour => {
        const now = Date.now();
        withProgress(p => ({
          ...p, yuiWelcomed: true,
          inbox: { id: String(now), ja: ja.trim(), zh: zh.trim(), kind: 'followup', from, deliverAt: nextDelivery(now, hour) },
        }));
      });
    },
    // 記下今天讀過：當天不再補每日問候（見 yuiDaily）
    clearInbox: () => { if (ref.current.progress.inbox) withProgress(p => ({ ...p, inbox: null, yuiDailyDay: today() })); },
    saveReport: (scenarioId, report, lessonId) => {
      const uid = uidRef.current;
      const entry = makeReport(scenarioId, report, lessonId);
      const dropped = ref.current.reports.slice(retentionOf(ref.current.profile.plan) - 1);
      commit(s => ({
        ...s,
        reports: addReport(s.reports, entry, s.profile.plan),
        // 這個情境有正式分析了，中途離開那筆線索就過期了：
        // 留著會讓下一場的 prompt 同時說「上次聊完有分析」和「上次沒聊完就走」
        progress: {
          ...s.progress, chatNotes: s.progress.chatNotes.filter(n => n.scenarioId !== scenarioId),
          habitLog: [habitEntry(entry), ...s.progress.habitLog].slice(0, MAX_HABIT_LOG),
        },
      }));
      if (!uid) return;
      pushReport(uid, entry);
      // 被擠出額度的那幾筆要一起從雲端刪掉，不然會變成看不到也刪不掉的孤兒
      dropped.forEach(r => dropReport(uid, r.id));
    },
    removeReport: id => {
      commit(s => ({ ...s, reports: s.reports.filter(r => r.id !== id) }));
      if (uidRef.current) dropReport(uidRef.current, id);
    },
    isSaved: ja => store.words.some(w => w.ja === ja),
    toggleWord: w => commit(s => s.words.some(x => x.ja === w.ja)
      ? { ...s, words: s.words.filter(x => x.ja !== w.ja) }
      : { ...s, words: [{ ...w, savedAt: Date.now(), box: 0, due: today() }, ...s.words] }),
    addWord: w => {
      if (ref.current.words.some(x => x.ja === w.ja)) return false;
      commit(s => ({ ...s, words: [{ ...w, savedAt: Date.now(), box: 0, due: today() }, ...s.words] }));
      return true;
    },
    // 重試時詞條已經在列表裡，只補內容，不要動 box／due——那會把複習進度歸零
    fillWord: (ja, patch) => commit(s => ({
      ...s, words: s.words.map(w => (w.ja === ja ? { ...w, ...patch } : w)),
    })),
    removeWord: ja => commit(s => ({ ...s, words: s.words.filter(w => w.ja !== ja) })),
    recordMiss: m => withProgress(p => {
      const k = missKey(m);
      // 同一題錯第二次就把它移到最前面，不重複存
      return { ...p, misses: [{ ...m, at: Date.now() }, ...p.misses.filter(x => missKey(x) !== k)].slice(0, MAX_MISSES) };
    }),
    recordLessonResult: r => withProgress(p => ({
      ...p, lessonLog: [{ ...r, at: Date.now() }, ...p.lessonLog].slice(0, MAX_LESSON_LOG),
    })),
    finishQuiz: resolved => withProgress(p => ({
      ...p, quizDay: today(), misses: p.misses.filter(m => !resolved.includes(missKey(m))),
      // 小考答對的圖鑑錯詞也移掉：不然同一個詞會一直被ゆい拿出來考
      mapQuiz: Object.fromEntries(Object.entries(p.mapQuiz).map(([id, r]) =>
        [id, { ...r, miss: r.miss.filter(ja => !resolved.includes(mapMissKey(id, ja))) }])),
    })),
    reviewWord: (ja, known) => commit(s => ({
      ...s,
      words: s.words.map(w => {
        if (w.ja !== ja) return w;
        const box = known ? Math.min(w.box + 1, INTERVALS.length - 1) : 0;
        return { ...w, box, due: addDays(Math.max(INTERVALS[box], known ? 1 : 0)) };
      }),
    })),
    dueWords: () => store.words.filter(w => w.due <= today()),
    todayXp: () => (store.progress.todayXp.date === today() ? store.progress.todayXp.xp : 0),
    streak: () => liveStreak(store.progress, today()),
    // 要看「今天有沒有籤」，不是只看 lastCheckin：更新前用舊版（按一下 +5 XP）簽過的人
    // lastCheckin 是今天但沒有籤，只看前者的話畫面會去讀一支不存在的籤，按抽籤又被當成已簽過，
    // 搖完什麼都不出來
    checkedInToday: store.progress.lastCheckin === today() && store.progress.omikuji?.day === today(),
    checkin: () => {
      const t = today();
      const p0 = ref.current.progress;
      if (p0.lastCheckin === t && p0.omikuji?.day === t) return null;
      // 今天已經用舊版簽過：讓他補抽一支籤，但次數已經算過、舊版給的分要扣掉
      const legacy = p0.lastCheckin === t;
      const nth = legacy ? p0.checkins : p0.checkins + 1;
      const seen = p0.omikujiSeen;
      const luck = drawLuck(nth, Math.random());
      const phrase = pickPhrase(seen, Math.random());
      const line = Math.floor(Math.random() * luckLines[luck].length);
      const draw: OmikujiDraw = { day: t, luck, id: phrase.id, line, xp: checkinXp(luck, nth), fresh: !seen.includes(phrase.id) };
      track('checkin', { n: nth, luck });
      // 不走 addXp：簽到不算「今天有學」，算進去的話打開按一下就能維持連續學習，
      // 那條紀錄就失去意義了。也不算進 todayXp（每日目標是學習目標）
      const gain = legacy ? Math.max(0, draw.xp - LEGACY_CHECKIN_XP) : draw.xp;
      withProgress(p => ({ ...p, xp: p.xp + gain, checkins: nth, lastCheckin: t, omikuji: draw,
        omikujiSeen: p.omikujiSeen.includes(phrase.id) ? p.omikujiSeen : [...p.omikujiSeen, phrase.id] }));
      return draw;
    },
    answerJlpt: (qid, correct) => {
      const gain = correct && !ref.current.progress.jlptXp.includes(qid) ? JLPT_XP : 0;
      // 答題也是練：不算的話今晚還是會跳「今天的日語還沒練」。答錯也算，他確實打開來練了
      practicedToday();
      // 走 addXp：答對的分要算進連續學習和每日目標，跟上課一樣
      if (gain) value.addXp(gain);
      withProgress(p => ({
        ...p, jlpt: { ...p.jlpt, [qid]: correct },
        jlptXp: gain ? [...p.jlptXp, qid] : p.jlptXp,
      }));
      return gain;
    },
    finishMapQuiz: (mapId, right, wrong, total) => {
      const prev = ref.current.progress.mapQuiz[mapId];
      const fresh = right.filter(ja => !prev?.ok.includes(ja));
      // 只給第一次答對的詞：同一張重考十次不該拿十次分，跟日檢同一條規則
      const gain = fresh.length * MAP_QUIZ_XP;
      if (gain) value.addXp(gain); else practicedToday();
      withProgress(p => {
        const old = p.mapQuiz[mapId];
        return { ...p, mapQuiz: { ...p.mapQuiz, [mapId]: {
          best: Math.max(old?.best ?? 0, right.length), total,
          ok: [...(old?.ok ?? []), ...fresh],
          // 新錯的放前面；這次答對的拿掉
          miss: [...wrong, ...(old?.miss ?? []).filter(ja => !wrong.includes(ja) && !right.includes(ja))].slice(0, MAX_MAP_MISS),
          at: Date.now(),
        } } };
      });
      return gain;
    },
    finishMapTalk: mapId => {
      const first = !ref.current.progress.mapTalk[mapId];
      // 只給第一次：同一段對話背熟了再練十次不該拿十次分（和實戰測驗同一條規則）
      const gain = first ? MAP_TALK_XP : 0;
      if (gain) value.addXp(gain); else practicedToday();
      withProgress(p => ({ ...p, mapTalk: { ...p.mapTalk,
        [mapId]: { n: (p.mapTalk[mapId]?.n ?? 0) + 1, at: Date.now() } } }));
      return gain;
    },
    finishMachine: (id, perfect) => {
      const gain = ref.current.progress.machines[id] ? 0 : MACHINE_XP;
      if (gain) value.addXp(gain); else practicedToday();
      withProgress(p => ({ ...p, machines: { ...p.machines, [id]: {
        n: (p.machines[id]?.n ?? 0) + 1, at: Date.now(), best: Math.max(p.machines[id]?.best ?? 0, perfect),
      } } }));
      return gain;
    },
    finishPractice: topicId => {
      withProgress(p => ({ ...p, practice: { ...p.practice,
        [topicId]: { n: (p.practice[topicId]?.n ?? 0) + 1, at: Date.now() } } }));
    },
    finishChapterReview: (key, { ok, q }, resolved) => {
      const old = ref.current.progress.chapterReview[key];
      // 完成分只給第一次：同一份重做十次不該拿十次（每題的分照給，和上課重上一樣）
      const gain = old ? 0 : CHAPTER_REVIEW_XP.finish;
      if (gain) value.addXp(gain); else practicedToday();
      withProgress(p => ({
        ...p,
        misses: p.misses.filter(m => !resolved.includes(missKey(m))),
        chapterReview: { ...p.chapterReview,
          [key]: { n: (old?.n ?? 0) + 1, at: Date.now(), ok, q, best: Math.max(ok, old?.best ?? 0) } },
      }));
      return gain;
    },
    toggleEatSaved: (shop, area) => {
      withProgress(p => {
        const old = p.eats[shop.id];
        const rec: EatRecord = old
          ? { ...old, saved: !old.saved, at: Date.now() }
          : { name: shop.name, area, genre: shop.genre, saved: true, visits: 0, firstVisit: 0, at: Date.now() };
        // 取消收藏又沒去過的店整筆拿掉，清單才不會留一堆空殼
        const { [shop.id]: _, ...rest } = p.eats;
        return { ...p, eats: !rec.saved && !rec.visits ? rest : { ...p.eats, [shop.id]: rec } };
      });
    },
    visitEat: (shop, area) => {
      const p0 = ref.current.progress;
      const first = !p0.eats[shop.id]?.visits;
      const day = today();
      const todayCount = Object.values(p0.eats).filter(e => e.firstVisit && dayString(new Date(e.firstVisit)) === day).length;
      const gain = first && todayCount < EAT_VISIT_DAILY ? EAT_VISIT_XP : 0;
      if (gain) value.addXp(gain); else practicedToday();
      withProgress(p => {
        const old = p.eats[shop.id];
        const now = Date.now();
        return { ...p, eats: { ...p.eats, [shop.id]: {
          name: shop.name, area, genre: shop.genre, saved: old?.saved ?? false,
          visits: (old?.visits ?? 0) + 1, firstVisit: old?.firstVisit || now, at: now,
        } } };
      });
      return gain;
    },
    setEatReview: (shopId, rec, tags) => {
      withProgress(p => (p.eats[shopId] ? { ...p, eats: { ...p.eats, [shopId]: { ...p.eats[shopId], rec, tags } } } : p));
    },
    savePlacement: (r, q, from) => {
      const row: PlacementLogRow = { at: r.at, vocab: r.vocab, cefr: r.cefr, ...(from ? { from } : {}), ...(q ? { q } : {}) };
      withProgress(p => ({ ...p, placement: r,
        placementLog: [row, ...p.placementLog].slice(0, MAX_PLACEMENT_LOG) }));
    },
    resetProgress: () => commit(s => ({ ...s, progress: emptyStore.progress })),
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/**
 * 程度從四階改成兩階，舊資料裡還有 L1／L4。
 * 沒搬的話 levelShort[startLevel] 會是 undefined，畫面直接空一塊。
 */
function migrateLevel(p: Profile): Profile {
  const old = p.startLevel as string;
  if (old === 'L1') return { ...p, startLevel: 'L2' };
  if (old === 'L4') return { ...p, startLevel: 'L3' };
  return p;
}

function parsePlacement(x: any): PlacementResult | null {
  if (!x || typeof x.at !== 'number' || typeof x.vocab !== 'number') return null;
  if (!['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(x.cefr)) return null;
  const seen = Array.isArray(x.seen) ? x.seen.filter((id: any) => typeof id === 'string').slice(0, 40) : undefined;
  return { at: x.at, vocab: x.vocab, cefr: x.cefr, ...(seen ? { seen } : {}) };
}

function merge(d: Partial<Store>): Store {
  return {
    profile: migrateLevel({ ...emptyStore.profile, ...(d.profile ?? {}) }),
    progress: {
      ...emptyStore.progress, ...(d.progress ?? {}),
      // review 是後來才加的欄位，雲端舊資料沒有，要再補一層預設
      review: { ...emptyReview, ...(d.progress?.review ?? {}) },
      // chatNotes 也是後來才加的，舊資料沒有這個欄位
      chatNotes: Array.isArray(d.progress?.chatNotes) ? d.progress.chatNotes : [],
      inbox: parseInbox(d.progress?.inbox),
      yuiWelcomed: d.progress?.yuiWelcomed === true,
      yuiEventDay: typeof d.progress?.yuiEventDay === 'string' ? d.progress.yuiEventDay : null,
      yuiDailyDay: typeof d.progress?.yuiDailyDay === 'string' ? d.progress.yuiDailyDay : null,
      misses: Array.isArray(d.progress?.misses)
        ? d.progress.misses.filter((m: any) => m && typeof m.line === 'string' && typeof m.question === 'string' && typeof m.answer === 'string').slice(0, MAX_MISSES)
        : [],
      lessonLog: Array.isArray(d.progress?.lessonLog)
        ? d.progress.lessonLog.filter((r: any) => r && typeof r.id === 'string' && typeof r.at === 'number').slice(0, MAX_LESSON_LOG)
        : [],
      quizDay: typeof d.progress?.quizDay === 'string' ? d.progress.quizDay : null,
      habitLog: parseHabitLog(d.progress?.habitLog),
      // 以下是連續保護和簽到，後來才加的。舊資料的週曆用 streak 往回推，不然更新後整排空白
      days: Array.isArray(d.progress?.days) ? d.progress.days
        : backfillDays(Number(d.progress?.streak) || 0, d.progress?.lastDay ?? null, today()),
      frozenDays: Array.isArray(d.progress?.frozenDays) ? d.progress.frozenDays : [],
      freezes: typeof d.progress?.freezes === 'number'
        ? Math.max(0, Math.min(MAX_FREEZES, d.progress.freezes)) : emptyStore.progress.freezes,
      checkins: Number(d.progress?.checkins) || 0,
      lastCheckin: typeof d.progress?.lastCheckin === 'string' ? d.progress.lastCheckin : null,
      // 抽籤是後來才加的。結果形狀不對就當作沒抽過今天的籤顯示不出來，不要整頁炸掉
      omikuji: parseDraw(d.progress?.omikuji),
      omikujiSeen: Array.isArray(d.progress?.omikujiSeen) ? d.progress.omikujiSeen.filter((x: unknown) => typeof x === 'string') : [],
      // 日檢是後來才加的
      jlpt: d.progress?.jlpt && typeof d.progress.jlpt === 'object' ? d.progress.jlpt : {},
      jlptXp: Array.isArray(d.progress?.jlptXp) ? d.progress.jlptXp : [],
      // 程度測驗是後來才加的。形狀不對就當沒測過，不要讓結果頁拿 undefined 去畫
      placement: parsePlacement(d.progress?.placement),
      placementLog: Array.isArray(d.progress?.placementLog)
        ? d.progress.placementLog.filter((x: any) => x && typeof x.at === 'number' && typeof x.vocab === 'number').slice(0, MAX_PLACEMENT_LOG)
        : [],
      // 存下來的剩餘次數是「上次呼叫 AI 當下」的，跨日或換手機就是錯的數字。
      // 一律當成還不知道，由 refreshQuota() 讀 usage/{uid} 補上——
      // 寧願先不顯示次數，也不要顯示一個錯的
      aiRemaining: null,
      // 圖鑑測驗是後來才加的。形狀不對的那一張當沒考過，不要讓「學會 n/18」拿 undefined 去算
      mapQuiz: parseMapQuiz(d.progress?.mapQuiz),
      mapTalk: parseMapTalk(d.progress?.mapTalk),
      practice: parseMapTalk(d.progress?.practice),
      machines: parseMachines(d.progress?.machines),
      chapterReview: parseChapterReview(d.progress?.chapterReview),
      eats: parseEats(d.progress?.eats),
    },
    words: Array.isArray(d.words) ? d.words : [],
    // 降級的人要在載入時就砍到方案額度，不然舊紀錄會比方案說明多
    reports: trimReports(Array.isArray(d.reports) ? d.reports : [], d.profile?.plan ?? 'free'),
  };
}

export function useData() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useData 必須在 DataProvider 內使用');
  return c;
}
