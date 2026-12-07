import { Lesson, Unit } from './types';

/**
 * 指示詞與疑問詞（初級）。
 *
 * ## 為什麼獨立出來
 *
 * 「這個、那個、哪個」和「什麼、誰、哪裡」是初級的人開口最先用到的一批詞，
 * 不會的話連「這個多少錢？」「廁所在哪？」都問不出來。
 * 基本文法講的是句子怎麼組，這裡補的是句子裡「指東西、問東西」的那幾個字。
 *
 * ## 台灣人卡住的地方
 *
 * 中文的「那個」在日文拆成兩個：靠近對方的是「それ」，離兩個人都遠的是「あれ」。
 * 另一個是「これ」和「この」：前者自己就是名詞，後者後面一定要接名詞，
 * 中文兩個都說「這個」，所以最常見的錯是「これ本」。題目集中考這兩件事。
 *
 * 手寫課的選項畫面不會打亂，所以正解的位置要自己錯開。
 */

const thing: Lesson = {
  id: 'ko-thing', title: '這個、那個、哪個', subtitle: 'これ・それ・あれ・どれ', kind: 'vocab', minutes: 4,
  steps: [
    { type: 'learn', ja: 'これ', zh: '這個（在我這邊的東西）',
      note: '「こ」開頭的詞都指說話的人這一邊。' },
    { type: 'learn', ja: 'それ', zh: '那個（在你那邊的東西）',
      note: '東西在對方手上或身邊就用「それ」。中文的「那個」在日文要分成兩種。' },
    { type: 'learn', ja: 'あれ', zh: '那個（離我們兩個都遠）',
      note: '指遠處的建築、對面的招牌，都用「あれ」。' },
    { type: 'learn', ja: 'どれ', zh: '哪一個',
      note: '從三個以上的東西裡選。只有兩個的時候口語常說「どっち」。' },
    { type: 'learn', ja: 'これをください。', zh: '請給我這個。',
      note: '看不懂菜單時，指著照片說這句就能點餐。' },
    { type: 'choice', label: '情境', line: '朋友手上拿著一個你沒看過的小東西。',
      question: '你想問「那是什麼？」，該怎麼說？',
      options: [
        { text: 'これは何ですか。', hint: '「これ」是在你自己手邊的東西。' },
        { text: 'それは何ですか。', sub: '那是什麼？' },
        { text: 'あれは何ですか。', hint: '東西就在對方手上，不算離你們兩個都遠。' },
      ],
      answer: 1, explain: '在對方那邊的東西用「それ」。' },
    { type: 'choice', label: '情境', line: '你和朋友站在街上，遠處山頂有一座塔。',
      question: '要說「那是什麼？」，該用哪個詞？',
      options: [
        { text: 'あれ' },
        { text: 'それ', hint: '塔不在朋友身邊，離你們兩個都遠。' },
        { text: 'これ', hint: '「これ」是在你手邊的東西。' },
      ],
      answer: 0, explain: '離兩個人都遠的東西用「あれ」。' },
    { type: 'choice', label: '情境', line: '櫃子裡有五種蛋糕，你想問店員推薦哪一個。',
      question: '空格填什麼？　＿＿がおすすめですか。',
      options: [
        { text: 'これ', hint: '你想問的是「哪一個」，不是「這個」。' },
        { text: 'あれ', hint: '「あれ」是指某個特定的東西，不是在問。' },
        { text: 'どれ' },
      ],
      answer: 2, explain: '從好幾個裡面問「哪一個」用「どれ」。' },
  ],
};

const noun: Lesson = {
  id: 'ko-noun', title: '這本書、那個人', subtitle: 'この・その・あの・どの', kind: 'vocab', minutes: 4,
  steps: [
    { type: 'learn', ja: 'この本', reading: 'このほん', zh: '這本書',
      note: '「これ」可以單獨用，「この」後面一定要接名詞。中文兩個都說「這個」，所以最常錯成「これ本」。' },
    { type: 'learn', ja: 'その傘', reading: 'そのかさ', zh: '（你手上的）那把傘',
      note: '「その」也用來指剛剛提到的東西：「その店、どこ？」＝你說的那家店在哪？' },
    { type: 'learn', ja: 'あの人', reading: 'あのひと', zh: '那個人',
      note: '「あの」還有一個用法：指雙方都知道的事。「あの店、おいしかったね」＝我們去過的那家店。' },
    { type: 'learn', ja: 'どの電車', reading: 'どのでんしゃ', zh: '哪一班電車' },
    { type: 'learn', ja: 'この電車は新宿に行きますか。', reading: 'このでんしゃはしんじゅくにいきますか。', zh: '這班電車有到新宿嗎？',
      note: '上車前問站務員或旁邊的人，最實用的一句。' },
    { type: 'choice', label: '文法', line: '（拿著一個包包問店員）＿＿かばん、いくらですか。', lineZh: '這個包包多少錢？',
      question: '空格填什麼？',
      options: [
        { text: 'これ', hint: '「これ」後面不能直接接名詞。' },
        { text: 'この' },
        { text: 'ここ', hint: '「ここ」是「這裡」，講的是地方。' },
      ],
      answer: 1, explain: '後面接名詞的時候用「この」。' },
    { type: 'choice', label: '情境', line: '你想問朋友：「（遠處的）那個人是誰？」',
      question: '哪一句正確？',
      options: [
        { text: 'あの人は誰ですか。', sub: '那個人是誰？' },
        { text: 'あれ人は誰ですか。', hint: '「あれ」後面不能直接接名詞。' },
        { text: 'この人は誰ですか。', hint: '「この人」是在你身邊的人。' },
      ],
      answer: 0, explain: '遠處的人是「あの人」。' },
    { type: 'choice', label: '情境', line: 'あの店、また行きたいね。',
      speak: 'あのみせ、またいきたいね。',
      question: '朋友說的是哪一家店？',
      options: [
        { text: '眼前這家店', hint: '眼前的店會說「この店」。' },
        { text: '朋友想去、但還沒去過的店', hint: '「また」是「再」，你們已經去過了。' },
        { text: '你們兩個一起去過的那家店' },
      ],
      answer: 2, explain: '「あの」可以指雙方都記得的東西，不一定在眼前。' },
  ],
};

const place: Lesson = {
  id: 'ko-place', title: '這裡、那裡、哪裡', subtitle: 'ここ・そこ・あそこ・どこ', kind: 'vocab', minutes: 4,
  steps: [
    { type: 'learn', ja: 'ここ', zh: '這裡' },
    { type: 'learn', ja: 'そこ', zh: '那裡（你那邊）',
      note: '對方所在的地方，或剛剛提到的地方。' },
    { type: 'learn', ja: 'あそこ', zh: '那邊（離兩個人都遠）',
      note: '注意不是「あこ」，中間多一個「そ」，這是唯一不照規則的一個。' },
    { type: 'learn', ja: 'トイレはどこですか。', zh: '廁所在哪裡？',
      note: '旅行最常用的一句，把「トイレ」換成「駅」「出口」都能用。' },
    { type: 'learn', ja: 'こちらへどうぞ。', zh: '這邊請。',
      note: '「こちら・そちら・あちら・どちら」是禮貌的說法，店員帶位時一定會聽到。' },
    { type: 'choice', label: '情境', line: '你在車站想找廁所。',
      question: '該怎麼問？',
      options: [
        { text: 'トイレはどれですか。', hint: '「どれ」是從幾樣東西裡選一個，問地方要用「どこ」。' },
        { text: 'トイレは誰ですか。', hint: '「誰」是問人。' },
        { text: 'トイレはどこですか。', sub: '廁所在哪裡？' },
      ],
      answer: 2, explain: '問地方用「どこ」。' },
    { type: 'choice', label: '店員', line: 'お席はあちらです。',
      speak: 'おせきはあちらです。',
      question: '店員的意思是？',
      options: [
        { text: '您的位子在那邊' },
        { text: '您的位子在這裡', hint: '「這裡」會說「こちら」。' },
        { text: '現在沒有位子', hint: '「あちら」是方向，不是否定。' },
      ],
      answer: 0, explain: '「あちら」是「あそこ」的禮貌說法。' },
    { type: 'choice', label: '情境', line: '你迷路了，指著地圖問路人「這裡是哪裡？」。',
      question: '空格填什麼？　＿＿はどこですか。',
      options: [
        { text: 'あそこ', hint: '你問的是自己現在站的地方。' },
        { text: 'ここ' },
        { text: 'どこ', hint: '「どこはどこですか」不成句。' },
      ],
      answer: 1, explain: '「ここはどこですか」＝這裡是哪裡？' },
  ],
};

const question: Lesson = {
  id: 'ko-question', title: '什麼、誰、什麼時候', subtitle: '何・誰・いつ・いくら・どう', kind: 'vocab', minutes: 5,
  steps: [
    { type: 'learn', ja: '何', reading: 'なに／なん', zh: '什麼',
      note: '後面接「です」「時」這類詞時唸「なん」（何ですか、何時），接「を」時唸「なに」（何を食べますか）。' },
    { type: 'learn', ja: '誰', reading: 'だれ', zh: '誰',
      note: '禮貌的說法是「どなた」，在店裡或電話上會聽到。' },
    { type: 'learn', ja: 'いつ', zh: '什麼時候',
      note: '「誕生日はいつですか」＝生日是什麼時候？' },
    { type: 'learn', ja: 'いくら・いくつ', zh: '多少錢・幾個（幾歲）',
      note: '只差一個假名。問價錢是「いくら」，問數量或年紀是「いくつ」。' },
    { type: 'learn', ja: 'どう', zh: '怎麼樣',
      note: '「日本はどうですか」＝日本怎麼樣？更客氣的說法是「いかがですか」。' },
    { type: 'learn', ja: 'どうして・なんで', zh: '為什麼',
      note: '「なんで」比較口語，對朋友用；正式場合說「どうして」。' },
    { type: 'choice', label: '情境', line: '你在市場看到一顆蘋果，想問價錢。',
      question: '該怎麼問？',
      options: [
        { text: 'これはいくつですか。', hint: '「いくつ」是問幾個或幾歲。' },
        { text: 'これはいくらですか。', sub: '這個多少錢？' },
        { text: 'これはいつですか。', hint: '「いつ」是問什麼時候。' },
      ],
      answer: 1, explain: '問價錢用「いくら」。' },
    { type: 'choice', label: '讀音', line: '何を飲みますか。', lineZh: '你要喝什麼？',
      question: '「何」在這裡怎麼唸？',
      options: [
        { text: 'なに' },
        { text: 'なん', hint: '後面接「を」的時候唸「なに」。' },
        { text: 'だれ', hint: '「だれ」是「誰」。' },
      ],
      answer: 0, explain: '「何を」唸「なにを」。' },
    { type: 'choice', label: '朋友', line: '日本の生活、どう？',
      speak: 'にほんのせいかつ、どう？',
      question: '朋友在問什麼？',
      options: [
        { text: '你為什麼去日本', hint: '「為什麼」是「どうして」或「なんで」。' },
        { text: '你什麼時候去日本', hint: '「什麼時候」是「いつ」。' },
        { text: '你在日本過得怎麼樣' },
      ],
      answer: 2, explain: '「どう？」＝怎麼樣？' },
  ],
};

export const KOSOADO_ID = 'kosoado';

/** 兩個單元：先學「指」，再學「問」 */
export const kosoadoUnits: Unit[] = [
  { id: 'u-ko-point', title: '指東西、指地方', description: '中文的「那個」在日文要分兩種', lessons: [thing, noun, place] },
  { id: 'u-ko-ask', title: '開口問', description: '價錢、時間、人、地方，還有「怎麼樣」', lessons: [question] },
];
