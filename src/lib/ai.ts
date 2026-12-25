import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';
import { LevelId, Scenario } from '../content/types';
import Constants from 'expo-constants';
import type { PhotoMapBody } from '../content/photoMap';

export type ChatMsg = { role: 'user' | 'assistant'; content: string };

export type ChatReply = {
  reply: string;
  reading: string;
  replyZh: string;
  /** 學習者最後一句做得好的地方（繁中一句）。舊版後端沒有，整句中文時是空字串 */
  praise?: string;
  correction: { corrected: string; explanation: string } | null;
  hints: { ja: string; zh: string }[];
  /** 填空句型：ja 裡有一格「＿＿」，options 是填得進去的詞。舊版後端沒有 */
  frame?: { ja: string; zh: string; options: string[] };
  missionComplete: boolean;
  remaining: number;
  /** 回覆的語音（base64 MP3），後端產生失敗時沒有 */
  audio?: string;
  /** 下次由ゆい主動傳的訊息（見 lib/inbox.ts）。舊版後端和第一句之前沒有 */
  followUp?: { ja: string; zh: string };
};

export type ChatReport = {
  overall: number;
  scores: { grammar: number; vocabulary: number; politeness: number; fluency: number };
  missionComplete: boolean;
  summary: string;
  strengths: string[];
  /** cat 是新版後端才有的毛病類別（lib/habits.ts），舊紀錄沒有就用說明文字推 */
  improvements: { issue: string; better: string; explanation: string; cat?: string }[];
  keyPhrases: { ja: string; zh: string }[];
  remaining: number;
};

/**
 * 後端**只拿 id 查自己那份情境**（functions/src/scenarios.ts），送上去的角色和情境文字
 * 它一概不採用——改 client 也只能挑既有的 83 個主題，不能自創情境把 AI 當通用助理。
 * title 仍然送：已經上架的舊 build 沒送 id，後端靠標題反查，兩邊都留著才不會斷。
 */
type ScenarioInput = Pick<Scenario, 'id' | 'title'>;
const pick = (s: Scenario): ScenarioInput => ({ id: s.id, title: s.title });

function friendly(e: any): Error {
  const code: string = e?.code ?? '';
  // quota 旗標：畫面要分得出「額度用完」和「壞掉了」。前者不是失敗，
  // 會話照樣該算完成（見 ChatScreen 的 finish）；只比對訊息文字的話改一次文案就斷
  if (code.includes('resource-exhausted')) {
    return Object.assign(new Error(e.message || '今天的 AI 次數已用完，明天再來吧'), { quota: true });
  }
  if (code.includes('unauthenticated')) return new Error('請先登入再使用 AI 功能');
  if (code.includes('invalid-argument')) return new Error(e.message || '輸入內容有誤');
  // [0] 是連線中途斷掉、完全沒收到回應（Firebase 把 HTTP 狀態寫在訊息裡），不能說成是 AI 的問題。
  // 也不要寫「沒有扣次數」：斷在等結果的時候，後端其實已經做完也扣了
  if (/\[0\]/.test(e?.message ?? '')) return Object.assign(new Error('網路連線中斷了，換個網路，或稍後再試一次'), { offline: true });
  return new Error('AI 暫時無法回應，請稍後再試');
}

async function call<T>(name: string, data: unknown): Promise<T> {
  try {
    const res = await httpsCallable(functions, name)(data);
    return res.data as T;
  } catch (e) {
    throw friendly(e);
  }
}

/**
 * 「這個學習者是誰」。後端會把它拼進 system prompt，AI 才不會每次都像初次見面。
 * 全部選填，沒填的欄位後端會整段略過。
 */
export type Learner = {
  jaName?: string;
  intro?: string;
  goal?: string;
  /** 最近幾場會話的摘要（見 lib/reports.ts 的 chatMemory） */
  recent?: string[];
  weak?: string[];
  /** 單字本裡還不熟的詞，後端會要求 AI 自然地用進對話 */
  words?: { ja: string; zh?: string }[];
  /** 一行學習進度（段位、連續天數、完成堂數） */
  progress?: string;
  /** 上一場沒做分析就離開的對話聊到哪 */
  lastTurn?: string;
  /** 課後跟ゆい演一次：剛上完那堂的句子，後端會要角色製造讓他用上的時機（見 lib/practice.ts） */
  lesson?: { title: string; phrases: { ja: string; zh: string }[] };
};

/**
 * voice、rate 有給時，後端會把回覆的語音一起回傳，省掉一次往返。
 *
 * learner 每一次呼叫都要送：後端是無狀態的，不送就等於失憶。
 * 多出來的 input token 大約 150〜250 個，一次不到 NT$0.0001。
 */
export const aiChat = (
  scenario: Scenario, level: LevelId, messages: ChatMsg[],
  speech?: { voice: 'female' | 'male'; rate: number }, learner?: Learner,
) => call<ChatReply>('aiChat', { scenario: pick(scenario), level, messages, ...(speech ?? {}), learner });

/**
 * 拆段會話的第一段：只拿角色的回覆，不帶語音（手機自己叫 aiSpeak，文字就不用等合成）。
 * 稱讚、糾正、提示走 aiCoach，在使用者讀回覆的時候才在背景產。原因見後端 aiChat 的 mode。
 */
export type ChatReplyOnly = Pick<ChatReply, 'reply' | 'reading' | 'replyZh' | 'missionComplete' | 'remaining'>;
/** practiceId：課後練習的那一場，後端整場只扣一次額度（見 functions 的 usePracticeTurn） */
export const aiChatReply = (scenario: Scenario, level: LevelId, messages: ChatMsg[], learner?: Learner, practiceId?: string) =>
  call<ChatReplyOnly>('aiChat', { mode: 'reply', scenario: pick(scenario), level, messages, learner, ...(practiceId ? { practiceId } : {}) });

/**
 * 第二段。messages 要以角色剛產出的那句結尾。
 * 不扣額度；只送最近 6 則和常錯／單字本，後端用不到其他記憶（省 input token）。
 */
export type ChatCoach = Pick<ChatReply, 'praise' | 'correction' | 'hints' | 'frame' | 'followUp'>;
export const aiCoach = (scenario: Scenario, level: LevelId, messages: ChatMsg[], learner?: Learner) =>
  call<ChatCoach>('aiChat', {
    mode: 'coach', scenario: pick(scenario), level, messages: messages.slice(-6),
    // lesson 也帶：提示要能從剛學的說法裡挑，不然課後練習的提示和課沒關係
    learner: learner ? { weak: learner.weak, words: learner.words, lesson: learner.lesson } : undefined,
  });

/** 打開會話頁時先叫醒後端（不扣額度、不呼叫 AI）。失敗不要緊：第一句照樣送得出去，只是多等冷啟動 */
export const warmChat = () => { httpsCallable(functions, 'aiChat')({ warm: true }).catch(() => {}); };

export const aiReport = (scenario: Scenario, level: LevelId, messages: ChatMsg[]) =>
  call<ChatReport>('aiReport', { scenario: pick(scenario), level, messages });

export type WordExample = { ja: string; kana: string; zh: string };

export type ExampleResult = {
  /**
   * 查得到這個詞或用法嗎。false 時其他欄位都是空的，而且**後端已經把額度退回去**，
   * 所以畫面要說清楚「查無此字」，不要當成一般的產生失敗叫人重試。
   * 舊的快取沒有這個欄位，所以判斷一律用 `found === false`，不要用 `!found`
   */
  found?: boolean;
  /** 正規化後的詞條，可能和送上去的字不同（打中文會回對應的日文說法） */
  ja: string;
  kana: string;
  zh: string;
  examples: WordExample[];
  /** 命中雲端快取時沒有這個值：那一次不花錢，所以也沒扣額度 */
  remaining?: number;
  cached: boolean;
};

/** ゆい小考的一題。choices[0] 是正解，畫面要打亂；src 指回送上去的那份素材 */
export type QuizQuestion = { src: number; q: string; line: string; lineZh: string; choices: string[]; explain: string };

/** 用學習紀錄出 5 題（見 functions 的 aiQuiz、lib/learner.ts 的 quizMaterial） */
export const aiQuiz = (level: LevelId, goal: string, material: { kind: string; text: string }[]) =>
  call<{ questions: QuizQuestion[]; remaining: number }>('aiQuiz', { level, goal, material });

/** 手打的單字／句子交給 AI 補讀音、意思和例句 */
export const aiExample = (word: string, level: LevelId) =>
  call<ExampleResult>('aiExample', { word, level });

/**
 * ゆい解說（後端 aiExplain，prompt 在 functions/src/explain.ts）。
 * choice：課程答錯時「為什麼不是這個？」；line：讀物長按一句「這句什麼意思？」
 */
export type ExplainChoiceIn = { kind: 'choice'; line: string; lineZh?: string; question: string; answer: string; pick: string; explain?: string };
export type ExplainLineIn = { kind: 'line'; ja: string; zh?: string; title?: string; prev?: string };
export type ExplainChoiceOut = { kind: 'choice'; why: string; rule: string; example: { ja: string; kana: string; zh: string } | null };
export type ExplainLineOut = { kind: 'line'; kana: string; meaning: string; points: { ja: string; zh: string }[] };
export type ExplainAskIn = { kind: 'ask'; q: string };
export type ExplainWordIn = { kind: 'word'; ja: string; kana?: string; zh?: string };
type Ex = { ja: string; kana: string; zh: string };
/** offTopic：問了和日文無關的，後端已退額度 */
export type ExplainAskOut = { kind: 'ask'; answer: string; examples: Ex[]; offTopic?: boolean };
export type ExplainWordOut = { kind: 'word'; usage: string; confuse: { ja: string; zh: string }[]; examples: Ex[] };
type ExplainMeta = { remaining?: number; cached: boolean };

export function aiExplain(x: ExplainChoiceIn, level: LevelId): Promise<ExplainChoiceOut & ExplainMeta>;
export function aiExplain(x: ExplainLineIn, level: LevelId): Promise<ExplainLineOut & ExplainMeta>;
export function aiExplain(x: ExplainAskIn, level: LevelId): Promise<ExplainAskOut & ExplainMeta>;
export function aiExplain(x: ExplainWordIn, level: LevelId): Promise<ExplainWordOut & ExplainMeta>;
export function aiExplain(x: ExplainChoiceIn | ExplainLineIn | ExplainAskIn | ExplainWordIn, level: LevelId) {
  return call<any>('aiExplain', { ...x, level });
}

// ---------- 拍照變圖鑑 ----------

/** ok 為 false：照片糊掉或不適合，次數已經還回去了，reason 直接給使用者看 */
export type PhotoMapReply = ({ ok: true } & PhotoMapBody | { ok: false; reason: string }) & { remaining: number };

/**
 * 開發模式先找本機試玩伺服器（scripts/photo-map-server.ts），沒開才打正式後端：
 * 這樣不用部署就能在模擬器或同一個 Wi-Fi 的手機上試真照片。正式版 __DEV__ 是 false，整段不會跑。
 */
async function localPhotoMap(data: object): Promise<PhotoMapReply | null> {
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  // 模擬器也能用 localhost；--lan 沒開時區網位址連不到，所以兩個都試
  for (const h of ['localhost', host]) {
    if (!h) continue;
    const url = `http://${h}:8787`;
    const up = await Promise.race([
      fetch(url).then(r => r.json()).then(j => !!j?.photoMap).catch(() => false),
      new Promise<boolean>(r => setTimeout(() => r(false), 1500)),
    ]);
    if (!up) continue;
    const res = await fetch(url, { method: 'POST', body: JSON.stringify(data) }).catch(() => null);
    const json = await res?.json().catch(() => null);
    if (!res?.ok) throw friendly(json ?? {});
    return json;
  }
  return null;
}

/** image 是 base64 */
export async function aiPhotoMap(image: string, level: LevelId): Promise<PhotoMapReply> {
  const data = { image, level };
  if (__DEV__) {
    const local = await localPhotoMap(data);
    if (local) return local;
  }
  // 斷線自動重送一次，只有這支要：照片大，手機熱點這類封包上限較小的網路會讓 HTTP/3 連線傳到一半被關掉
  // （2026-12-25 重現，0.2MB 也遇過），重送會開新的連線。
  // 代價：萬一是斷在等結果的時候，後端已經扣過一次，這裡會再扣一次——所以只重送一次
  try {
    return await call<PhotoMapReply>('aiPhotoMap', data);
  } catch (e: any) {
    if (!e?.offline) throw e;
    return call<PhotoMapReply>('aiPhotoMap', data);
  }
}

// ---------- AI 主題課程 ----------
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Step, GenKind } from '../content/types';
import type { Topic } from '../content/topics';

import bundledLessons from '../content/generated/lessons.json';

const bundled = bundledLessons as Record<string, Step[]>;
const levelFallback: Record<LevelId, LevelId[]> = { L2: ['L2', 'L3'], L3: ['L3', 'L2'] };

/** 隨 app 內建的課程（預先產生，立即開啟、離線可用） */
export function bundledLesson(topicId: string, kind: GenKind, level: LevelId): Step[] | null {
  for (const l of levelFallback[level]) {
    const steps = bundled[`${topicId}|${kind}|${l}`];
    if (steps?.length) return steps;
  }
  return null;
}

/** 取得主題課內容：內建課程 → 手機快取 → 雲端共用快取 → 最後才由 AI 產生 */
export async function aiLesson(topic: Topic, kind: GenKind, level: LevelId): Promise<Step[]> {
  const builtIn = bundledLesson(topic.id, kind, level);
  if (builtIn) return builtIn;
  const key = `lesson-v1-${topic.id}-${kind}-${level}`;
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch { /* 忽略 */ }
  const r = await call<{ steps: Step[] }>('aiLesson', { topicId: topic.id, title: topic.title, focus: topic.focus, kind, level });
  AsyncStorage.setItem(key, JSON.stringify(r.steps)).catch(() => {});
  return r.steps;
}

/** 背景預先載入（沒有內建的新主題用），失敗不影響 */
export function prefetchLesson(topic: Topic, kind: GenKind, level: LevelId) {
  if (bundledLesson(topic.id, kind, level)) return;
  aiLesson(topic, kind, level).catch(() => {});
}
