/**
 * ゆい主動傳來的訊息。
 *
 * ## 為什麼要做這個
 *
 * 通用的 AI 不會主動找你——每次都要你先開口，而且開口前得先想好要聊什麼。
 * 這裡反過來：上一場聊到的事（「週末要去看展」），隔天由ゆい用一則像 LINE 的訊息問你結果。
 * 使用者要做的只剩「回她」，不用想話題，這是 AI 會話門檻最高的那一步。
 *
 * ## 內容從哪來
 *
 * 後端每則 aiChat 回覆都順手帶一個 `followUp`（多約 50 個 output token，
 * 不到一則回覆成本的 5%），手機只留最後一則。不在離開時另外叫一次 AI，
 * 是因為離開的那一刻常常是滑掉 App，來不及等一次 API。
 *
 * 從沒聊過的人沒有 followUp 可用，改送「交朋友」情境本來就寫好的開場白（零成本），
 * 新手設定一完成就送，不等第一堂課——沒上完課就離開的人最多，等下去他們永遠看不到。
 *
 * ## 為什麼一次只留一則
 *
 * 舊的那則講的事已經被新的那場蓋過去了；而且堆成「3 則未讀」會變成待辦清單，
 * 待辦清單是讓人逃避的東西。
 */

export type InboxMsg = {
  id: string;
  ja: string;
  zh: string;
  /**
   * 'welcome' 是第一次見面的開場白，'followup' 接上一場聊的事，
   * 'event' 是剛上完課／讀完讀物時她順口傳來的一句（見 yuiEventFor）
   */
  kind: 'welcome' | 'followup' | 'event';
  /** 從哪個情境聊出來的。只給分析用，打開的一律是「交朋友」那場（ゆい本人） */
  from?: string;
  /** 什麼時候「送達」：在那之前首頁不顯示、通知也不會排在那之前 */
  deliverAt: number;
};

/** 打開訊息進的情境：ゆい是「交朋友」那個主題的角色 */
export const YUI_SCENARIO = 't-friends';

/**
 * 隔多久才送達。
 *
 * 聊完一離開就看到「你剛剛說的那個怎麼樣了？」很假——人才剛走。
 * 送在下一次每日提醒的時間，而且至少隔 12 小時：晚上 9 點聊完的人隔天晚上 8 點收到，
 * 正好和提醒是同一則，不會一天被叫兩次。
 */
const MIN_GAP_MS = 12 * 3600 * 1000;

export function nextDelivery(now: number, hour: number): number {
  const d = new Date(now);
  d.setHours(hour, 0, 0, 0);
  while (d.getTime() < now + MIN_GAP_MS) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/**
 * 送達後幾天就不再顯示。
 * 「週末的展覽怎麼樣？」過了一週還掛在首頁，就從關心變成在催——而且看起來像系統壞掉。
 */
export const INBOX_TTL_MS = 4 * 86400 * 1000;

export function inboxVisible(m: InboxMsg | null | undefined, now = Date.now()): m is InboxMsg {
  return !!m && now >= m.deliverAt && now < m.deliverAt + INBOX_TTL_MS;
}

/** 聊天訊息的時間寫法：今天只寫幾點，昨天寫「昨天」，再往前寫日期 */
export function inboxTime(ms: number, now = Date.now()): string {
  const d = new Date(ms);
  const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const day = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  const n = new Date(now);
  if (day(d) === day(n)) return hm;
  n.setDate(n.getDate() - 1);
  if (day(d) === day(n)) return `昨天 ${hm}`;
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/** 雲端讀回來的東西不一定長這樣（舊版、手動改過），壞掉的當作沒有 */
export function parseInbox(v: any): InboxMsg | null {
  if (!v || typeof v.ja !== 'string' || !v.ja || typeof v.deliverAt !== 'number') return null;
  return {
    id: String(v.id ?? v.deliverAt),
    ja: v.ja,
    zh: typeof v.zh === 'string' ? v.zh : '',
    kind: v.kind === 'welcome' || v.kind === 'event' ? v.kind : 'followup',
    ...(typeof v.from === 'string' ? { from: v.from } : {}),
    deliverAt: v.deliverAt,
  };
}

/**
 * 上完課、讀完讀物時，ゆい順口傳來的一句。
 *
 * ## 為什麼要有這個
 *
 * followUp 只有聊過天的人才拿得到，而 AI 會話一週只有個位數的人用——
 * 等於大部分人永遠收不到她的訊息，「有人傳訊息給你」這件事在 App 裡幾乎不存在。
 * 課程和讀物是大家每天真的在做的事，接在那後面，她才會常常出現；
 * 也順便把 AI 會話接到其他功能上：剛學完便利商店，她就問你今天吃了什麼。
 *
 * ## 寫法的約束
 *
 * - 寫死，不叫 AI：零成本、零等待，而且每一句都審過，不會出現怪句子。
 * - 一定是**初級也答得出來的問句**：點開就是回她，答不出來的問題等於把人擋在門口。
 * - 朋友的口吻（常體），不提「練習」「課程」「App」：她是朋友，不是系統通知。
 */
/**
 * 每句都附回覆用的提示：點開就是回她，而初學者卡最久的就是這第一句。
 * 寫死在這裡（跟 content/openingHints 同一個理由）：她的訊息沒叫 AI，提示也就沒人產。
 */
type H = { ja: string; zh: string };
type EventLine = { ja: string; zh: string; hints: H[]; frame: { ja: string; zh: string; options: string[] } };

const line = (ja: string, zh: string, hints: [string, string][], frame: [string, string, string[]]): EventLine =>
  ({ ja, zh, hints: hints.map(([j, z]) => ({ ja: j, zh: z })), frame: { ja: frame[0], zh: frame[1], options: frame[2] } });

/** 主題課程依分類挑一句。key 是 topics.ts 的 CategoryId */
const byCategory: Record<string, EventLine> = {
  food: line('ねえ、今日は何を食べた？', '欸，你今天吃了什麼？',
    [['ラーメンを食べました。', '我吃了拉麵。'], ['まだ食べていません。', '還沒吃。']],
    ['今日は＿＿を食べました。', '我今天吃了＿＿。', ['ラーメン', 'カレー', 'おにぎり']]),
  transport: line('日本の電車、乗ったことある？', '你搭過日本的電車嗎？',
    [['はい、あります！', '有！'], ['いいえ、まだないです。', '沒有，還沒搭過。']],
    ['＿＿で乗りました。', '我在＿＿搭過。', ['東京', '大阪', '京都']]),
  home: line('今、どんなところに住んでるの？', '你現在住在什麼樣的地方？',
    [['台北に住んでいます。', '我住在台北。'], ['家族と住んでいます。', '我跟家人一起住。']],
    ['＿＿に住んでいます。', '我住在＿＿。', ['台北', '台中', '高雄']]),
  shopping: line('最近、何か買い物した？', '最近有買什麼東西嗎？',
    [['はい、服を買いました。', '有，我買了衣服。'], ['いいえ、何も買っていません。', '沒有，什麼都沒買。']],
    ['＿＿を買いました。', '我買了＿＿。', ['服', '本', 'くつ']]),
  errands: line('手続きって大変だよね。台湾でもそう？', '辦手續很麻煩對吧。台灣也是嗎？',
    [['はい、台湾も大変です。', '對，台灣也很麻煩。'], ['いいえ、台湾は簡単です。', '不會，台灣很簡單。']],
    ['台湾は＿＿です。', '台灣很＿＿。', ['大変', '簡単', '便利']]),
  health: line('最近、元気？ちゃんと寝てる？', '最近好嗎？有好好睡覺嗎？',
    [['はい、元気です！', '嗯，我很好！'], ['ちょっと疲れています。', '有點累。']],
    ['毎日＿＿寝ています。', '我每天睡＿＿。', ['6時間', '7時間', '8時間']]),
  work: line('最近、仕事か学校、忙しい？', '最近工作或學校忙嗎？',
    [['はい、とても忙しいです。', '對，非常忙。'], ['いいえ、あまり忙しくないです。', '不會，沒那麼忙。']],
    ['最近は＿＿が忙しいです。', '最近＿＿很忙。', ['仕事', '学校', '宿題']]),
  keigo: line('敬語、むずかしくない？', '敬語很難吧？',
    [['はい、とてもむずかしいです。', '對，非常難。'], ['少しわかります。', '懂一點點。']],
    ['＿＿がむずかしいです。', '＿＿很難。', ['敬語', '漢字', '発音']]),
  social: line('週末は何をするの？', '你週末都做什麼？',
    [['友だちと遊びます。', '跟朋友出去玩。'], ['家でゆっくりします。', '在家放鬆。']],
    ['週末は＿＿をします。', '週末我會＿＿。', ['買い物', '料理', '勉強']]),
  fun: line('最近、何か楽しいことあった？', '最近有什麼好玩的事嗎？',
    [['はい、旅行に行きました！', '有，我去旅行了！'], ['特にないです。', '沒什麼特別的。']],
    ['最近、＿＿に行きました。', '最近去了＿＿。', ['映画館', 'カフェ', '公園']]),
  seasons: line('台湾は今、暑い？寒い？', '台灣現在熱還是冷？',
    [['今はちょっと寒いです。', '現在有點冷。'], ['今はとても暑いです。', '現在很熱。']],
    ['台湾は今、＿＿です。', '台灣現在很＿＿。', ['暑い', '寒い', '涼しい']]),
  feelings: line('今日の気分はどう？', '今天心情怎麼樣？',
    [['とても元気です！', '精神很好！'], ['ちょっと眠いです。', '有點想睡。']],
    ['今日は＿＿です。', '今天很＿＿。', ['楽しい', '眠い', '元気']]),
  native: line('好きな日本語の言葉、ある？', '你有喜歡的日文單字嗎？',
    [['「ありがとう」が好きです。', '我喜歡「謝謝」。'], ['「かわいい」が好きです。', '我喜歡「可愛」。']],
    ['「＿＿」が好きです。', '我喜歡「＿＿」。', ['おいしい', 'やばい', 'なるほど']]),
  bousai: line('台湾も地震、多いよね？', '台灣地震也很多對吧？',
    [['はい、多いです。', '對，很多。'], ['地震はこわいです。', '地震很可怕。']],
    ['台湾は地震が＿＿です。', '台灣地震很＿＿。', ['多い', '少ない']]),
};

const KANA_LINE = line('ひらがな、もう読めるようになった？', '平假名已經會讀了嗎？',
  [['はい、少し読めます！', '會，看得懂一點了！'], ['まだむずかしいです。', '還是很難。']],
  ['＿＿が読めます。', '我看得懂＿＿。', ['ひらがな', 'カタカナ']]);
const STUDY_LINE = line('日本語の勉強、おつかれさま！今日はどうだった？', '日文辛苦了！今天學得怎麼樣？',
  [['楽しかったです！', '很開心！'], ['ちょっとむずかしかったです。', '有點難。']],
  ['今日は＿＿を勉強しました。', '我今天學了＿＿。', ['文法', '単語', 'ひらがな']]);

/** 讀物那句的結尾。標題每篇不同，認提示時靠這段結尾認 */
const READING_TAIL = '、読んだんだね！どうだった？';
const READING_HELP = {
  hints: [{ ja: 'おもしろかったです！', zh: '很有趣！' }, { ja: 'ちょっとむずかしかったです。', zh: '有點難。' }],
  frame: { ja: '＿＿がおもしろかったです。', zh: '＿＿很有趣。', options: ['話', '最後', '言葉'] },
};

/** 點她的訊息進對話時，第一句要給的提示。認不出來（followUp 是 AI 寫的）就回 undefined */
export function eventHints(ja: string): Pick<EventLine, 'hints' | 'frame'> | undefined {
  if (ja.endsWith(READING_TAIL)) return READING_HELP;
  return [...Object.values(byCategory), KANA_LINE, STUDY_LINE].find(l => l.ja === ja);
}

/**
 * 上完一堂課（或讀完一篇）時該傳哪一句。回 null 表示這次不傳。
 * AI 會話那堂不傳：剛聊完，接著的是 followUp（她會接著那場聊的事問），兩則會打架。
 */
export function yuiEventFor(
  done: { kind: 'lesson'; lessonKind: string; category?: string } | { kind: 'reading'; title: string; titleZh: string },
): { ja: string; zh: string } | null {
  if (done.kind === 'reading') {
    return { ja: `「${done.title}」${READING_TAIL}`, zh: `你讀了〈${done.titleZh}〉！覺得怎麼樣？` };
  }
  if (done.lessonKind === 'ai') return null;
  if (done.lessonKind === 'kana') return KANA_LINE;
  return (done.category && byCategory[done.category]) || STUDY_LINE;
}

/**
 * 做完到她傳來隔多久。
 * 0 秒像機器人自動回覆；太久的話人已經關掉 App，橫幅看不到，只剩晚上那則提醒。
 * 40 秒大約是看完完成頁、回到首頁的時間——「剛好有人傳訊息來」的感覺。
 */
export const EVENT_DELAY_MS = 40_000;
