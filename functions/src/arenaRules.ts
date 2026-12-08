/**
 * 排名賽的下剋上、勝點、賽季、徽章規則。
 *
 * **手機和後端共用這一份**：functions 的 prebuild 會把它複製成 functions/src/arenaRules.ts
 * （和 vocabBank 一樣）。手機用它預告「贏了拿幾點」，後端用它真的算——兩邊各寫一份的話，
 * 畫面上承諾的點數遲早會和實際拿到的對不上。所以這支檔**不能 import 任何東西**。
 *
 * ## 兩套分數，各管一件事
 *
 * - **積分（Elo）**：長期實力，排名賽分頁照它排對手。跨賽季延續，不歸零。
 * - **勝點**：這一季打得多好，決定賽季名次和徽章。每兩週歸零。
 *
 * 只用 Elo 排賽季名次的話，季初就領先的高手什麼都不用做也能拿第一；
 * 勝點每季從 0 開始，誰這兩週最認真打誰有機會。
 *
 * ## 上下看語言等級（CEFR），不另外做段位
 *
 * 「下剋上」的上下用程度測驗的 A1〜C2：排行榜上每個人名字旁邊已經掛著這個，
 * 再加一套段位名稱只會讓畫面上同時有三種等級（XP 段位、CEFR、段位），反而看不懂。
 *
 * 代價：CEFR 是手機自己寫上排行榜的，故意測低就能多拿下剋上加成。
 * 擋法是開戰那一刻就把雙方等級記進這一場（後端），之後改程度不影響已經開打的場次；
 * 加上重測要隔 7 天，要靠這招刷得先忍一週的低等級。
 */

/** 等級由低到高 */
export const CEFR_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

/** 加成最多算幾級：C2 對 A1 差 5 級，照算的話一場值 13 點，一場就決定整季 */
export const MAX_GAP = 3;

/**
 * 對方比自己高幾級（負的是低幾級），最多算到 ±MAX_GAP。
 * **任一方還沒測就回 0**（照同級算）：把未測當最低級的話，不去測反而最划算。
 */
export function levelGap(mine: string | undefined | null, theirs: string | undefined | null): number {
  const a = CEFR_ORDER.indexOf((mine ?? '') as any);
  const b = CEFR_ORDER.indexOf((theirs ?? '') as any);
  if (a < 0 || b < 0) return 0;
  return Math.max(-MAX_GAP, Math.min(MAX_GAP, b - a));
}

/**
 * 實際拿來算勝點的等級差：等級低、**積分也不比對方高**，才算下剋上。
 *
 * CEFR 是程度測驗測的，故意答錯就能把自己測成 A1，之後每贏一場高級的人都是 9 點。
 * 重測要隔 7 天只擋得住「來回換」，擋不住「一直留在低級」。積分是打出來的、改不動：
 * 故意考低的人一開始會贏，但贏一場積分就超過對方，之後就只是一般的勝負。
 * 真的程度低的人通常積分也低，下剋上照拿。
 *
 * 兩邊一起歸零（不是只拿掉下剋上那一方的加分）：條件不成立代表「低級那方其實比較強」，
 * 這時再讓高級那方「贏低級的少拿點數」就變成兩頭罰。
 * 積分用結算當下的（打這場之前的值），不是開戰時的：三天內他可能又贏了好幾場。
 */
export function effectiveGap(
  mine: string | undefined | null, theirs: string | undefined | null,
  myRating: number, theirRating: number,
): number {
  const g = levelGap(mine, theirs);
  if (g > 0 && myRating > theirRating) return 0;
  if (g < 0 && theirRating > myRating) return 0;
  return g;
}

/** 連勝幾場開始每場多給 1 點 */
export const STREAK_BONUS_FROM = 3;

export type Outcome = 'win' | 'loss' | 'draw';

/**
 * 一場拿幾個勝點。gap = 對方等級 − 自己等級（levelGap，開戰時鎖定的）。
 *
 * - 贏：同級 3 點。**下剋上**（贏比自己高級的）每高一級 +2：贏高兩級是 7 點，值兩場多。
 *   贏低級的每低一級 −1，最少 1 點：專挑新人刷不划算，但也不是白打。
 * - 平手：1 點；對上高級的平手每高一級 +1。
 * - 輸：0 點，但**輸給高級的有 1 點**（敢挑戰）——不給的話沒人願意往上打，下剋上永遠不會發生。
 * - 連勝：這場贏了、而且連勝來到 3 場以上，再 +1。
 */
export function seasonPoints(outcome: Outcome, gap: number, streakAfter: number): number {
  let p = 0;
  if (outcome === 'win') p = gap > 0 ? 3 + 2 * gap : Math.max(1, 3 + gap);
  else if (outcome === 'draw') p = 1 + Math.max(0, gap);
  else p = gap > 0 ? 1 : 0;
  if (outcome === 'win' && streakAfter >= STREAK_BONUS_FROM) p += 1;
  return p;
}

/** 贏了高幾級（下剋上的級數）；不是下剋上回 0 */
export const gekokujoOf = (outcome: Outcome, gap: number) => (outcome === 'win' && gap > 0 ? gap : 0);

// ---------- 賽季 ----------

/** 一季兩週 */
export const SEASON_MS = 14 * 86_400_000;
/** 第 1 季開始：2026-12-07（一）00:00 台北時間。之後每兩週的週一 00:00 換季 */
export const SEASON_EPOCH = Date.UTC(2026, 11, 6, 16, 0, 0);

/** 第幾季（從 1 起算）。第 1 季開始之前也算第 1 季 */
export const seasonOf = (t: number) => Math.max(1, Math.floor((t - SEASON_EPOCH) / SEASON_MS) + 1);
export const seasonStart = (s: number) => SEASON_EPOCH + (s - 1) * SEASON_MS;
export const seasonEnd = (s: number) => seasonStart(s) + SEASON_MS;

/** 進賽季排名至少要打幾場：贏一場就收工的人不該拿到徽章 */
export const SEASON_MIN_GAMES = 3;
/**
 * 徽章只有金銀銅三種，發給這季勝點最高的三個**分數**。
 *
 * 同分並列、名次不跳號：兩個人同樣最高分就兩個都拿金，下一個分數拿銀。
 * 用「1、1、3」那種跳號的排法的話，同分第一時銀牌就沒人拿了。
 * 也因為這樣，一季可能發出不只三枚。
 */
export const MEDALS = 3;

export type BadgeKind = 'gold' | 'silver' | 'bronze';
export type Badge = { season: number; place: number };

export const badgeKind = (place: number): BadgeKind =>
  place === 1 ? 'gold' : place === 2 ? 'silver' : 'bronze';

export const BADGE_LABEL: Record<BadgeKind, string> = {
  gold: '金牌', silver: '銀牌', bronze: '銅牌',
};

/**
 * 並列名次：同勝點同名次，下一個分數接著 +1（1、1、2、3…）。
 * 回傳的順序和傳進來的一樣，名次只看 sp。
 */
export function densePlaces(sps: number[]): number[] {
  const distinct = [...new Set(sps)].sort((a, b) => b - a);
  return sps.map(x => distinct.indexOf(x) + 1);
}

/**
 * 徽章的效期：第 N 季結算出來的徽章，只在第 N+1 季掛著，下一季開始就收掉。
 * 一直掛著的話，第一季拿過金牌的人永遠頂著它，後來的人看不到「這季誰最強」。
 * 紀錄（arenaLog.badges）不刪，只是畫面不顯示。
 */
export const badgeActive = (b: Badge, now: number) => b.season === seasonOf(now) - 1;
