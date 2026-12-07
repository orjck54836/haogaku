import { Lesson, Unit } from './types';

/**
 * 數字與時間（初級）。
 *
 * ## 為什麼獨立成一個集合
 *
 * 數字在每個生活主題裡都會出現（價錢、時間、日期），但沒有一個主題負責教「怎麼唸」。
 * 結果是便利商店那堂課聽得懂「お箸」，卻聽不懂店員報的「はっぴゃくえん」。
 * 而數字的難點全是封閉的規則——三百變 さんびゃく、四點是 よじ、一號是 ついたち——
 * 不會因為情境不同而改變，所以和基本文法一樣手寫，不交給產生。
 *
 * 量詞（一つ・一人・一枚）已經在基本文法的「數東西要配量詞」，這裡不重複。
 *
 * ## 寫法的約束
 *
 * 每堂只挑會唸錯的那幾個，不列整張表：規則的字（五百、六時）讀者自己推得出來，
 * 背整張表只會把真正的例外淹掉。
 *
 * 手寫課的選項畫面不會打亂，所以正解的位置要自己錯開。
 */

const basic: Lesson = {
  id: 'num-basic', title: '0 到 10，有兩種唸法', subtitle: '四、七、九各有兩個讀音', kind: 'vocab', minutes: 4,
  steps: [
    { type: 'learn', ja: '一、二、三', reading: 'いち、に、さん', zh: '1、2、3',
      note: '和中文的「一、二、三」唸起來很像，是從古代漢語借過去的。' },
    { type: 'learn', ja: '四・七・九', reading: 'よん・なな・きゅう', zh: '4、7、9',
      note: '這三個各有兩種唸法（し／しち／く）。單獨講數字、報價錢、電話號碼一律用這一組，最不會錯。' },
    { type: 'learn', ja: '十一、二十、二十一', reading: 'じゅういち、にじゅう、にじゅういち', zh: '11、20、21',
      note: '兩位數的組法和中文完全一樣：十一就是「十＋一」，二十一就是「二＋十＋一」。' },
    { type: 'learn', ja: 'ゼロ', zh: '0',
      note: '日常講電話號碼、比分都說「ゼロ」。也會聽到「れい」，多半在正式的場合。' },
    { type: 'learn', ja: '090-1234-5678', reading: 'ゼロきゅうゼロの いちにさんよんの ごろくななはち', zh: '電話號碼',
      note: '中間的「-」唸「の」。報號碼時一個一個數字唸，不唸成「一千二百三十四」。' },
    { type: 'choice', label: '讀音', line: '四十', lineZh: '40',
      question: '怎麼唸？',
      options: [
        { text: 'よじゅう', hint: '「よ」是四點（よじ）的唸法，四十不這樣唸。' },
        { text: 'よんじゅう' },
        { text: 'よんとお', hint: '「とお」是數東西「十個」的唸法，不能拿來組數字。' },
      ],
      answer: 1, explain: '四十是「よん＋じゅう」，和中文一樣直接組起來。' },
    { type: 'choice', label: '讀音', line: '十一', lineZh: '11',
      question: '怎麼唸？',
      options: [
        { text: 'じゅういち' },
        { text: 'いちじゅう', hint: '順序倒過來了，這樣聽起來像「一十」。' },
        { text: 'じゅうひとつ', hint: '「ひとつ」是數東西用的，不和「じゅう」組在一起。' },
      ],
      answer: 0, explain: '和中文一樣先說十再說一：じゅう＋いち。' },
    { type: 'choice', label: '情境', line: '你在電話裡報自己的號碼：080-5512-3478。',
      question: '號碼中間的「-」要唸成什麼？',
      options: [
        { text: 'と', hint: '「と」是「和」，用來連接兩樣東西，不是號碼的分隔。' },
        { text: 'で', hint: '「で」表示地點或方法，放在號碼中間聽不懂。' },
        { text: 'の' },
      ],
      answer: 2, explain: '號碼分段的地方唸「の」：ゼロはちゼロの ごごいちにの…' },
  ],
};

const price: Lesson = {
  id: 'num-price', title: '百、千、萬和價錢', subtitle: 'さんびゃく、はっぴゃく、いちまん', kind: 'vocab', minutes: 5,
  steps: [
    { type: 'learn', ja: '三百・六百・八百', reading: 'さんびゃく・ろっぴゃく・はっぴゃく', zh: '300、600、800',
      note: '「百」只有這三個會變音，其他都是「ひゃく」：二百 にひゃく、五百 ごひゃく。' },
    { type: 'learn', ja: '三千・八千', reading: 'さんぜん・はっせん', zh: '3000、8000',
      note: '「千」只有這兩個會變。一千直接說「せん」，前面不加「いち」。' },
    { type: 'learn', ja: '一万', reading: 'いちまん', zh: '一萬',
      note: '和百、千相反，一萬一定要說「いち」まん。日文和中文一樣以「萬」為單位，十萬是「じゅうまん」。' },
    { type: 'learn', ja: '千五百円', reading: 'せんごひゃくえん', zh: '1,500 日圓',
      note: '價錢就是數字直接加「円（えん）」。日本的價格標示常寫成 ¥1,500 或 1,500円。' },
    { type: 'learn', ja: 'いくらですか。', zh: '多少錢？',
      note: '問價錢的標準句。指著東西說「これ、いくらですか」就夠了。' },
    { type: 'choice', label: '讀音', line: '¥300',
      question: '怎麼唸？',
      options: [
        { text: 'さんひゃくえん', hint: '三的後面「百」要變濁音。' },
        { text: 'さんぴゃくえん', hint: '「ぴゃく」是六百、八百的變法，三百是「びゃく」。' },
        { text: 'さんびゃくえん' },
      ],
      answer: 2, explain: '三百＝さんびゃく。百會變音的只有 300、600、800。' },
    { type: 'choice', label: '讀音', line: '¥10,000',
      question: '怎麼唸？',
      options: [
        { text: 'いちまんえん' },
        { text: 'まんえん', hint: '一萬前面一定要加「いち」，這點和百、千相反。' },
        { text: 'じゅうせんえん', hint: '日文和中文一樣用「萬」當單位，不說「十千」。' },
      ],
      answer: 0, explain: '一萬＝いちまん。' },
    { type: 'choice', label: '店員', line: 'はっぴゃくえんです。',
      speak: 'はっぴゃくえんです。',
      question: '店員說的是多少錢？',
      options: [
        { text: '¥8,000', hint: '八千是「はっせん」。' },
        { text: '¥800' },
        { text: '¥180', hint: '一百八十是「ひゃくはちじゅう」。' },
      ],
      answer: 1, explain: '「はっぴゃく」＝八百。聽到「ぴゃく」就是六百或八百。' },
  ],
};

const clock: Lesson = {
  id: 'num-clock', title: '幾點幾分', subtitle: 'よじ、くじ，ふん和ぷん', kind: 'vocab', minutes: 5,
  steps: [
    { type: 'learn', ja: '四時・七時・九時', reading: 'よじ・しちじ・くじ', zh: '4 點、7 點、9 點',
      note: '最常唸錯的三個：四點不是「よんじ」，九點不是「きゅうじ」。其他照數字唸就好：一時 いちじ、三時 さんじ。' },
    { type: 'learn', ja: '一分・三分・十分', reading: 'いっぷん・さんぷん・じゅっぷん', zh: '1 分、3 分、10 分',
      note: '「分」有「ふん」和「ぷん」兩種。1、3、4、6、8、10 用「ぷん」，2、5、7、9 用「ふん」：五分 ごふん。' },
    { type: 'learn', ja: '三時半', reading: 'さんじはん', zh: '3 點半',
      note: '「半」直接放在後面，和中文一樣。' },
    { type: 'learn', ja: '午後二時', reading: 'ごごにじ', zh: '下午兩點',
      note: '上午是「午前（ごぜん）」、下午是「午後（ごご）」，放在時間前面。車站和店家也常寫 14:00。' },
    { type: 'learn', ja: '今、何時ですか。', reading: 'いま、なんじですか。', zh: '現在幾點？',
      note: '「何時」唸「なんじ」。' },
    { type: 'choice', label: '讀音', line: '4:00',
      question: '怎麼唸？',
      options: [
        { text: 'よじ' },
        { text: 'よんじ', hint: '數字是「よん」，但四點固定唸「よじ」。' },
        { text: 'しじ', hint: '「し」是四月（しがつ）的唸法，四點不用。' },
      ],
      answer: 0, explain: '四點是「よじ」，九點是「くじ」，這兩個要特別記。' },
    { type: 'choice', label: '讀音', line: '10 分',
      question: '怎麼唸？',
      options: [
        { text: 'じゅうふん', hint: '十後面的「分」要變成「ぷん」，十也會縮短。' },
        { text: 'じゅっふん', hint: '十縮短了沒錯，但後面要變成「ぷん」。' },
        { text: 'じゅっぷん' },
      ],
      answer: 2, explain: '十分＝じゅっぷん。' },
    { type: 'choice', label: '店員', line: 'ラストオーダーは九時半です。',
      speak: 'ラストオーダーはくじはんです。',
      question: '最後點餐是幾點？',
      options: [
        { text: '7:30', hint: '七點是「しちじ」。' },
        { text: '9:30' },
        { text: '9:15', hint: '十五分是「じゅうごふん」，「半」才是三十分。' },
      ],
      answer: 1, explain: '「くじはん」＝九點半。' },
  ],
};

const span: Lesson = {
  id: 'num-span', title: '多久、幾次', subtitle: '〜時間、〜か月、〜回', kind: 'vocab', minutes: 5,
  steps: [
    { type: 'learn', ja: '二時間', reading: 'にじかん', zh: '兩個小時',
      note: '「二時」是兩點，「二時間」是兩個小時——多一個「間」就從時刻變成長度。' },
    { type: 'learn', ja: '一週間', reading: 'いっしゅうかん', zh: '一個星期',
      note: '「週間」是幾個星期。兩個星期是「二週間（にしゅうかん）」。' },
    { type: 'learn', ja: '三か月', reading: 'さんかげつ', zh: '三個月',
      note: '「三月（さんがつ）」是三月份，「三か月」才是三個月的長度。一個月是「いっかげつ」。' },
    { type: 'learn', ja: '週に二回', reading: 'しゅうににかい', zh: '一星期兩次',
      note: '「〜回（かい）」是次數。「週に」「月に」放前面表示頻率：月に一回 ＝ 一個月一次。' },
    { type: 'learn', ja: 'どのぐらいかかりますか。', zh: '要花多久？',
      note: '問車程、等候時間都用這句。回答是「十五分ぐらいです」這樣的形式。' },
    { type: 'choice', label: '情境', line: '駅まで十五分かかります。',
      speak: 'えきまでじゅうごふんかかります。',
      question: '這句話是什麼意思？',
      options: [
        { text: '三點十五分到車站', hint: '沒有提到幾點，「かかります」講的是花多少時間。' },
        { text: '十五點到車站', hint: '十五點會說「十五時」，而且這裡講的是長度。' },
        { text: '到車站要花十五分鐘' },
      ],
      answer: 2, explain: '「〜かかります」＝要花（時間、錢）。' },
    { type: 'choice', label: '情境', line: '你想說「我學日文兩個月了」。',
      question: '哪一句正確？',
      options: [
        { text: '日本語を二か月勉強しています。', sub: '學日文兩個月了' },
        { text: '日本語を二月勉強しています。', hint: '「二月（にがつ）」是二月份，不是兩個月的長度。' },
        { text: '日本語を二時間勉強しています。', hint: '「二時間」是兩個小時。' },
      ],
      answer: 0, explain: '長度要用「〜か月」。' },
    { type: 'choice', label: '情境', line: '你想說「我一星期去三次健身房」。',
      question: '哪一句正確？',
      options: [
        { text: '三時にジムに行きます。', hint: '「三時」是三點，意思變成「三點去健身房」。' },
        { text: '週に三回ジムに行きます。', sub: '一星期去三次健身房' },
        { text: '三週間ジムに行きます。', hint: '「三週間」是三個星期的長度，不是頻率。' },
      ],
      answer: 1, explain: '頻率是「週に〜回」。' },
  ],
};

const week: Lesson = {
  id: 'num-week', title: '星期幾', subtitle: '月火水木金土日', kind: 'vocab', minutes: 4,
  steps: [
    { type: 'learn', ja: '月曜日・火曜日・水曜日', reading: 'げつようび・かようび・すいようび', zh: '星期一、二、三',
      note: '日文的星期不用數字，用「月火水木金土日」。星期一是「月」，不是「日」。' },
    { type: 'learn', ja: '木曜日・金曜日', reading: 'もくようび・きんようび', zh: '星期四、五',
      note: '月曆和店門口常只寫一個字：（木）＝星期四、（金）＝星期五。' },
    { type: 'learn', ja: '土曜日・日曜日', reading: 'どようび・にちようび', zh: '星期六、日',
      note: '星期天是「日曜日」。平日是「平日（へいじつ）」，週末是「週末（しゅうまつ）」。' },
    { type: 'learn', ja: '先週・今週・来週', reading: 'せんしゅう・こんしゅう・らいしゅう', zh: '上週、這週、下週',
      note: '「先」是上一個，「来」是下一個。上個月、下個月是「先月・来月」。' },
    { type: 'learn', ja: '今日は何曜日ですか。', reading: 'きょうはなんようびですか。', zh: '今天星期幾？' },
    { type: 'choice', label: '讀音', line: '星期三',
      question: '日文怎麼說？',
      options: [
        { text: '木曜日', hint: '木曜日是星期四。' },
        { text: '三曜日', hint: '日文的星期不用數字。' },
        { text: '水曜日' },
      ],
      answer: 2, explain: '月火水木金土日，星期三是「水」。' },
    { type: 'choice', label: '情境', line: '来週の金曜日、空いてる？',
      speak: 'らいしゅうのきんようび、あいてる？',
      question: '朋友問的是哪一天？',
      options: [
        { text: '下週五' },
        { text: '上週五', hint: '上週是「先週」。' },
        { text: '這週五', hint: '這週是「今週」。' },
      ],
      answer: 0, explain: '「来週」＝下週，「金曜日」＝星期五。' },
    { type: 'choice', label: '情境', line: '店門口貼著「定休日：月曜日」。',
      question: '這家店什麼時候公休？',
      options: [
        { text: '每月一號', hint: '每月一號會寫「毎月一日」。' },
        { text: '每週一' },
        { text: '每週日', hint: '星期日是「日曜日」。' },
      ],
      answer: 1, explain: '「定休日」是固定公休日，「月曜日」是星期一。' },
  ],
};

const date: Lesson = {
  id: 'num-date', title: '幾月幾號', subtitle: 'ついたち、はつか和月份', kind: 'vocab', minutes: 5,
  steps: [
    { type: 'learn', ja: '四月・七月・九月', reading: 'しがつ・しちがつ・くがつ', zh: '四月、七月、九月',
      note: '月份就是數字加「月（がつ）」。這三個固定唸「し・しち・く」，和四點（よじ）、九點（くじ）的規則不同。' },
    { type: 'learn', ja: '一日・二日・三日・四日・五日', reading: 'ついたち・ふつか・みっか・よっか・いつか', zh: '1 號〜5 號',
      note: '1〜10 號是特別的唸法，要整組背。1 號是「ついたち」，和數字的「いち」完全不像。' },
    { type: 'learn', ja: '六日・七日・八日・九日・十日', reading: 'むいか・なのか・ようか・ここのか・とおか', zh: '6 號〜10 號',
      note: '八號「ようか」和四號「よっか」很像，聽的時候注意中間有沒有小「っ」。' },
    { type: 'learn', ja: '十四日・二十日・二十四日', reading: 'じゅうよっか・はつか・にじゅうよっか', zh: '14 號、20 號、24 號',
      note: '11 號之後大多是數字加「にち」（十一日 じゅういちにち），只有這三個例外。' },
    { type: 'learn', ja: '誕生日はいつですか。', reading: 'たんじょうびはいつですか。', zh: '生日是什麼時候？',
      note: '回答像「三月三日です（さんがつみっかです）」。' },
    { type: 'choice', label: '讀音', line: '4 月',
      question: '怎麼唸？',
      options: [
        { text: 'よんがつ', hint: '四月固定唸「し」。' },
        { text: 'しがつ' },
        { text: 'よがつ', hint: '「よ」是四點（よじ）的唸法。' },
      ],
      answer: 1, explain: '四月＝しがつ、七月＝しちがつ、九月＝くがつ。' },
    { type: 'choice', label: '讀音', line: '1 號',
      question: '怎麼唸？',
      options: [
        { text: 'ついたち' },
        { text: 'いちにち', hint: '「いちにち」是「一天」的長度，不是 1 號。' },
        { text: 'いちか', hint: '沒有這個唸法。' },
      ],
      answer: 0, explain: '1 號是「ついたち」，要整個記下來。' },
    { type: 'choice', label: '讀音', line: '20 號',
      question: '怎麼唸？',
      options: [
        { text: 'ふつか', hint: '「ふつか」是 2 號。' },
        { text: 'にじゅうにち', hint: '20 號是例外，不照規則唸。' },
        { text: 'はつか' },
      ],
      answer: 2, explain: '20 號＝はつか。' },
    { type: 'choice', label: '讀音', line: '8 號',
      question: '怎麼唸？',
      options: [
        { text: 'よっか', hint: '「よっか」是 4 號，中間有小「っ」。' },
        { text: 'ようか' },
        { text: 'はちにち', hint: '1〜10 號都是特別唸法，不照數字唸。' },
      ],
      answer: 1, explain: '8 號＝ようか，4 號＝よっか。' },
  ],
};

export const NUMBERS_ID = 'numbers';

/** 三個單元、六堂課。每個單元兩堂，單元名和課名才不會撞成同一個詞 */
export const numberUnits: Unit[] = [
  { id: 'u-num-count', title: '數字與價錢', description: '報電話、聽懂店員報的價錢', lessons: [basic, price] },
  { id: 'u-num-time', title: '時間', description: '幾點幾分，還有要花多久', lessons: [clock, span] },
  { id: 'u-num-calendar', title: '日曆', description: '星期和日期，訂位、約時間都用得到', lessons: [week, date] },
];
