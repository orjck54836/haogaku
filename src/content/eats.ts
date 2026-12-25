/**
 * 日本美食（HOT PEPPER）的地區、菜系、進店小抄。
 *
 * 寫小抄的三條規則：
 * 1. **一句只看店家資料裡確定的事**決定要不要出現（有優惠券才給「クーポン」那句），
 *    不叫 AI：每家店的小抄都是同一套模板拼出來的，零成本、每次一樣、不會講錯。
 * 2. 句子要是**秀給店員看也通**的完整句，不是片語——不會日文的人會把手機直接轉過去。
 * 3. 語氣一律です／ます，客人對店員不需要更客氣，也不能更隨便。
 * 4. 讀音（kana）只把漢字換成平假名，外來語照原樣留片假名：「めにゅー」反而認不出是 menu。
 */
import type { HpShop } from '../lib/hotpepper';

/** 區域是 HOT PEPPER 的中區域代碼（middle_area），台灣旅客最常去的幾區 */
export type EatArea = { code: string; zh: string; ja: string; city: string };
export const EAT_AREAS: EatArea[] = [
  { code: 'Y055', zh: '新宿', ja: '新宿', city: '東京' },
  { code: 'Y030', zh: '澀谷', ja: '渋谷', city: '東京' },
  { code: 'Y005', zh: '銀座・築地', ja: '銀座', city: '東京' },
  { code: 'Y015', zh: '上野・淺草', ja: '上野・浅草', city: '東京' },
  { code: 'Y050', zh: '池袋', ja: '池袋', city: '東京' },
  { code: 'Y020', zh: '秋葉原・神田', ja: '秋葉原', city: '東京' },
  { code: 'Y045', zh: '六本木・赤坂', ja: '六本木', city: '東京' },
  { code: 'Y135', zh: '橫濱', ja: '横浜', city: '神奈川' },
  { code: 'Y315', zh: '難波・心齋橋', ja: 'なんば', city: '大阪' },
  { code: 'Y300', zh: '梅田', ja: '梅田', city: '大阪' },
  { code: 'Y432', zh: '河原町', ja: '河原町', city: '京都' },
  { code: 'Y433', zh: '祇園', ja: '祇園', city: '京都' },
  { code: 'Y435', zh: '京都車站', ja: '京都駅', city: '京都' },
  { code: 'Y370', zh: '神戶', ja: '神戸', city: '兵庫' },
  { code: 'Y200', zh: '名古屋車站', ja: '名古屋', city: '愛知' },
  { code: 'Y700', zh: '博多', ja: '博多', city: '福岡' },
  { code: 'Y706', zh: '天神', ja: '天神', city: '福岡' },
  { code: 'Y505', zh: '札幌', ja: '札幌', city: '北海道' },
  { code: 'Y500', zh: '薄野', ja: 'すすきの', city: '北海道' },
  { code: 'Y841', zh: '金澤', ja: '金沢', city: '石川' },
  { code: 'Y600', zh: '廣島', ja: '広島', city: '廣島' },
  { code: 'Y550', zh: '仙台', ja: '仙台', city: '宮城' },
  { code: 'Y961', zh: '那霸', ja: '那覇', city: '沖繩' },
];
export const areaByCode = (code: string) => EAT_AREAS.find(a => a.code === code);

export type EatGenre = { code: string; zh: string };
/** '' 是全部。順序照台灣旅客會想吃的排，不照 HOT PEPPER 的代碼 */
export const EAT_GENRES: EatGenre[] = [
  { code: '', zh: '全部' },
  { code: 'G001', zh: '居酒屋' },
  { code: 'G013', zh: '拉麵' },
  { code: 'G008', zh: '燒肉' },
  { code: 'G004', zh: '和食' },
  { code: 'G016', zh: '大阪燒' },
  { code: 'G014', zh: '咖啡甜點' },
  { code: 'G005', zh: '洋食' },
  { code: 'G006', zh: '義法料理' },
  { code: 'G002', zh: '餐酒館' },
  { code: 'G012', zh: '酒吧' },
];

/** 主題 → 菜系：上完拉麵課就直接列拉麵店。餐廳點餐那堂不限菜系 */
export const TOPIC_GENRE: Record<string, string> = { restaurant: '', izakaya: 'G001', ramen: 'G013', cafe: 'G014' };

export type EatFilter = 'coupon' | 'card' | 'nonSmoking' | 'english' | 'freeDrink' | 'lunch';
export const EAT_FILTERS: { key: EatFilter; zh: string }[] = [
  { key: 'coupon', zh: '有優惠券' },
  { key: 'nonSmoking', zh: '有禁菸席' },
  { key: 'card', zh: '可刷卡' },
  { key: 'english', zh: '英文菜單' },
  { key: 'freeDrink', zh: '喝到飽' },
  { key: 'lunch', zh: '有午餐' },
];

/**
 * 日圓換台幣只用來給「大概多少」的感覺，畫面一律寫「約」。
 * 匯率變了改這一個數字就好（2026-12 抓 0.21）
 */
export const JPY_TWD = 0.21;
export function budgetTwd(avg: string): string {
  // budget.average 是「2980円（…）」「3000円～4000円」這種自由文字，只抓第一個數字
  const m = avg.replace(/,/g, '').match(/(\d{3,6})\s*円/);
  if (!m) return '';
  const twd = Math.round((Number(m[1]) * JPY_TWD) / 10) * 10;
  return `約 NT$${twd.toLocaleString('en-US')}`;
}

export type Phrase = { ja: string; kana: string; zh: string; why?: string };

/** 這家店的進店小抄。順序就是進店之後會遇到的順序：人數 → 座位 → 優惠券 → 點餐 → 結帳 */
/** 人數的說法：一人／二人是訓讀，三人起是音讀，四人唸よにん不唸しにん */
export const PEOPLE: { n: number; ja: string; kana: string }[] = [
  { n: 1, ja: '一人', kana: 'ひとり' }, { n: 2, ja: '二人', kana: 'ふたり' }, { n: 3, ja: '三人', kana: 'さんにん' },
  { n: 4, ja: '四人', kana: 'よにん' }, { n: 5, ja: '五人', kana: 'ごにん' }, { n: 6, ja: '六人', kana: 'ろくにん' },
];

export function cheatSheet(shop: HpShop, people = 2): Phrase[] {
  const p = PEOPLE.find(x => x.n === people) ?? PEOPLE[1];
  const out: Phrase[] = [
    { ja: `${p.ja}です。予約していません。`, kana: `${p.kana}です。よやくしていません。`, zh: `${people} 位，沒有訂位。`, why: '進門店員會先問「何名様ですか」（幾位）' },
  ];
  // 全面禁煙的店問了是多餘的；分煙或沒有禁菸席的店才需要
  if (shop.smoke === 'some') out.push({ ja: '禁煙席をお願いします。', kana: 'きんえんせきをおねがいします。', zh: '麻煩給我禁菸座位。', why: '這家分吸菸區和禁菸區' });
  if (shop.smoke === 'none') out.push({ ja: 'タバコを吸わない席はありますか？', kana: 'タバコをすわないせきはありますか？', zh: '有不能抽菸的座位嗎？', why: '資料寫「沒有禁菸席」，可能整間都能抽菸' });
  if (shop.coupon) out.push({ ja: 'このクーポンを使いたいです。', kana: 'このクーポンをつかいたいです。', zh: '我想用這張優惠券。', why: '日本的優惠券多半要「入店時」出示，點餐前就要說' });
  if (shop.english) out.push({ ja: '英語のメニューはありますか？', kana: 'えいごのメニューはありますか？', zh: '有英文菜單嗎？', why: '這家有英文菜單，但常常要開口要' });
  if (shop.freeDrink) out.push({ ja: '飲み放題は何分ですか？', kana: 'のみほうだいはなんぷんですか？', zh: '喝到飽是幾分鐘？', why: '喝到飽通常有時間限制，也常要整桌一起點' });
  out.push({ ja: 'おすすめは何ですか？', kana: 'おすすめはなんですか？', zh: '推薦什麼？' });
  // 刷卡：資料寫可刷卡的，結帳時直接講；寫不能刷的，進門前就要問
  out.push(shop.card
    ? { ja: 'カードでお願いします。', kana: 'カードでおねがいします。', zh: '我要刷卡。' }
    : { ja: 'カードは使えますか？', kana: 'カードはつかえますか？', zh: '可以刷卡嗎？', why: '資料寫不能刷卡，最好先問再坐下' });
  out.push({ ja: 'お会計をお願いします。', kana: 'おかいけいをおねがいします。', zh: '麻煩結帳。' });
  return out;
}

/** 台灣人進這類店之前該知道的事。只寫確定的慣例，寫錯了比不寫糟 */
export function shopNotes(shop: HpShop): string[] {
  const n: string[] = [];
  // 資料裡寫了金額就講這家的數字，沒寫才講行情
  const seat = seatChargeOf(shop);
  if (seat) n.push(`這家寫明「${seat.label}」${seat.yen} 円（${twdOf(seat.yen)}），每人入座就會收，是座位小菜錢，不是點錯。`);
  else if (shop.genreCode === 'G001' || shop.genreCode === 'G002') n.push('居酒屋入座多半會先上一小碟「お通し」，收 300〜500 円的座位費，是慣例，不是點錯。');
  if (shop.genreCode === 'G013') n.push('很多拉麵店要先在門口的食券機買券，再把券交給店員。');
  if (shop.smoke === 'none') n.push('資料寫「沒有禁菸席」：店裡可能可以抽菸，介意的話進門前先問。');
  if (shop.freeDrink) n.push('喝到飽（飲み放題）通常是 90〜120 分鐘，很多店要整桌的人一起點。');
  return n;
}

/**
 * 特集（HOT PEPPER special API 有 90 種），挑台灣旅客用得到的。宴會、婚宴、接待這類本地人才用的不收。
 * 代碼是 HOT PEPPER 的，漏斗事件會帶著，不要改
 */
export const EAT_SPECIALS: { code: string; zh: string }[] = [
  { code: '', zh: '不限' },
  { code: 'LZ0044', zh: '一個人也歡迎' },
  { code: 'LT0090', zh: '單點也能喝到飽' },
  { code: 'LT0089', zh: '有吃到飽方案' },
  { code: 'LT0086', zh: '2000円台含喝到飽套餐' },
  { code: 'LT0087', zh: '3000円台含喝到飽套餐' },
  { code: 'LU0015', zh: '3000円以下的套餐' },
  { code: 'LZ0029', zh: '絕品拉麵' },
  { code: 'LU0055', zh: '烤雞串・地雞' },
  { code: 'LU0056', zh: '海鮮好吃' },
  { code: 'LU0054', zh: '想吃好肉' },
  { code: 'LU0053', zh: '鄉土料理・當地菜' },
  { code: 'LU0063', zh: '河豚・螃蟹・牡蠣' },
  { code: 'LU0062', zh: '火鍋' },
  { code: 'LU0058', zh: '招牌菜' },
  { code: 'LU0018', zh: '燒酎・日本酒很多' },
  { code: 'LY0088', zh: '午餐' },
  { code: 'LZ0006', zh: '500 円午餐' },
  { code: 'LZ0047', zh: '白天就能喝' },
  { code: 'LZ0028', zh: 'Happy Hour' },
  { code: 'LU0024', zh: '開到深夜' },
  { code: 'LZ0045', zh: '完全包廂' },
  { code: 'LU0030', zh: '情侶座・兩人包廂' },
  { code: 'LU0031', zh: '看夜景' },
  { code: 'LY0093', zh: '歡迎帶小孩' },
  { code: 'LU0019', zh: '生日・紀念日服務' },
  { code: 'LZ0027', zh: '適合拍照打卡' },
];

type FacState = 'yes' | 'no' | 'part' | 'unknown';
/**
 * 設備欄位的中文。HOT PEPPER 的值是固定的幾種日文（あり／なし、利用可、貸切可、お子様連れ歓迎…），
 * 照表翻，不叫 AI。`vals` 是這一欄特有的值；沒列到的走 GENERIC，再沒有就原文照放
 */
const GENERIC: Record<string, [FacState, string]> = {
  あり: ['yes', '有'], なし: ['no', '沒有'], 利用可: ['yes', '可以'], 利用不可: ['no', '不行'],
  可: ['yes', '可以'], 不可: ['no', '不行'], 未確認: ['unknown', '未確認'],
  営業している: ['yes', '有'], 営業していない: ['no', '沒有'],
};
export const FACILITIES: { key: string; zh: string; icon: string; vals?: Record<string, [FacState, string]> }[] = [
  { key: 'non_smoking', zh: '吸菸', icon: 'leaf-outline', vals: { 全面禁煙: ['yes', '全面禁菸'], 一部禁煙: ['part', '分吸菸區和禁菸區'], 禁煙席なし: ['no', '沒有禁菸席（可能整間都能抽）'] } },
  { key: 'card', zh: '刷卡', icon: 'card-outline' },
  { key: 'english', zh: '英文菜單', icon: 'language-outline' },
  { key: 'course', zh: '套餐方案', icon: 'restaurant-outline' },
  { key: 'free_drink', zh: '喝到飽', icon: 'beer-outline' },
  { key: 'free_food', zh: '吃到飽', icon: 'fast-food-outline' },
  { key: 'private_room', zh: '包廂', icon: 'home-outline' },
  { key: 'horigotatsu', zh: '下嵌式座位（腳可以放下去）', icon: 'grid-outline' },
  { key: 'tatami', zh: '榻榻米座位（要脫鞋）', icon: 'grid-outline' },
  { key: 'charter', zh: '包場', icon: 'people-outline', vals: { 貸切可: ['yes', '可以'], 貸切不可: ['no', '不行'] } },
  { key: 'lunch', zh: '午餐', icon: 'sunny-outline' },
  { key: 'midnight', zh: '晚上 11 點後還有營業', icon: 'moon-outline' },
  { key: 'child', zh: '帶小孩', icon: 'happy-outline', vals: { お子様連れ歓迎: ['yes', '歡迎'], お子様連れOK: ['yes', '可以'], お子様連れ不可: ['no', '不行'] } },
  { key: 'wifi', zh: 'Wi-Fi', icon: 'wifi-outline' },
  { key: 'barrier_free', zh: '無障礙設施', icon: 'accessibility-outline' },
  { key: 'parking', zh: '停車場', icon: 'car-outline' },
  { key: 'pet', zh: '帶寵物', icon: 'paw-outline' },
  { key: 'tv', zh: '電視・投影', icon: 'tv-outline' },
  { key: 'karaoke', zh: '卡拉 OK', icon: 'mic-outline' },
  { key: 'show', zh: '現場表演', icon: 'musical-notes-outline' },
  { key: 'band', zh: '可以樂團演奏', icon: 'musical-notes-outline' },
];

export type FacRow = { key: string; zh: string; icon: string; state: FacState; value: string; note: string };

/**
 * 店家的設備一覽。原文常是「あり ：和風個室で楽しむ本格炭火焼き鳥」——冒號後面是店家填的補充，
 * 但很多店把同一句宣傳詞貼滿每一格，所以**同一句出現三次以上、或和主打那句一樣的就不顯示**
 */
export function facilitiesOf(shop: HpShop): FacRow[] {
  const fac = shop.fac ?? {};
  const split = (v: string): [string, string] => {
    const m = v.match(/^(\S+?)\s*[：:]\s*(.*)$/);
    return m ? [m[1], m[2].trim()] : [v.split(/\s/)[0], ''];
  };
  const notes = Object.values(fac).map(v => split(v)[1]).filter(Boolean);
  const spam = (n: string) => !n || notes.filter(x => x === n).length >= 3 || n === shop.catch || n === shop.shopCatch;
  return FACILITIES.filter(f => fac[f.key]).map(f => {
    const [head, note] = split(fac[f.key]);
    const [state, value] = f.vals?.[head] ?? GENERIC[head] ?? (['unknown', head] as [FacState, string]);
    return { key: f.key, zh: f.zh, icon: f.icon, state, value, note: spam(note) ? '' : note };
  });
}

/**
 * 從預算備註挑出「お通し／席料」的金額。台灣人最常在帳單上看不懂的就是這一筆，
 * 資料裡有寫的店（例「※付出し/330円」）直接講清楚
 */
export function seatChargeOf(shop: HpShop): { label: string; yen: number } | null {
  const text = `${shop.budgetMemo ?? ''} ${shop.otherMemo ?? ''}`.replace(/,/g, '');
  const m = text.match(/(お通し|付出し|付け出し|突き出し|チャージ|席料)[^0-9]{0,12}(\d{3,5})\s*円/);
  return m ? { label: m[1], yen: Number(m[2]) } : null;
}
export const twdOf = (yen: number) => `約 NT$${(Math.round((yen * JPY_TWD) / 10) * 10).toLocaleString('en-US')}`;

/**
 * 台灣旅客評價的標籤。角度是「對看不懂日文的台灣人友不友善」，Google 和 HOT PEPPER 都不會這樣分。
 * key 和後端 functions/src/hotpepper.ts 的 REVIEW_TAGS 一樣，**發出去就不要改**（彙總是照 key 算的）
 */
export const REVIEW_TAGS: { key: string; zh: string; good: boolean }[] = [
  { key: 'patient', zh: '店員很有耐心', good: true },
  { key: 'menu', zh: '菜單看得懂（有圖或英文）', good: true },
  { key: 'solo', zh: '一個人也自在', good: true },
  { key: 'english', zh: '店員會說英文或中文', good: true },
  { key: 'value', zh: '物超所值', good: true },
  { key: 'quick', zh: '不用等', good: true },
  { key: 'wait', zh: '要排很久', good: false },
  { key: 'otoshi', zh: '有收お通し', good: false },
  { key: 'smoke', zh: '店裡有人抽菸', good: false },
  { key: 'cash', zh: '只收現金', good: false },
  { key: 'hard', zh: '很難溝通', good: false },
];
export const tagZh = (key: string) => REVIEW_TAGS.find(t => t.key === key)?.zh ?? key;
export const REC_LABEL = { up: '推薦', ok: '普通', down: '不推' } as const;

/**
 * 預算篩選。HOT PEPPER 的 budget 參數一次最多兩個代碼，比的是店家的平均預算，所以每格剛好兩段。
 * code 和後端 hotpepper.ts 的 BUDGETS 一樣；台幣照 JPY_TWD 寫成整數，讓人不用自己換算
 */
export const EAT_BUDGETS: { code: string; zh: string }[] = [
  { code: '', zh: '不限' },
  { code: 'B009,B010', zh: '1000 円內（約 NT$210）' },
  { code: 'B011,B001', zh: '1000〜2000 円（NT$210〜420）' },
  { code: 'B002,B003', zh: '2000〜4000 円（NT$420〜840）' },
  { code: 'B008,B015', zh: '4000〜6000 円（NT$840〜1260）' },
  { code: 'B016,B017', zh: '6000〜8000 円（NT$1260〜1680）' },
];
