import { Lesson, Unit } from './types';

/**
 * 漢字詞陷阱（進階）。
 *
 * ## 為什麼獨立出來
 *
 * 台灣人學日文最大的優勢是看得懂漢字，最大的陷阱也是：
 * 「勉強」「迷惑」「大丈夫」字都認得，意思卻和中文不一樣，
 * 而且因為「看得懂」，連查都不會去查。
 * 這是只有給中文母語者的 App 才需要、也才做得出來的一個集合。
 *
 * 日檢專區的必考單字也收這類詞，但那裡是考前認得；
 * 這裡是在情境裡用對，所以每個詞都配一句真的會聽到的話。
 *
 * ## 為什麼歸進階
 *
 * 「手紙」「娘」這幾個初級就會碰到，但「迷惑」「検討します」「微妙」這類
 * 會在職場和朋友間被誤會的，要到能聽懂整句話時才有感覺。
 * 初級的人已經在五十音的「看懂日本」學過招牌上的漢字陷阱。
 *
 * ## 寫法的約束
 *
 * note 一律寫中文那個意思在日文要怎麼說——只說「不是 A」的話，
 * 學的人知道錯了卻不知道該說什麼。
 *
 * 手寫課的選項畫面不會打亂，所以正解的位置要自己錯開。
 */

const daily: Lesson = {
  id: 'kt-daily', title: '生活裡的陷阱', subtitle: '手紙、新聞、床、留守、大家', kind: 'vocab', minutes: 5,
  steps: [
    { type: 'learn', ja: '手紙', reading: 'てがみ', zh: '信',
      note: '不是衛生紙。衛生紙是「トイレットペーパー」或「ティッシュ」（面紙）。' },
    { type: 'learn', ja: '新聞', reading: 'しんぶん', zh: '報紙',
      note: '中文的「新聞」在日文是「ニュース」。' },
    { type: 'learn', ja: '床', reading: 'ゆか', zh: '地板',
      note: '中文的「床」在日文是「ベッド」。日式的被褥是「布団（ふとん）」。' },
    { type: 'learn', ja: '留守', reading: 'るす', zh: '不在家',
      note: '「留守番」才是看家。「留守番電話」＝答錄機。' },
    { type: 'learn', ja: '大家さん', reading: 'おおやさん', zh: '房東',
      note: '中文的「大家」在日文是「みんな」。租屋時一定會遇到這個詞。' },
    { type: 'learn', ja: '汽車', reading: 'きしゃ', zh: '火車（多指蒸汽火車）',
      note: '中文的「汽車」在日文是「車（くるま）」或「自動車」。' },
    { type: 'choice', label: '情境', line: '友達から手紙が来た。',
      speak: 'ともだちからてがみがきた。',
      question: '朋友寄來了什麼？',
      options: [
        { text: '一包衛生紙', hint: '衛生紙是「トイレットペーパー」。' },
        { text: '一封信' },
        { text: '一張紙鈔', hint: '紙鈔是「お札（おさつ）」。' },
      ],
      answer: 1, explain: '「手紙」＝信。' },
    { type: 'choice', label: '情境', line: 'すみません、父は今、留守です。',
      speak: 'すみません、ちちはいま、るすです。',
      question: '對方的意思是？',
      options: [
        { text: '爸爸現在不在家' },
        { text: '爸爸現在在看家', hint: '看家是「留守番」，「留守」是不在。' },
        { text: '爸爸要留下來住', hint: '「留守」和留宿沒有關係。' },
      ],
      answer: 0, explain: '「留守」＝不在家。' },
    { type: 'choice', label: '情境', line: '日式房間裡沒有椅子，朋友說「床に座って」。',
      question: '要你坐在哪裡？',
      options: [
        { text: '床上', hint: '床在日文是「ベッド」。' },
        { text: '大家旁邊', hint: '句子裡沒有這個意思。' },
        { text: '地板上' },
      ],
      answer: 2, explain: '「床（ゆか）」＝地板。' },
  ],
};

const people: Lesson = {
  id: 'kt-people', title: '人與關係', subtitle: '娘、丈夫、愛人、老婆、小人', kind: 'vocab', minutes: 5,
  steps: [
    { type: 'learn', ja: '娘', reading: 'むすめ', zh: '女兒',
      note: '不是媽媽。媽媽是「母（はは）」「お母さん」。' },
    { type: 'learn', ja: '丈夫', reading: 'じょうぶ', zh: '堅固、耐用；身體健壯',
      note: '「丈夫なかばん」＝耐用的包。中文的「丈夫」在日文是「夫（おっと）」，講別人的是「ご主人」「旦那さん」。' },
    { type: 'learn', ja: '愛人', reading: 'あいじん', zh: '（婚外的）情人',
      note: '千萬別用來介紹配偶。介紹自己的太太說「妻（つま）」，先生說「夫（おっと）」。' },
    { type: 'learn', ja: '老婆', reading: 'ろうば', zh: '老婆婆',
      note: '中文的「老婆」在日文是「妻」，講別人的太太是「奥さん」。' },
    { type: 'learn', ja: '大人・小人', reading: 'おとな・しょうにん', zh: '成人・兒童（票價）',
      note: '售票機和入場券上常見。「小人」在這裡唸「しょうにん」，是兒童票。' },
    { type: 'choice', label: '情境', line: 'うちには娘が二人います。',
      speak: 'うちにはむすめがふたりいます。',
      question: '對方的意思是？',
      options: [
        { text: '家裡有兩個女兒' },
        { text: '家裡有兩個媽媽', hint: '「娘」是女兒。' },
        { text: '家裡有兩個女孩子來玩', hint: '「娘」在這裡是自己的女兒。' },
      ],
      answer: 0, explain: '「娘」＝女兒。' },
    { type: 'choice', label: '店員', line: 'このかばんは丈夫ですよ。',
      speak: 'このかばんはじょうぶですよ。',
      question: '店員在說什麼？',
      options: [
        { text: '這是我先生的包', hint: '先生是「夫」，「丈夫」是耐用。' },
        { text: '這個包很耐用' },
        { text: '這個包很大', hint: '「大きい」才是大。' },
      ],
      answer: 1, explain: '「丈夫」＝堅固、耐用。' },
    { type: 'choice', label: '情境', line: '你（男生）在聚會上介紹身邊的太太。',
      question: '哪一句正確？',
      options: [
        { text: '愛人です。', hint: '「愛人」是婚外的情人，場面會很尷尬。' },
        { text: '老婆です。', hint: '「老婆」是老婆婆。' },
        { text: '妻です。', sub: '這是我太太。' },
      ],
      answer: 2, explain: '介紹自己的太太說「妻」。' },
  ],
};

const work: Lesson = {
  id: 'kt-work', title: '職場與態度', subtitle: '勉強、迷惑、我慢、遠慮、検討', kind: 'vocab', minutes: 5,
  steps: [
    { type: 'learn', ja: '勉強', reading: 'べんきょう', zh: '讀書、學習',
      note: '中文的「勉強」在日文是「無理して」「しぶしぶ」。店家說「勉強します」是「算你便宜一點」。' },
    { type: 'learn', ja: '迷惑', reading: 'めいわく', zh: '麻煩、困擾（給別人添麻煩）',
      note: '中文的「迷惑」在日文是「戸惑う（とまどう）」。「ご迷惑をおかけしました」是道歉的固定說法。' },
    { type: 'learn', ja: '我慢', reading: 'がまん', zh: '忍耐',
      note: '和傲慢無關。「我慢して」＝忍一下。' },
    { type: 'learn', ja: '遠慮', reading: 'えんりょ', zh: '客氣；婉拒',
      note: '「遠慮しないで」＝別客氣。告示上的「ご遠慮ください」是禮貌的「請勿」。' },
    { type: 'learn', ja: '検討します', reading: 'けんとうします', zh: '我們研究看看',
      note: '字面是研究，但商務上很常是委婉拒絕。對方沒有給期限，多半就是不會有下文。' },
    { type: 'choice', label: '告示', line: '店内での通話はご遠慮ください。',
      speak: 'てんないでのつうわはごえんりょください。',
      question: '告示的意思是？',
      options: [
        { text: '店內講電話請小聲', hint: '「ご遠慮ください」是請不要做。' },
        { text: '店內請勿講電話' },
        { text: '店內可以放心講電話', hint: '意思相反。' },
      ],
      answer: 1, explain: '「ご遠慮ください」＝請勿，比「禁止」客氣。' },
    { type: 'choice', label: '同事', line: 'ご迷惑をおかけしました。',
      speak: 'ごめいわくをおかけしました。',
      question: '同事在說什麼？',
      options: [
        { text: '給您添麻煩了' },
        { text: '讓您困惑了', hint: '日文的「迷惑」是麻煩，困惑是「戸惑う」。' },
        { text: '讓您著迷了', hint: '「迷惑」沒有著迷的意思。' },
      ],
      answer: 0, explain: '道歉的固定說法：給您添麻煩了。' },
    { type: 'choice', label: '客戶', line: 'ご提案、社内で検討いたします。',
      speak: 'ごていあん、しゃないでけんとういたします。',
      question: '這句話最需要注意的是？',
      options: [
        { text: '客戶已經答應了', hint: '「検討」只是研究看看，沒有答應。' },
        { text: '客戶在檢討自己做錯的地方', hint: '中文的「檢討」和日文的「検討」不同。' },
        { text: '可能是委婉拒絕，要再確認回覆時間' },
      ],
      answer: 2, explain: '「検討します」常是委婉的拒絕。想知道是不是真的在考慮，就問「いつ頃お返事いただけますか」。' },
  ],
};

const degree: Lesson = {
  id: 'kt-degree', title: '程度與評價', subtitle: '大丈夫、結構、適当、微妙、一応', kind: 'vocab', minutes: 5,
  steps: [
    { type: 'learn', ja: '大丈夫です', reading: 'だいじょうぶです', zh: '沒問題；（婉拒）不用了',
      note: '店員問要不要袋子時回「大丈夫です」，意思是「不用了」。不是大丈夫（男子漢）。' },
    { type: 'learn', ja: '結構です', reading: 'けっこうです', zh: '不用了（婉拒）；很好',
      note: '和「大丈夫です」一樣常用來拒絕，語氣更正式、更硬一點。' },
    { type: 'learn', ja: '適当', reading: 'てきとう', zh: '隨便、馬虎',
      note: '原意是「適當」，但口語幾乎都用在「隨便」。被說「適当だね」不是稱讚。「適当に座って」＝隨便坐。' },
    { type: 'learn', ja: '微妙', reading: 'びみょう', zh: '說不上好、不太行',
      note: '口語的「微妙」是委婉的負評，不是「奧妙」。' },
    { type: 'learn', ja: '一応', reading: 'いちおう', zh: '姑且、以防萬一',
      note: '「一応、傘を持っていく」＝以防萬一帶把傘。不是「一次回應」。' },
    { type: 'learn', ja: '大変ですね', reading: 'たいへんですね', zh: '真辛苦呢',
      note: '「大変」是辛苦、糟糕，不是「大改變」。聽到別人的難處時回這句。' },
    { type: 'choice', label: '店員', line: '袋はご利用ですか。', lineZh: '需要袋子嗎？',
      speak: 'ふくろはごりようですか。',
      question: '你回「大丈夫です」，意思是？',
      options: [
        { text: '不用袋子' },
        { text: '要袋子', hint: '這裡的「大丈夫」是婉拒。' },
        { text: '問袋子有沒有問題', hint: '店員問的是要不要，回「大丈夫」就是不用。' },
      ],
      answer: 0, explain: '「大丈夫です」在這裡＝不用了。要的話說「お願いします」。' },
    { type: 'choice', label: '朋友', line: '（吃了一口）うーん、微妙。',
      speak: 'うーん、びみょう。',
      question: '朋友覺得好吃嗎？',
      options: [
        { text: '非常好吃', hint: '「微妙」是委婉的負評。' },
        { text: '味道很奧妙、有層次', hint: '日文的「微妙」沒有這個意思。' },
        { text: '說不上好吃' },
      ],
      answer: 2, explain: '口語的「微妙」＝不太行。' },
    { type: 'choice', label: '朋友', line: '一応、予約しといたよ。',
      speak: 'いちおう、よやくしといたよ。',
      question: '朋友的意思是？',
      options: [
        { text: '一次訂了好幾家', hint: '「一応」不是「一次」。' },
        { text: '以防萬一，我先訂好了' },
        { text: '剛好訂到最後一位', hint: '句子裡沒有這個意思。' },
      ],
      answer: 1, explain: '「一応」＝姑且、以防萬一。' },
  ],
};

export const KANJI_TRAPS_ID = 'kanji-traps';

export const kanjiTrapUnits: Unit[] = [
  { id: 'u-kt-life', title: '生活和身邊的人', description: '信、地板、房東、女兒——字認得，意思不一樣', lessons: [daily, people] },
  { id: 'u-kt-talk', title: '工作與說話', description: '會被誤會成另一個意思，還不會被糾正', lessons: [work, degree] },
];
