import { dayString } from '../lib/date';

/**
 * 今日の日本：節氣、國定假日、生活行事。首頁「今日精選」一張卡＋ SeasonScreen。
 *
 * **日期全部用算的，不接 API、不存年表。** 祝日照《国民の祝日に関する法律》的規則推
 * （固定日＋Happy Monday 的第 n 個星期一），春分／秋分用國立天文台公告前常用的近似式，
 * 節氣用 21 世紀的壽星公式。這樣離線可用、每年不用維護、也沒有資料授權的問題。
 * 代價：節氣的公式偶爾差一天（公式是照中國時區推的），所以畫面上的節氣只寫開始日，
 * 不寫「幾點幾分交節」；祝日則是確定的。
 * 振替休日、國民の休日沒算：這張卡講的是文化，不是行事曆，少一天補假不影響內容。
 *
 * 內容的寫法：
 * - `note` 寫**日本人那天實際會做什麼**，不寫節氣的天文定義——「太陽到黃經 255 度」學了沒用。
 * - 每則兩個詞、一句例句，例句要是那個時節**真的會說的話**（寒暄、約人、抱怨天氣）。
 * - 不提第三方商標和節目名（照片那條規則的延伸）：聖誕節吃炸雞可以講，店名不講。
 * - 漢字詞一律填 `kana`；純假名詞 `kana` 就是詞形本身。
 */

export type SeasonWord = { ja: string; kana: string; zh: string };

export type SeasonEntry = {
  id: string;
  kind: 'sekki' | 'holiday' | 'event';
  name: string;
  kana: string;
  /** 中文名或一句話的意思 */
  zh: string;
  note: string;
  words: SeasonWord[];
  ex: { ja: string; zh: string };
  /** 節氣同時也是國定假日（春分、秋分）。不另外寫一則「春分の日」，不然同一天出現兩張講同一件事的卡 */
  holiday?: boolean;
};

export const kindLabel: Record<SeasonEntry['kind'], string> = { sekki: '節氣', holiday: '國定假日', event: '節日' };

/** 二十四節氣，從小寒開始（一年裡第一個），C 是 21 世紀的壽星公式常數 */
const SEKKI: (SeasonEntry & { month: number; c: number })[] = [
  { id: 'shokan', month: 1, c: 5.4055, kind: 'sekki', name: '小寒', kana: 'しょうかん', zh: '開始進入最冷的時期',
    note: '這天叫「寒の入り」，到立春前約一個月是「寒の内」。這段時間寄的問候卡叫寒中見舞い。',
    words: [{ ja: '寒の入り', kana: 'かんのいり', zh: '進入嚴寒期' }, { ja: '寒中見舞い', kana: 'かんちゅうみまい', zh: '寒冬時節的問候信' }],
    ex: { ja: '今日から寒の入りです。', zh: '今天開始進入嚴寒期。' } },
  { id: 'daikan', month: 1, c: 20.12, kind: 'sekki', name: '大寒', kana: 'だいかん', zh: '一年裡最冷的時候',
    note: '最冷的兩週。這時候汲的水不容易壞，很多酒廠、味噌廠刻意挑這段時間釀造。',
    words: [{ ja: '冷え込む', kana: 'ひえこむ', zh: '氣溫驟降、變得很冷' }, { ja: '寒さ', kana: 'さむさ', zh: '寒冷' }],
    ex: { ja: '今朝はぐっと冷え込みましたね。', zh: '今天早上突然變好冷呢。' } },
  { id: 'risshun', month: 2, c: 3.87, kind: 'sekki', name: '立春', kana: 'りっしゅん', zh: '曆上的春天開始',
    note: '節分的隔天。實際上還很冷，但從這天起寒暄會開始說「暦の上では春」。立春後第一陣強勁的南風叫春一番。',
    words: [{ ja: '春一番', kana: 'はるいちばん', zh: '立春後第一陣強南風' }, { ja: '梅', kana: 'うめ', zh: '梅花' }],
    ex: { ja: '暦の上ではもう春ですね。', zh: '曆上已經是春天了呢。' } },
  { id: 'usui', month: 2, c: 18.73, kind: 'sekki', name: '雨水', kana: 'うすい', zh: '雪開始轉成雨',
    note: '積雪慢慢融化。這個時期天氣冷三天、暖四天地反覆，日文叫三寒四溫。',
    words: [{ ja: '雪解け', kana: 'ゆきどけ', zh: '融雪' }, { ja: '三寒四温', kana: 'さんかんしおん', zh: '冷三天暖四天，天氣反覆' }],
    ex: { ja: '少しずつ暖かくなってきましたね。', zh: '慢慢變暖和了呢。' } },
  { id: 'keichitsu', month: 3, c: 5.63, kind: 'sekki', name: '啓蟄', kana: 'けいちつ', zh: '冬眠的蟲子鑽出地面',
    note: '「啓」是打開、「蟄」是躲在土裡。日本的新聞和氣象報告到這天都會提一句。',
    words: [{ ja: '虫', kana: 'むし', zh: '蟲' }, { ja: '冬眠', kana: 'とうみん', zh: '冬眠' }],
    ex: { ja: '虫たちが土から出てくる頃です。', zh: '是蟲子們從土裡鑽出來的時候。' } },
  { id: 'shunbun', month: 3, c: 20.646, kind: 'sekki', holiday: true, name: '春分', kana: 'しゅんぶん', zh: '晝夜等長・國定假日「春分の日」',
    note: '前後共七天是春天的「お彼岸」，很多人回老家掃墓、供奉牡丹餅（ぼたもち）。俗話說冷熱只到彼岸為止。',
    words: [{ ja: 'お彼岸', kana: 'おひがん', zh: '春分、秋分前後的掃墓期間' }, { ja: '墓参り', kana: 'はかまいり', zh: '掃墓' }],
    ex: { ja: '暑さ寒さも彼岸まで。', zh: '冷熱都只到彼岸為止。（諺語）' } },
  { id: 'seimei', month: 4, c: 4.81, kind: 'sekki', name: '清明', kana: 'せいめい', zh: '萬物清新明亮',
    note: '日本大部分地方正好是櫻花季。和台灣不同，這天在日本不是掃墓的日子——掃墓是在お彼岸和お盆。',
    words: [{ ja: '花見', kana: 'はなみ', zh: '賞花（多指賞櫻）' }, { ja: '満開', kana: 'まんかい', zh: '盛開' }],
    ex: { ja: '桜が満開になりました。', zh: '櫻花盛開了。' } },
  { id: 'kokuu', month: 4, c: 20.1, kind: 'sekki', name: '穀雨', kana: 'こくう', zh: '滋潤穀物的春雨',
    note: '春天最後一個節氣。櫻花謝了，樹木換上嫩綠的新葉，日文叫新綠。',
    words: [{ ja: '春雨', kana: 'はるさめ', zh: '春雨（也是冬粉的日文）' }, { ja: '新緑', kana: 'しんりょく', zh: '新綠、嫩葉' }],
    ex: { ja: '雨のあとは緑がきれいですね。', zh: '下過雨之後綠意好美呢。' } },
  { id: 'rikka', month: 5, c: 5.52, kind: 'sekki', name: '立夏', kana: 'りっか', zh: '曆上的夏天開始',
    note: '通常落在黃金週的尾巴。這時候是喝新茶的季節，晴朗舒爽的好天氣叫「五月晴れ」。',
    words: [{ ja: '新茶', kana: 'しんちゃ', zh: '當年第一批採的茶' }, { ja: '五月晴れ', kana: 'さつきばれ', zh: '五月的晴朗好天氣' }],
    ex: { ja: '今日は五月晴れで気持ちいいですね。', zh: '今天是五月的好天氣，好舒服呢。' } },
  { id: 'shoman', month: 5, c: 21.04, kind: 'sekki', name: '小満', kana: 'しょうまん', zh: '萬物漸漸長滿',
    note: '草木茂盛、麥子結穗。鄉下開始插秧，水田映著天空是這時候的風景。',
    words: [{ ja: '田植え', kana: 'たうえ', zh: '插秧' }, { ja: '麦', kana: 'むぎ', zh: '麥子' }],
    ex: { ja: 'そろそろ田植えの季節です。', zh: '差不多到插秧的季節了。' } },
  { id: 'boshu', month: 6, c: 5.678, kind: 'sekki', name: '芒種', kana: 'ぼうしゅ', zh: '播種的時節',
    note: '快要進入梅雨季。各地的繡球花開始開，寺廟裡的繡球花是梅雨季的觀光重點。',
    words: [{ ja: '梅雨', kana: 'つゆ', zh: '梅雨' }, { ja: '紫陽花', kana: 'あじさい', zh: '繡球花' }],
    ex: { ja: 'もうすぐ梅雨入りですね。', zh: '快要進入梅雨季了呢。' } },
  { id: 'geshi', month: 6, c: 21.37, kind: 'sekki', name: '夏至', kana: 'げし', zh: '白天最長的一天',
    note: '日本這時候多半在梅雨季，白天雖然最長，卻常常看不到太陽。濕答答的感覺日文叫じめじめ。',
    words: [{ ja: '梅雨入り', kana: 'つゆいり', zh: '進入梅雨季' }, { ja: 'じめじめ', kana: 'じめじめ', zh: '濕答答、悶濕' }],
    ex: { ja: '毎日じめじめしていますね。', zh: '每天都濕答答的呢。' } },
  { id: 'shosho', month: 7, c: 7.108, kind: 'sekki', name: '小暑', kana: 'しょうしょ', zh: '開始熱起來',
    note: '梅雨季快結束。從這時候到立秋寄的問候卡叫暑中見舞い，立秋之後就改叫殘暑見舞い。',
    words: [{ ja: '梅雨明け', kana: 'つゆあけ', zh: '梅雨季結束' }, { ja: '暑中見舞い', kana: 'しょちゅうみまい', zh: '盛夏時節的問候信' }],
    ex: { ja: '梅雨明けが待ち遠しいです。', zh: '好期待梅雨季結束。' } },
  { id: 'taisho', month: 7, c: 22.83, kind: 'sekki', name: '大暑', kana: 'たいしょ', zh: '一年裡最熱的時候',
    note: '這段時間有「土用の丑の日」，日本人習慣在那天吃鰻魚補體力。各地的煙火大會也集中在這時候。',
    words: [{ ja: 'うなぎ', kana: 'うなぎ', zh: '鰻魚' }, { ja: '猛暑', kana: 'もうしょ', zh: '酷暑' }],
    ex: { ja: '暑い日はうなぎを食べて元気を出します。', zh: '熱的時候吃鰻魚打起精神。' } },
  { id: 'risshu', month: 8, c: 7.5, kind: 'sekki', name: '立秋', kana: 'りっしゅう', zh: '曆上的秋天開始',
    note: '其實正熱，但從這天起寒暄要改口：「暑い」前面加一句「暦の上では秋ですが」。之後的熱叫殘暑。',
    words: [{ ja: '残暑', kana: 'ざんしょ', zh: '立秋後的暑熱、秋老虎' }, { ja: '残暑見舞い', kana: 'ざんしょみまい', zh: '立秋後的問候信' }],
    ex: { ja: '暦の上では秋ですが、まだまだ暑いですね。', zh: '曆上已經是秋天，但還是好熱呢。' } },
  { id: 'shosho2', month: 8, c: 23.13, kind: 'sekki', name: '処暑', kana: 'しょしょ', zh: '暑氣漸漸退去',
    note: '早晚開始有一點涼意，也進入颱風最多的時期。暑假結束，學生要回學校了。',
    words: [{ ja: '朝晩', kana: 'あさばん', zh: '早晚' }, { ja: '台風', kana: 'たいふう', zh: '颱風' }],
    ex: { ja: '朝晩は少し涼しくなりました。', zh: '早晚變得有點涼了。' } },
  { id: 'hakuro', month: 9, c: 7.646, kind: 'sekki', name: '白露', kana: 'はくろ', zh: '草上開始結露水',
    note: '「露（つゆ）」和「梅雨（つゆ）」念法一樣，日本人也常拿來當冷知識講。秋天的長雨叫秋雨。',
    words: [{ ja: '露', kana: 'つゆ', zh: '露水' }, { ja: '秋雨', kana: 'あきさめ', zh: '秋天的連綿細雨' }],
    ex: { ja: '「露」も「梅雨」も「つゆ」と読みます。', zh: '「露」和「梅雨」都念「つゆ」。' } },
  { id: 'shubun', month: 9, c: 23.042, kind: 'sekki', holiday: true, name: '秋分', kana: 'しゅうぶん', zh: '晝夜等長・國定假日「秋分の日」',
    note: '秋天的お彼岸，紅色的彼岸花剛好在這時候開。春天供的叫牡丹餅、秋天叫萩餅（おはぎ），其實是同一種點心。',
    words: [{ ja: '彼岸花', kana: 'ひがんばな', zh: '彼岸花、紅花石蒜' }, { ja: 'おはぎ', kana: 'おはぎ', zh: '萩餅（紅豆糯米點心）' }],
    ex: { ja: '春はぼたもち、秋はおはぎと言います。', zh: '春天叫牡丹餅，秋天叫萩餅。' } },
  { id: 'kanro', month: 10, c: 8.318, kind: 'sekki', name: '寒露', kana: 'かんろ', zh: '露水變冷',
    note: '北海道和高山的紅葉開始。日本的制服、公司也在十月初換季，叫衣替え。',
    words: [{ ja: '紅葉', kana: 'こうよう', zh: '紅葉（也念もみじ）' }, { ja: '衣替え', kana: 'ころもがえ', zh: '換季（換衣服）' }],
    ex: { ja: '山の紅葉が始まりました。', zh: '山上的紅葉開始變色了。' } },
  { id: 'soko', month: 10, c: 23.438, kind: 'sekki', name: '霜降', kana: 'そうこう', zh: '開始降霜',
    note: '紅葉往平地推進，週末去看紅葉叫「紅葉狩り」——不是真的去打獵，是去山裡找紅葉。',
    words: [{ ja: '霜', kana: 'しも', zh: '霜' }, { ja: '紅葉狩り', kana: 'もみじがり', zh: '賞楓' }],
    ex: { ja: '週末、紅葉狩りに行きませんか。', zh: '週末要不要去賞楓？' } },
  { id: 'ritto', month: 11, c: 7.438, kind: 'sekki', name: '立冬', kana: 'りっとう', zh: '曆上的冬天開始',
    note: '初冬吹的冷風叫木枯らし。很多家庭這時候把暖桌（こたつ）搬出來。',
    words: [{ ja: '木枯らし', kana: 'こがらし', zh: '初冬的寒風' }, { ja: 'こたつ', kana: 'こたつ', zh: '暖桌' }],
    ex: { ja: 'そろそろこたつを出そうかな。', zh: '差不多該把暖桌拿出來了吧。' } },
  { id: 'shosetsu', month: 11, c: 22.36, kind: 'sekki', name: '小雪', kana: 'しょうせつ', zh: '開始下小雪',
    note: '北方開始下初雪。天冷了，晚餐吃火鍋的家庭變多。',
    words: [{ ja: '初雪', kana: 'はつゆき', zh: '初雪' }, { ja: '鍋', kana: 'なべ', zh: '火鍋' }],
    ex: { ja: '寒い日は鍋がいちばんです。', zh: '冷天吃火鍋最棒了。' } },
  { id: 'taisetsu', month: 12, c: 7.18, kind: 'sekki', name: '大雪', kana: 'たいせつ', zh: '雪越下越大',
    note: '雪國開始積雪。公司和朋友之間的年終聚餐（忘年會）也集中在這段時間。',
    words: [{ ja: '雪景色', kana: 'ゆきげしき', zh: '雪景' }, { ja: '忘年会', kana: 'ぼうねんかい', zh: '尾牙、年終聚餐' }],
    ex: { ja: '今年も忘年会の季節ですね。', zh: '今年也到了忘年會的季節呢。' } },
  { id: 'toji', month: 12, c: 21.94, kind: 'sekki', name: '冬至', kana: 'とうじ', zh: '白天最短的一天',
    note: '日本人不吃湯圓，而是泡柚子澡（ゆず湯）、吃南瓜，說是可以一整個冬天不感冒。',
    words: [{ ja: 'ゆず湯', kana: 'ゆずゆ', zh: '柚子澡' }, { ja: 'かぼちゃ', kana: 'かぼちゃ', zh: '南瓜' }],
    ex: { ja: '冬至の日はゆず湯に入ります。', zh: '冬至那天要泡柚子澡。' } },
];

type Rule = { month: number; day?: number; nth?: [number, number] /* [第幾個, 星期幾 0=日] */; before?: 'risshun' };

/** 祝日和生活行事。春分、秋分寫在節氣裡（holiday: true），這裡不重複 */
const DAYS: (SeasonEntry & { rule: Rule })[] = [
  { id: 'ganjitsu', rule: { month: 1, day: 1 }, kind: 'holiday', name: '元日', kana: 'がんじつ', zh: '元旦',
    note: '日本最重要的節日。初一到初三叫「三が日」，很多人去神社做新年第一次參拜（初詣），吃年菜（おせち）。',
    words: [{ ja: '初詣', kana: 'はつもうで', zh: '新年第一次參拜' }, { ja: 'おせち', kana: 'おせち', zh: '年菜' }],
    ex: { ja: 'あけましておめでとうございます。今年もよろしくお願いします。', zh: '新年快樂，今年也請多多指教。' } },
  { id: 'seijin', rule: { month: 1, nth: [2, 1] }, kind: 'holiday', name: '成人の日', kana: 'せいじんのひ', zh: '成年禮之日（一月第二個星期一）',
    note: '各地為新成人辦典禮，女生穿長袖和服「振袖」。成年改成 18 歲之後，很多地方還是請 20 歲的人來，改叫「二十歳のつどい」。',
    words: [{ ja: '成人式', kana: 'せいじんしき', zh: '成年禮' }, { ja: '振袖', kana: 'ふりそで', zh: '長袖和服' }],
    ex: { ja: '成人式で振袖を着ました。', zh: '成年禮那天穿了振袖。' } },
  { id: 'setsubun', rule: { month: 2, before: 'risshun' }, kind: 'event', name: '節分', kana: 'せつぶん', zh: '立春前一天',
    note: '撒豆子趕鬼（豆まき），邊喊「鬼は外、福は内」。另一個從關西流行開來的習俗，是面向當年的吉利方位，不說話吃完一整條惠方卷。',
    words: [{ ja: '豆まき', kana: 'まめまき', zh: '撒豆子' }, { ja: '恵方巻', kana: 'えほうまき', zh: '惠方卷（節分吃的整條壽司捲）' }],
    ex: { ja: '鬼は外、福は内！', zh: '鬼出去，福進來！' } },
  { id: 'kenkoku', rule: { month: 2, day: 11 }, kind: 'holiday', name: '建国記念の日', kana: 'けんこくきねんのひ', zh: '建國紀念日',
    note: '紀念傳說中第一代天皇即位的日子。對大部分人來說就是平日中間多放一天假。',
    words: [{ ja: '祝日', kana: 'しゅくじつ', zh: '國定假日' }, { ja: '連休', kana: 'れんきゅう', zh: '連假' }],
    ex: { ja: '今日は祝日なので学校は休みです。', zh: '今天是國定假日，學校放假。' } },
  { id: 'valentine', rule: { month: 2, day: 14 }, kind: 'event', name: 'バレンタインデー', kana: 'バレンタインデー', zh: '情人節',
    note: '在日本主要是女生送巧克力。送喜歡的人叫「本命チョコ」，送同事的人情巧克力叫「義理チョコ」，送朋友叫「友チョコ」。',
    words: [{ ja: '義理チョコ', kana: 'ぎりチョコ', zh: '人情巧克力' }, { ja: '本命', kana: 'ほんめい', zh: '真正喜歡的對象' }],
    ex: { ja: 'これは義理チョコだからね。', zh: '這是人情巧克力喔。' } },
  { id: 'tenno', rule: { month: 2, day: 23 }, kind: 'holiday', name: '天皇誕生日', kana: 'てんのうたんじょうび', zh: '天皇生日',
    note: '跟著在位的天皇變，現在是 2 月 23 日。這天皇居會開放民眾進去祝賀。',
    words: [{ ja: '天皇', kana: 'てんのう', zh: '天皇' }, { ja: '誕生日', kana: 'たんじょうび', zh: '生日' }],
    ex: { ja: '2月23日は天皇誕生日で休みです。', zh: '2 月 23 日是天皇生日，放假。' } },
  { id: 'hinamatsuri', rule: { month: 3, day: 3 }, kind: 'event', name: 'ひな祭り', kana: 'ひなまつり', zh: '女兒節',
    note: '有女兒的家庭擺出雛人形，祈求女孩健康長大，吃散壽司和蛤蜊湯。人偶擺太久據說會晚婚，所以過完節要趕快收。',
    words: [{ ja: 'ひな人形', kana: 'ひなにんぎょう', zh: '雛人形（女兒節人偶）' }, { ja: 'ちらし寿司', kana: 'ちらしずし', zh: '散壽司' }],
    ex: { ja: '今年もひな人形を飾りました。', zh: '今年也擺了雛人形。' } },
  { id: 'whiteday', rule: { month: 3, day: 14 }, kind: 'event', name: 'ホワイトデー', kana: 'ホワイトデー', zh: '白色情人節',
    note: '收到情人節巧克力的男生回禮的日子。「三倍返し」是開玩笑說回禮要是收到的三倍。',
    words: [{ ja: 'お返し', kana: 'おかえし', zh: '回禮' }, { ja: '三倍返し', kana: 'さんばいがえし', zh: '三倍奉還' }],
    ex: { ja: 'ホワイトデーのお返し、何にしよう。', zh: '白色情人節的回禮要送什麼好呢。' } },
  { id: 'showa', rule: { month: 4, day: 29 }, kind: 'holiday', name: '昭和の日', kana: 'しょうわのひ', zh: '昭和之日・黃金週開始',
    note: '原本是昭和天皇的生日。從這天到 5 月 5 日假日很多，合起來叫黃金週，到處都是人。',
    words: [{ ja: 'ゴールデンウィーク', kana: 'ゴールデンウィーク', zh: '黃金週' }, { ja: '渋滞', kana: 'じゅうたい', zh: '塞車' }],
    ex: { ja: 'ゴールデンウィークはどこも混んでいます。', zh: '黃金週到哪裡都很擠。' } },
  { id: 'kenpo', rule: { month: 5, day: 3 }, kind: 'holiday', name: '憲法記念日', kana: 'けんぽうきねんび', zh: '憲法紀念日',
    note: '黃金週的連假中段。很多在外地工作的人趁這幾天回老家，日文叫帰省。',
    words: [{ ja: '憲法', kana: 'けんぽう', zh: '憲法' }, { ja: '帰省', kana: 'きせい', zh: '返鄉' }],
    ex: { ja: '連休は実家に帰省します。', zh: '連假要回老家。' } },
  { id: 'midori', rule: { month: 5, day: 4 }, kind: 'holiday', name: 'みどりの日', kana: 'みどりのひ', zh: '綠之日',
    note: '親近自然的日子。這天很多公園、植物園免費開放。',
    words: [{ ja: '自然', kana: 'しぜん', zh: '自然' }, { ja: '公園', kana: 'こうえん', zh: '公園' }],
    ex: { ja: '天気がいいから公園でピクニックしよう。', zh: '天氣很好，去公園野餐吧。' } },
  { id: 'kodomo', rule: { month: 5, day: 5 }, kind: 'holiday', name: 'こどもの日', kana: 'こどものひ', zh: '兒童節',
    note: '原本是男孩的節日（端午）。家裡掛鯉魚旗、吃柏餅，祝孩子健康長大。',
    words: [{ ja: '鯉のぼり', kana: 'こいのぼり', zh: '鯉魚旗' }, { ja: '柏餅', kana: 'かしわもち', zh: '柏葉麻糬' }],
    ex: { ja: '庭に鯉のぼりを飾りました。', zh: '在院子掛了鯉魚旗。' } },
  { id: 'umi', rule: { month: 7, nth: [3, 1] }, kind: 'holiday', name: '海の日', kana: 'うみのひ', zh: '海之日（七月第三個星期一）',
    note: '感謝海洋的日子，大約也是暑假開始、海水浴場開放的時候。',
    words: [{ ja: '海水浴', kana: 'かいすいよく', zh: '去海邊玩水' }, { ja: '日焼け', kana: 'ひやけ', zh: '曬黑、曬傷' }],
    ex: { ja: '日焼け止めを忘れないでね。', zh: '別忘了擦防曬喔。' } },
  { id: 'tanabata', rule: { month: 7, day: 7 }, kind: 'event', name: '七夕', kana: 'たなばた', zh: '七夕',
    note: '日本大多照新曆過。把願望寫在長條紙「短冊」上，綁在竹子上。不是情人節，比較像許願的日子。',
    words: [{ ja: '短冊', kana: 'たんざく', zh: '寫願望的長條紙' }, { ja: '願い事', kana: 'ねがいごと', zh: '願望' }],
    ex: { ja: '短冊に願い事を書きました。', zh: '在短冊上寫了願望。' } },
  { id: 'yama', rule: { month: 8, day: 11 }, kind: 'holiday', name: '山の日', kana: 'やまのひ', zh: '山之日',
    note: '最新的國定假日（2016 年起）。夏天正是登富士山的季節，山屋要提早訂。',
    words: [{ ja: '登山', kana: 'とざん', zh: '登山' }, { ja: '山小屋', kana: 'やまごや', zh: '山屋' }],
    ex: { ja: '夏休みに富士山に登りたいです。', zh: '暑假想去爬富士山。' } },
  { id: 'obon', rule: { month: 8, day: 13 }, kind: 'event', name: 'お盆', kana: 'おぼん', zh: '盂蘭盆節（8/13〜16 左右）',
    note: '迎接祖先回家的日子，不是國定假日，但很多公司都放假，返鄉車潮很誇張。晚上有大家圍著跳的盆舞。',
    words: [{ ja: '盆踊り', kana: 'ぼんおどり', zh: '盆舞' }, { ja: '帰省ラッシュ', kana: 'きせいラッシュ', zh: '返鄉車潮' }],
    ex: { ja: 'お盆休みはいつからですか。', zh: '盂蘭盆假期從什麼時候開始？' } },
  { id: 'keiro', rule: { month: 9, nth: [3, 1] }, kind: 'holiday', name: '敬老の日', kana: 'けいろうのひ', zh: '敬老節（九月第三個星期一）',
    note: '孫子給爺爺奶奶送禮、打電話的日子。日本的百歲人瑞已經超過九萬人。',
    words: [{ ja: '長生き', kana: 'ながいき', zh: '長壽' }, { ja: 'おばあちゃん', kana: 'おばあちゃん', zh: '奶奶、外婆' }],
    ex: { ja: 'いつまでも長生きしてね。', zh: '要一直長命百歲喔。' } },
  { id: 'sports', rule: { month: 10, nth: [2, 1] }, kind: 'holiday', name: 'スポーツの日', kana: 'スポーツのひ', zh: '運動之日（十月第二個星期一）',
    note: '以前叫「体育の日」，紀念 1964 年東京奧運開幕。秋天也是學校辦運動會的季節。',
    words: [{ ja: '運動会', kana: 'うんどうかい', zh: '運動會' }, { ja: 'スポーツの秋', kana: 'スポーツのあき', zh: '運動之秋' }],
    ex: { ja: '週末は子どもの運動会です。', zh: '週末是小孩的運動會。' } },
  { id: 'halloween', rule: { month: 10, day: 31 }, kind: 'event', name: 'ハロウィン', kana: 'ハロウィン', zh: '萬聖節',
    note: '在日本主要是年輕人變裝上街。最熱鬧的澀谷這幾年反而開始限制路上喝酒、勸大家別去。',
    words: [{ ja: '仮装', kana: 'かそう', zh: '變裝' }, { ja: 'お菓子', kana: 'おかし', zh: '零食、糖果' }],
    ex: { ja: '今年は何の仮装をする？', zh: '今年要扮什麼？' } },
  { id: 'bunka', rule: { month: 11, day: 3 }, kind: 'holiday', name: '文化の日', kana: 'ぶんかのひ', zh: '文化之日',
    note: '據說這天特別容易放晴。學校在這前後辦文化祭，美術館、博物館也常常免費開放。',
    words: [{ ja: '文化祭', kana: 'ぶんかさい', zh: '學校的文化祭、園遊會' }, { ja: '読書の秋', kana: 'どくしょのあき', zh: '讀書之秋' }],
    ex: { ja: '高校の文化祭に行ってきました。', zh: '去了高中的文化祭。' } },
  { id: 'shichigosan', rule: { month: 11, day: 15 }, kind: 'event', name: '七五三', kana: 'しちごさん', zh: '三歲、五歲、七歲的祝賀',
    note: '小孩穿和服去神社參拜，慶祝平安長大，拿細長的紅白「千歲飴」，祝福長命。',
    words: [{ ja: '千歳飴', kana: 'ちとせあめ', zh: '千歲飴（細長的祝賀糖）' }, { ja: '着物', kana: 'きもの', zh: '和服' }],
    ex: { ja: '七五三で神社にお参りしました。', zh: '七五三去神社參拜了。' } },
  { id: 'kinro', rule: { month: 11, day: 23 }, kind: 'holiday', name: '勤労感謝の日', kana: 'きんろうかんしゃのひ', zh: '勤勞感謝日',
    note: '感謝工作、感謝彼此辛勞的日子。最常用的一句就是「お疲れさまです」。',
    words: [{ ja: '勤労', kana: 'きんろう', zh: '勤勞、工作' }, { ja: '感謝', kana: 'かんしゃ', zh: '感謝' }],
    ex: { ja: 'いつもお疲れさまです。', zh: '一直以來辛苦了。' } },
  { id: 'christmas', rule: { month: 12, day: 25 }, kind: 'event', name: 'クリスマス', kana: 'クリスマス', zh: '聖誕節',
    note: '在日本不是家人團聚的日子，比較像情人節。平安夜吃炸雞、草莓鮮奶油蛋糕，街上到處都是燈飾。',
    words: [{ ja: 'イルミネーション', kana: 'イルミネーション', zh: '燈飾' }, { ja: 'クリスマスイブ', kana: 'クリスマスイブ', zh: '平安夜' }],
    ex: { ja: 'イルミネーションを見に行こうよ。', zh: '去看燈飾吧。' } },
  { id: 'omisoka', rule: { month: 12, day: 31 }, kind: 'event', name: '大晦日', kana: 'おおみそか', zh: '除夕',
    note: '吃跨年蕎麥麵（年越しそば），半夜寺廟敲 108 下除夜之鐘。年底道別的固定說法是「よいお年を」。',
    words: [{ ja: '年越しそば', kana: 'としこしそば', zh: '跨年蕎麥麵' }, { ja: '除夜の鐘', kana: 'じょやのかね', zh: '除夕夜的鐘聲' }],
    ex: { ja: '今年もお世話になりました。よいお年を。', zh: '今年承蒙照顧了，祝你有個好年。' } },
];

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** 21 世紀的節氣日（壽星公式）。小寒、大寒、立春、雨水用前一年的閏年數 */
function sekkiDay(y: number, s: (typeof SEKKI)[number]) {
  // 春分、秋分是國定假日，要和日本實際放假的那天一致，改用日本常用的近似式
  if (s.id === 'shunbun') return Math.floor(20.8431 + 0.242194 * (y - 1980)) - Math.floor((y - 1980) / 4);
  if (s.id === 'shubun') return Math.floor(23.2488 + 0.242194 * (y - 1980)) - Math.floor((y - 1980) / 4);
  const yy = y % 100;
  const leap = s.month <= 2 ? Math.floor((yy - 1) / 4) : Math.floor(yy / 4);
  return Math.floor(yy * 0.2422 + s.c) - leap;
}

/** 某月第 n 個星期 w 是幾號 */
function nthWeekday(y: number, m: number, n: number, w: number) {
  const first = new Date(y, m - 1, 1).getDay();
  return 1 + ((w - first + 7) % 7) + (n - 1) * 7;
}

export type SeasonDay = { date: string; entry: SeasonEntry };

function yearCalendar(y: number): SeasonDay[] {
  const out: SeasonDay[] = SEKKI.map(s => ({ date: ymd(y, s.month, sekkiDay(y, s)), entry: s }));
  const risshun = sekkiDay(y, SEKKI.find(s => s.id === 'risshun')!);
  for (const e of DAYS) {
    const r = e.rule;
    const d = r.before === 'risshun' ? risshun - 1 : r.nth ? nthWeekday(y, r.month, r.nth[0], r.nth[1]) : r.day!;
    out.push({ date: ymd(y, r.month, d), entry: e });
  }
  return out;
}

const cache = new Map<number, SeasonDay[]>();
/** 前後各帶一年：十二月要看得到一月的元日，一月要找得到去年十二月開始的冬至 */
function calendarAround(y: number) {
  if (!cache.has(y)) {
    cache.set(y, [...yearCalendar(y - 1), ...yearCalendar(y), ...yearCalendar(y + 1)].sort((a, b) => a.date.localeCompare(b.date)));
  }
  return cache.get(y)!;
}

const dayMs = (s: string) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const daysBetween = (from: string, to: string) => Math.round((dayMs(to) - dayMs(from)) / 86400000);

export type SeasonToday = {
  /** 今天就是那一天的節日、祝日（節氣交節那天也算） */
  today: SeasonDay[];
  /** 現在所在的節氣（最近一個已經開始的） */
  sekki: SeasonDay;
  /** 接下來的，不含今天，最多 days 天內 */
  upcoming: SeasonDay[];
};

export function seasonFor(day = dayString(), days = 60): SeasonToday {
  const cal = calendarAround(Number(day.slice(0, 4)));
  const sekki = [...cal].reverse().find(d => d.entry.kind === 'sekki' && d.date <= day)!;
  return {
    today: cal.filter(d => d.date === day),
    sekki,
    upcoming: cal.filter(d => d.date > day && daysBetween(day, d.date) <= days),
  };
}

/**
 * 現在這個節氣走到第幾天、一共幾天、下一個節氣是什麼。
 * 節氣是一段時間不是一天，用「第 9 天／15」講比只寫開始日更像在翻日曆。
 */
export function sekkiProgress(s: SeasonToday, day = dayString()) {
  const next = s.upcoming.find(d => d.entry.kind === 'sekki');
  if (!next) return null;
  return { n: daysBetween(s.sekki.date, day) + 1, total: daysBetween(s.sekki.date, next.date), next };
}

/** 是不是放假的那種日子：日曆上要印紅字 */
export const isHolidayEntry = (e: SeasonEntry) => e.kind === 'holiday' || !!e.holiday;

/** 首頁卡要講的那一則：今天有節日就講節日，沒有就講現在的節氣 */
export function seasonHeadline(s: SeasonToday): SeasonDay {
  return s.today.find(d => d.entry.kind !== 'sekki') ?? s.today[0] ?? s.sekki;
}

/** 用名稱找回那一則（ゆい的節令問候點開時，靠訊息裡的名稱認出要給哪組提示） */
export const seasonEntryByName = (name: string): SeasonEntry | undefined =>
  [...SEKKI, ...DAYS].find(e => e.name === name);

/** 名稱的字級：日曆頁旁邊只剩一半寬，八個字的「バレンタインデー」用標題字級會被截掉 */
export const nameSize = (name: string, base: number) => (name.length <= 4 ? base : name.length <= 6 ? Math.round(base * 0.75) : Math.round(base * 0.6));

export const mdLabel = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

/**
 * ゆい在那天的每日問候裡問的一句（inbox.ts 的 yuiSeasonFor）。
 * **一律用「〜ことある？」收尾**：回覆提示共用「有／第一次聽到」一組，不用每則各寫一套；
 * 而且「有沒有過」是初學者答得出來的問題，「你覺得冬至怎麼樣」不是。
 * key 是 SeasonEntry 的 id，新增節令要一起補（漏了的那天就照舊用一般問候，不會壞）。
 */
export const yuiAsk: Record<string, [string, string]> = {
  shokan: ['寒中見舞い、書いたことある？', '你寫過寒中見舞い嗎？'],
  daikan: ['寒い時期にお酒や味噌を作るって話、聞いたことある？', '你聽說過日本會在最冷的時候釀酒、做味噌嗎？'],
  risshun: ['「春一番」って言葉、聞いたことある？', '你聽過「春一番」這個詞嗎？'],
  usui: ['「三寒四温」って言葉、聞いたことある？', '你聽過「三寒四溫」這個詞嗎？'],
  keichitsu: ['「啓蟄」って言葉、見たことある？', '你看過「啓蟄」這個詞嗎？'],
  shunbun: ['ぼたもち、食べたことある？', '你吃過牡丹餅嗎？'],
  seimei: ['日本でお花見、したことある？', '你在日本賞過櫻嗎？'],
  kokuu: ['春雨（はるさめ）、食べたことある？', '你吃過春雨（冬粉）嗎？'],
  rikka: ['日本の新茶、飲んだことある？', '你喝過日本的新茶嗎？'],
  shoman: ['田植え、見たことある？', '你看過插秧嗎？'],
  boshu: ['紫陽花で有名なお寺、行ったことある？', '你去過以繡球花出名的寺廟嗎？'],
  geshi: ['日本の梅雨、経験したことある？', '你經歷過日本的梅雨季嗎？'],
  shosho: ['暑中見舞い、もらったことある？', '你收過暑中見舞い嗎？'],
  taisho: ['日本のうなぎ、食べたことある？', '你吃過日本的鰻魚嗎？'],
  risshu: ['「残暑見舞い」って、聞いたことある？', '你聽過「殘暑見舞い」嗎？'],
  shosho2: ['日本で台風にあったこと、ある？', '你在日本遇過颱風嗎？'],
  hakuro: ['「露」と「梅雨」が同じ読み方だって、聞いたことある？', '你知道「露」和「梅雨」念法一樣嗎？'],
  shubun: ['おはぎ、食べたことある？', '你吃過萩餅嗎？'],
  kanro: ['日本の紅葉、見たことある？', '你看過日本的紅葉嗎？'],
  soko: ['紅葉狩り、行ったことある？', '你去賞過楓嗎？'],
  ritto: ['こたつ、入ったことある？', '你窩過暖桌嗎？'],
  shosetsu: ['日本で雪、見たことある？', '你在日本看過雪嗎？'],
  taisetsu: ['忘年会、行ったことある？', '你參加過忘年會嗎？'],
  toji: ['ゆず湯、入ったことある？', '你泡過柚子澡嗎？'],
  ganjitsu: ['初詣、行ったことある？', '你去過新年參拜嗎？'],
  seijin: ['振袖、見たことある？', '你看過振袖嗎？'],
  setsubun: ['恵方巻、食べたことある？', '你吃過惠方卷嗎？'],
  kenkoku: ['日本の連休に旅行したこと、ある？', '你在日本的連假去旅行過嗎？'],
  valentine: ['義理チョコ、もらったことある？', '你收過人情巧克力嗎？'],
  tenno: ['皇居、行ったことある？', '你去過皇居嗎？'],
  hinamatsuri: ['ひな人形、見たことある？', '你看過雛人形嗎？'],
  whiteday: ['ホワイトデーのお返し、したことある？', '你在白色情人節回過禮嗎？'],
  showa: ['ゴールデンウィークに日本へ行ったこと、ある？', '你在黃金週去過日本嗎？'],
  kenpo: ['連休に帰省したこと、ある？', '你在連假回過老家嗎？'],
  midori: ['日本の公園でピクニックしたこと、ある？', '你在日本的公園野餐過嗎？'],
  kodomo: ['鯉のぼり、見たことある？', '你看過鯉魚旗嗎？'],
  umi: ['日本の海、行ったことある？', '你去過日本的海邊嗎？'],
  tanabata: ['短冊に願い事、書いたことある？', '你在短冊上寫過願望嗎？'],
  yama: ['富士山、登ったことある？', '你爬過富士山嗎？'],
  obon: ['盆踊り、踊ったことある？', '你跳過盆舞嗎？'],
  keiro: ['おじいちゃんやおばあちゃんに、プレゼントしたことある？', '你送過禮物給爺爺奶奶嗎？'],
  sports: ['日本の運動会、見たことある？', '你看過日本的運動會嗎？'],
  halloween: ['仮装したこと、ある？', '你變裝過嗎？'],
  bunka: ['日本の文化祭、行ったことある？', '你去過日本的文化祭嗎？'],
  shichigosan: ['千歳飴、食べたことある？', '你吃過千歲飴嗎？'],
  kinro: ['「お疲れさまです」、使ったことある？', '你用過「お疲れさまです」嗎？'],
  christmas: ['日本のイルミネーション、見たことある？', '你看過日本的燈飾嗎？'],
  omisoka: ['年越しそば、食べたことある？', '你吃過跨年蕎麥麵嗎？'],
};
