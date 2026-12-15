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
import { seasonFor, seasonHeadline, seasonEntryByName, yuiAsk } from '../content/season';

export type InboxMsg = {
  id: string;
  ja: string;
  zh: string;
  /**
   * 'welcome' 是第一次見面的開場白，'followup' 接上一場聊的事，
   * 'event' 是剛上完課／讀完讀物時她順口傳來的一句（見 yuiEventFor），
   * 'daily' 是那天沒別的訊息時她傳的問候（見 yuiDailyFor），
   * 'quiz' 是那天換成小考邀請的問候（見 yuiQuizInvite），點開進的是小考不是對話
   */
  kind: 'welcome' | 'followup' | 'event' | 'daily' | 'quiz';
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
    kind: v.kind === 'welcome' || v.kind === 'event' || v.kind === 'daily' || v.kind === 'quiz' ? v.kind : 'followup',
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

/**
 * 籤頁抽完「跟ゆい聊這句」的開場白（零成本，寫死）。
 * 籤每天自動跳出來（lib/dailyOmikuji），是每天最確定會被看到的一頁；
 * 從那裡接進會話，就不用自己想「要聊什麼」——今天的話題就是剛抽到的那句。
 * 結尾固定，點開時靠它認出要給哪組回覆提示。
 */
const OMIKUJI_TAIL = '最近、そう思ったことある？';
const OMIKUJI_HELP = {
  hints: [{ ja: 'はい、あります！', zh: '有，有過！' }, { ja: 'うーん、あまりないです。', zh: '嗯…不太有。' }],
  frame: { ja: '最近、＿＿をがんばっています。', zh: '最近在努力＿＿。', options: ['日本語', '仕事', '運動'] },
};
export function omikujiOpener(luck: string, phrase: { ja: string; zh: string }) {
  return {
    ja: `今日のおみくじ、${luck}だったね！「${phrase.ja}」かあ。${OMIKUJI_TAIL}`,
    zh: `今天的籤是${luck}！「${phrase.ja}」（${phrase.zh}）啊。最近有這種感覺嗎？`,
  };
}

/**
 * ゆい解說看完還是不懂時「跟ゆい聊這題／這句」的開場白（ui/AskYui）。寫死、零成本；
 * 之後的回覆照一般會話扣。把題目和他選的錯答寫進開場白，AI 接下去才知道在聊哪一題——
 * 開場白會跟著對話歷史送上去，不用另外傳。
 */
const EXPLAIN_TAIL = 'どこがわからなかった？';
const EXPLAIN_HELP = {
  hints: [{ ja: '違いがよくわかりません。', zh: '不太懂差在哪裡。' }, { ja: 'いつ使いますか？', zh: '什麼時候用？' }],
  frame: { ja: '＿＿がよくわかりません。', zh: '不太懂＿＿。', options: ['意味', '使い方', '文法'] },
};
export function explainOpener(x: { kind: 'choice'; answer: string; pick: string } | { kind: 'line'; ja: string }
  | { kind: 'word'; ja: string } | { kind: 'ask'; q: string }) {
  if (x.kind === 'choice') return { ja: `さっきの問題、「${x.answer}」じゃなくて「${x.pick}」を選んだよね。${EXPLAIN_TAIL}`,
    zh: `剛剛那題，你選的是「${x.pick}」不是「${x.answer}」對吧。哪裡不懂呢？` };
  if (x.kind === 'word') return { ja: `「${x.ja}」の使い方、${EXPLAIN_TAIL}`, zh: `「${x.ja}」的用法，哪裡不懂呢？` };
  // 自由提問多半是中文，開場白不把整句問題塞進日文裡，只在中文那行帶到
  if (x.kind === 'ask') {
    const q = x.q.length > 24 ? x.q.slice(0, 24) + '…' : x.q;
    return { ja: `さっきの質問、${EXPLAIN_TAIL}`, zh: `剛剛問的「${q}」，哪裡還不懂呢？` };
  }
  return { ja: `「${x.ja}」、${EXPLAIN_TAIL}`, zh: `「${x.ja}」這句，哪裡不懂呢？` };
}

/**
 * 那天沒有別的訊息時，ゆい傳的一句問候。依時段挑，週末白天換成週末的話題。
 *
 * ## 為什麼要有這個
 *
 * 其他三種訊息都要「先發生一件事」（新人、上完課、聊過天），大部分日子什麼都沒發生，
 * 浮標上就沒有未讀——而「有人傳訊息給你、還沒回」正是讓人點開的那個感覺。
 * 每天傳一句，未讀才是常態，而且每一則都是真的：點進去就是她那句開場，不是假的紅點。
 *
 * 約束和 byCategory 一樣：寫死、初級答得出來、朋友口吻、每句附提示。
 * 不排進推播（見 reminders.ts 的 setYuiReminder）：早上的「おはよう」晚上跳出來很怪，
 * 而且會把那天點名下一堂課的提醒擠掉。
 */
const DAILY: Record<'morning' | 'noon' | 'evening' | 'night' | 'weekend', EventLine[]> = {
  morning: [
    line('おはよう！朝ごはん、もう食べた？', '早安！早餐吃了嗎？',
      [['はい、パンを食べました。', '有，吃了麵包。'], ['まだです。', '還沒。']],
      ['朝ごはんは＿＿を食べました。', '早餐吃了＿＿。', ['パン', 'おにぎり', '卵']]),
    line('おはよう！今日は何する予定？', '早安！今天打算做什麼？',
      [['学校に行きます。', '要去學校。'], ['今日は仕事です。', '今天要上班。']],
      ['今日は＿＿に行きます。', '今天要去＿＿。', ['学校', '会社', 'カフェ']]),
    line('おはよう。よく眠れた？', '早安，睡得好嗎？',
      [['はい、よく眠れました。', '嗯，睡得很好。'], ['ちょっと眠いです。', '有點睏。']],
      ['＿＿時に起きました。', '我＿＿點起床的。', ['6', '7', '8']]),
  ],
  noon: [
    line('お昼、何食べた？', '午餐吃了什麼？',
      [['弁当を食べました。', '吃了便當。'], ['まだ食べていません。', '還沒吃。']],
      ['お昼は＿＿を食べました。', '午餐吃了＿＿。', ['ラーメン', '弁当', 'サンドイッチ']]),
    line('今、何してるの？', '你現在在做什麼？',
      [['仕事をしています。', '在工作。'], ['勉強しています。', '在讀書。']],
      ['今、＿＿をしています。', '我現在在＿＿。', ['仕事', '勉強', '休憩']]),
    line('今日の天気、どう？', '今天天氣怎麼樣？',
      [['晴れです。', '晴天。'], ['雨が降っています。', '在下雨。']],
      ['今日は＿＿です。', '今天是＿＿。', ['晴れ', '雨', 'くもり']]),
  ],
  evening: [
    line('今日もおつかれさま！どんな一日だった？', '今天也辛苦了！今天過得怎麼樣？',
      [['楽しい一日でした。', '很開心的一天。'], ['ちょっと疲れました。', '有點累。']],
      ['今日は＿＿一日でした。', '今天是＿＿的一天。', ['楽しい', '忙しい', '普通の']]),
    line('晩ごはん、何食べた？', '晚餐吃了什麼？',
      [['カレーを食べました。', '吃了咖哩。'], ['これから食べます。', '等一下要吃。']],
      ['晩ごはんは＿＿を食べました。', '晚餐吃了＿＿。', ['カレー', '寿司', '鍋']]),
    line('今日、何か面白いことあった？', '今天有什麼有趣的事嗎？',
      [['はい、ありました！', '有！'], ['特にないです。', '沒什麼特別的。']],
      ['今日は＿＿に行きました。', '今天去了＿＿。', ['公園', 'スーパー', '友だちの家']]),
  ],
  night: [
    line('まだ起きてるの？', '你還沒睡啊？',
      [['はい、まだ起きています。', '對，還醒著。'], ['もうすぐ寝ます。', '快要睡了。']],
      ['＿＿時に寝ます。', '我＿＿點睡。', ['12', '1', '2']]),
    line('眠れないの？何してた？', '睡不著嗎？在做什麼？',
      [['動画を見ていました。', '在看影片。'], ['日本語を勉強していました。', '在讀日文。']],
      ['＿＿を見ていました。', '在看＿＿。', ['動画', 'ドラマ', 'アニメ']]),
  ],
  weekend: [
    line('週末だね！今日は何するの？', '週末耶！今天要做什麼？',
      [['友だちと出かけます。', '跟朋友出去。'], ['家でゆっくりします。', '在家放鬆。']],
      ['今日は＿＿に行きます。', '今天要去＿＿。', ['映画館', '公園', 'デパート']]),
    line('休みの日はいつも何してるの？', '放假通常都做什麼？',
      [['よく寝ています。', '常常在睡覺。'], ['買い物に行きます。', '會去買東西。']],
      ['休みの日は＿＿をします。', '放假會＿＿。', ['料理', '掃除', 'ゲーム']]),
  ],
};

/**
 * 小考邀請。直接點名他紀錄裡的一個詞：「你存的かため還記得嗎」一句話就講完了
 * 「這是用你的紀錄出的題」，不用另外寫說明——說明文字會被滑過去，自己的單字不會。
 */
export function yuiQuizInvite(material: { kind: string; name: string }[]): { ja: string; zh: string } {
  const w = material.find(m => m.kind === 'word');
  if (w) return { ja: `「${w.name}」、覚えてる？ちょっとクイズしよう！`, zh: `你存的「${w.name}」還記得嗎？我用你的紀錄出了幾題，考你一下！` };
  const mw = material.find(m => m.kind === 'map');
  if (mw) return { ja: `「${mw.name}」、日本語で言える？ちょっとクイズしよう！`, zh: `圖鑑上那個「${mw.name}」，現在說得出來了嗎？我用你的紀錄出了幾題！` };
  const miss = material.find(m => m.kind === 'miss' || m.kind === 'jlpt');
  if (miss) return { ja: 'この前まちがえた問題、もう一回やってみない？', zh: '上次答錯的那幾題，要不要再試一次？我換個方式考你。' };
  return { ja: 'この前の会話のこと、ちょっとクイズにしたよ！', zh: '我把上次聊天時卡住的地方出成小考了，試試看！' };
}

/**
 * 週日的回顧：把這一週他實際做了什麼講給他聽。
 *
 * ## 為什麼要有這個
 *
 * 每天的問候誰都寫得出來；「你這週上了 3 堂、存了 5 個字，像是かため」只有看得到他紀錄的人講得出來。
 * 一週一次剛好：天天報數字是成績單，一週一次是有人注意到你。
 *
 * - 數字只講做了的，不講沒做的（「這週只上了 1 堂」聽起來是在數落）。兩樣都是 0 就不傳，退回一般問候。
 * - 點名一個他這週存的字：數字證明有人在數，詞證明有人在看。
 * - 結尾固定（WEEKLY_TAIL），點開時靠它認出要給哪組回覆提示——開頭每週都不一樣。
 * - 種類走 'daily'：一樣不進推播、不滑橫幅，點開一樣進對話，不必為它多一條分流。
 */
const WEEKLY_TAIL = '来週は何をがんばりたい？';
const WEEKLY_HELP = {
  hints: [{ ja: '単語をがんばりたいです。', zh: '想加強單字。' }, { ja: '会話をがんばりたいです。', zh: '想加強會話。' }],
  frame: { ja: '来週は＿＿をがんばりたいです。', zh: '下週想加強＿＿。', options: ['単語', '会話', '漢字'] },
};

export function yuiWeeklyFor(week: { lessons: number; words: string[] }): { ja: string; zh: string } | null {
  const { lessons } = week;
  const n = week.words.length;
  if (!lessons && !n) return null;
  // 收藏的也可能是一整句，點名要挑短的詞：「「すみません、これください」も覚えてる？」唸起來很怪
  const pick = week.words.find(w => w.length <= 8);
  // 一定要有動詞收尾：「レッスンを3回、単語を2個。」是報表不是朋友在說話
  const jaParts = lessons && n ? `レッスンを${lessons}回やって、新しい単語も${n}個保存したね！`
    : lessons ? `レッスンを${lessons}回やったね！` : `新しい単語を${n}個保存したね！`;
  const zhParts = [lessons ? `上了 ${lessons} 堂課` : '', n ? `存了 ${n} 個新單字` : ''].filter(Boolean).join('、');
  return {
    ja: `今週もおつかれさま！${jaParts}${pick ? `「${pick}」、覚えてる？` : ''}${WEEKLY_TAIL}`,
    zh: `這週辛苦了！你${zhParts}。${pick ? `「${pick}」還記得嗎？` : ''}下週想加強什麼？`,
  };
}

/**
 * 節日、節氣交節那天的問候。回 null 表示今天不是（照舊用 yuiDailyFor）。
 * 原因：今日の日本只有首頁最底下一張卡，很多人捲不到；ゆい的浮標每個分頁都看得到、
 * 每天都掛著未讀，把節令放進她的問候，等於搭上全 App 最常被看到的地方，而且零成本。
 * 問句一律「〜ことある？」（見 season.ts 的 yuiAsk），所以提示共用一組，填空用那則的兩個詞和名稱。
 */
const SEASON_HEAD = '今日は「';
export function yuiSeasonFor(day?: string): { ja: string; zh: string } | null {
  const s = seasonFor(day);
  if (!s.today.length) return null;
  const e = seasonHeadline(s).entry;
  const ask = yuiAsk[e.id];
  if (!ask) return null;
  // 片假名的名稱（クリスマス）中文那句改用中文名，其他直接用漢字名：台灣人看得懂「冬至」「元日」
  const zhName = /[ァ-ヶー]/.test(e.name) ? e.zh.split(/[（・]/)[0] : e.name;
  return { ja: `${SEASON_HEAD}${e.name}」だね！${ask[0]}`, zh: `今天是「${zhName}」！${ask[1]}` };
}

/** 認得出是哪一則節令問候，給回覆提示。認不出來回 undefined */
function seasonHints(ja: string): Pick<EventLine, 'hints' | 'frame'> | undefined {
  if (!ja.startsWith(SEASON_HEAD)) return undefined;
  const e = seasonEntryByName(ja.slice(SEASON_HEAD.length, ja.indexOf('」')));
  if (!e) return undefined;
  return {
    hints: [{ ja: 'はい、あります！', zh: '有，有過！' }, { ja: 'いいえ、初めて聞きました。', zh: '沒有，第一次聽到。' }],
    frame: { ja: '「＿＿」は初めて聞きました。', zh: '第一次聽到「＿＿」。', options: [...e.words.map(w => w.ja), e.name].slice(0, 3) },
  };
}

/** 用「第幾天」輪，不隨機：連兩天抽到同一句，她就像一台機器 */
export function yuiDailyFor(now = new Date()): { ja: string; zh: string } {
  const h = now.getHours();
  const weekend = now.getDay() === 0 || now.getDay() === 6;
  const slot = h < 5 || h >= 23 ? 'night' : weekend && h < 17 ? 'weekend' : h < 11 ? 'morning' : h < 17 ? 'noon' : 'evening';
  const list = DAILY[slot];
  const l = list[Math.floor(now.getTime() / 86400000) % list.length];
  return { ja: l.ja, zh: l.zh };
}

/** 點她的訊息進對話時，第一句要給的提示。認不出來（followUp 是 AI 寫的）就回 undefined */
export function eventHints(ja: string): Pick<EventLine, 'hints' | 'frame'> | undefined {
  if (ja.endsWith(READING_TAIL)) return READING_HELP;
  if (ja.endsWith(WEEKLY_TAIL)) return WEEKLY_HELP;
  if (ja.endsWith(OMIKUJI_TAIL)) return OMIKUJI_HELP;
  if (ja.endsWith(EXPLAIN_TAIL)) return EXPLAIN_HELP;
  const season = seasonHints(ja);
  if (season) return season;
  return [...Object.values(byCategory), KANA_LINE, STUDY_LINE, ...Object.values(DAILY).flat()].find(l => l.ja === ja);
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
