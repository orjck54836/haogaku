/**
 * 日本美食的「離車站多遠」：每個地區列幾個台灣旅客會在那裡下車的站，選了站再選半徑。
 *
 * - **不用定位**：定位要 expo-location（原生模組，要重新 build），而且人還在台灣排行程時根本沒有「我附近」。
 *   選站推 OTA 就能上。之後 build 補了定位，「我附近」也是一組座標＋半徑，後端不用改。
 * - **後端那份是 prebuild 複製過去的**（functions/package.json），只改 src 這份。
 *   後端只收站的 id、不收座標：和地區、菜系一樣只收代碼，不然就是一支任何人都能用的「座標查店」API。
 * - 座標取自 HeartRails Express（2026-12-20 查），多條路線同名的站取 JR 或主要那條的站體。
 *   半徑 300m 時差 100m 就差一個路口，新增站要查實際座標，不要估。
 * - **id 發出去就不要改**：快取 key 和漏斗事件都帶著它。
 */
export type EatStation = { id: string; area: string; zh: string; ja: string; lat: number; lng: number };

export const EAT_STATIONS: EatStation[] = [
  // 東京
  { id: 'shinjuku', area: 'Y055', zh: '新宿', ja: '新宿', lat: 35.68973, lng: 139.70046 },
  { id: 'shinjuku3', area: 'Y055', zh: '新宿三丁目', ja: '新宿三丁目', lat: 35.69085, lng: 139.70483 },
  { id: 'seibushinjuku', area: 'Y055', zh: '西武新宿', ja: '西武新宿', lat: 35.69625, lng: 139.70000 },
  { id: 'gyoenmae', area: 'Y055', zh: '新宿御苑前', ja: '新宿御苑前', lat: 35.68859, lng: 139.71069 },
  { id: 'shibuya', area: 'Y030', zh: '澀谷', ja: '渋谷', lat: 35.65887, lng: 139.70124 },
  { id: 'harajuku', area: 'Y030', zh: '原宿', ja: '原宿', lat: 35.67065, lng: 139.70259 },
  { id: 'omotesando', area: 'Y030', zh: '表參道', ja: '表参道', lat: 35.66525, lng: 139.71231 },
  { id: 'ebisu', area: 'Y030', zh: '惠比壽', ja: '恵比寿', lat: 35.64668, lng: 139.71007 },
  { id: 'ginza', area: 'Y005', zh: '銀座', ja: '銀座', lat: 35.67199, lng: 139.76397 },
  { id: 'yurakucho', area: 'Y005', zh: '有樂町', ja: '有楽町', lat: 35.67544, lng: 139.76381 },
  { id: 'higashiginza', area: 'Y005', zh: '東銀座', ja: '東銀座', lat: 35.66946, lng: 139.76725 },
  { id: 'tsukiji', area: 'Y005', zh: '築地', ja: '築地', lat: 35.66812, lng: 139.77260 },
  { id: 'ueno', area: 'Y015', zh: '上野', ja: '上野', lat: 35.71379, lng: 139.77704 },
  { id: 'okachimachi', area: 'Y015', zh: '御徒町', ja: '御徒町', lat: 35.70728, lng: 139.77473 },
  { id: 'asakusa', area: 'Y015', zh: '淺草', ja: '浅草', lat: 35.71073, lng: 139.79759 },
  { id: 'tawaramachi', area: 'Y015', zh: '田原町', ja: '田原町', lat: 35.70990, lng: 139.79090 },
  { id: 'ikebukuro', area: 'Y050', zh: '池袋', ja: '池袋', lat: 35.73026, lng: 139.71108 },
  { id: 'higashiikebukuro', area: 'Y050', zh: '東池袋', ja: '東池袋', lat: 35.72573, lng: 139.71955 },
  { id: 'akihabara', area: 'Y020', zh: '秋葉原', ja: '秋葉原', lat: 35.69862, lng: 139.77329 },
  { id: 'kanda', area: 'Y020', zh: '神田', ja: '神田', lat: 35.69117, lng: 139.77064 },
  { id: 'ochanomizu', area: 'Y020', zh: '御茶之水', ja: '御茶ノ水', lat: 35.69960, lng: 139.76495 },
  { id: 'roppongi', area: 'Y045', zh: '六本木', ja: '六本木', lat: 35.66284, lng: 139.73144 },
  { id: 'akasakamitsuke', area: 'Y045', zh: '赤坂見附', ja: '赤坂見附', lat: 35.67702, lng: 139.73705 },
  { id: 'akasaka', area: 'Y045', zh: '赤坂', ja: '赤坂', lat: 35.67323, lng: 139.73835 },
  { id: 'azabujuban', area: 'Y045', zh: '麻布十番', ja: '麻布十番', lat: 35.65468, lng: 139.73705 },
  // 神奈川
  { id: 'yokohama', area: 'Y135', zh: '橫濱', ja: '横浜', lat: 35.46619, lng: 139.62270 },
  { id: 'sakuragicho', area: 'Y135', zh: '櫻木町', ja: '桜木町', lat: 35.45111, lng: 139.63088 },
  { id: 'kannai', area: 'Y135', zh: '關內', ja: '関内', lat: 35.44334, lng: 139.63698 },
  { id: 'chinatown', area: 'Y135', zh: '元町・中華街', ja: '元町・中華街', lat: 35.44243, lng: 139.65045 },
  // 大阪
  { id: 'namba', area: 'Y315', zh: '難波', ja: 'なんば', lat: 34.66632, lng: 135.50028 },
  { id: 'shinsaibashi', area: 'Y315', zh: '心齋橋', ja: '心斎橋', lat: 34.67501, lng: 135.50033 },
  { id: 'nipponbashi', area: 'Y315', zh: '日本橋', ja: '日本橋', lat: 34.66715, lng: 135.50663 },
  { id: 'osaka', area: 'Y300', zh: '大阪', ja: '大阪', lat: 34.70240, lng: 135.49519 },
  { id: 'umeda', area: 'Y300', zh: '梅田', ja: '梅田', lat: 34.70376, lng: 135.49750 },
  { id: 'higashiumeda', area: 'Y300', zh: '東梅田', ja: '東梅田', lat: 34.70103, lng: 135.49969 },
  { id: 'kitashinchi', area: 'Y300', zh: '北新地', ja: '北新地', lat: 34.69832, lng: 135.49704 },
  // 京都
  { id: 'kawaramachi', area: 'Y432', zh: '京都河原町', ja: '京都河原町', lat: 35.00377, lng: 135.76946 },
  { id: 'karasuma', area: 'Y432', zh: '烏丸', ja: '烏丸', lat: 35.00366, lng: 135.75911 },
  { id: 'sanjo', area: 'Y432', zh: '三條', ja: '三条', lat: 35.00911, lng: 135.77227 },
  { id: 'shiyakusho', area: 'Y432', zh: '京都市役所前', ja: '京都市役所前', lat: 35.01100, lng: 135.76883 },
  { id: 'gionshijo', area: 'Y433', zh: '祇園四條', ja: '祇園四条', lat: 35.00369, lng: 135.77196 },
  { id: 'higashiyama', area: 'Y433', zh: '東山', ja: '東山', lat: 35.00943, lng: 135.78045 },
  { id: 'kyoto', area: 'Y435', zh: '京都', ja: '京都', lat: 34.98546, lng: 135.75775 },
  { id: 'gojo', area: 'Y435', zh: '五條', ja: '五条', lat: 34.99525, lng: 135.75969 },
  { id: 'shichijo', area: 'Y435', zh: '七條', ja: '七条', lat: 34.98932, lng: 135.76785 },
  // 兵庫
  { id: 'sannomiya', area: 'Y370', zh: '三宮', ja: '三ノ宮', lat: 34.69477, lng: 135.19506 },
  { id: 'motomachi', area: 'Y370', zh: '元町', ja: '元町', lat: 34.68960, lng: 135.18740 },
  { id: 'kobe', area: 'Y370', zh: '神戶', ja: '神戸', lat: 34.67945, lng: 135.17822 },
  { id: 'shinkobe', area: 'Y370', zh: '新神戶', ja: '新神戸', lat: 34.70642, lng: 135.19576 },
  // 愛知
  { id: 'nagoya', area: 'Y200', zh: '名古屋', ja: '名古屋', lat: 35.17069, lng: 136.88164 },
  { id: 'fushimi', area: 'Y200', zh: '伏見', ja: '伏見', lat: 35.16927, lng: 136.89743 },
  { id: 'sakae', area: 'Y200', zh: '榮', ja: '栄', lat: 35.16999, lng: 136.90803 },
  // 福岡
  { id: 'hakata', area: 'Y700', zh: '博多', ja: '博多', lat: 33.59000, lng: 130.42062 },
  { id: 'nakasu', area: 'Y700', zh: '中洲川端', ja: '中洲川端', lat: 33.59475, lng: 130.40642 },
  { id: 'gofukumachi', area: 'Y700', zh: '吳服町', ja: '呉服町', lat: 33.59829, lng: 130.40989 },
  { id: 'tenjin', area: 'Y706', zh: '天神', ja: '天神', lat: 33.59135, lng: 130.39906 },
  { id: 'tenjinminami', area: 'Y706', zh: '天神南', ja: '天神南', lat: 33.58820, lng: 130.40173 },
  { id: 'yakuin', area: 'Y706', zh: '藥院', ja: '薬院', lat: 33.58175, lng: 130.40188 },
  // 北海道
  { id: 'sapporo', area: 'Y505', zh: '札幌', ja: '札幌', lat: 43.06861, lng: 141.35077 },
  { id: 'odori', area: 'Y505', zh: '大通', ja: '大通', lat: 43.06048, lng: 141.35453 },
  { id: 'buscenter', area: 'Y505', zh: '巴士中心前', ja: 'バスセンター前', lat: 43.06127, lng: 141.36047 },
  { id: 'susukino', area: 'Y500', zh: '薄野', ja: 'すすきの', lat: 43.05578, lng: 141.35326 },
  { id: 'hosuisusukino', area: 'Y500', zh: '豐水薄野', ja: '豊水すすきの', lat: 43.05501, lng: 141.35684 },
  { id: 'nakajimakoen', area: 'Y500', zh: '中島公園', ja: '中島公園', lat: 43.04889, lng: 141.35491 },
  // 石川
  { id: 'kanazawa', area: 'Y841', zh: '金澤', ja: '金沢', lat: 36.57812, lng: 136.64817 },
  // 廣島（市區靠路面電車，站名就是電車站）
  { id: 'hiroshima', area: 'Y600', zh: '廣島', ja: '広島', lat: 34.39745, lng: 132.47559 },
  { id: 'hatchobori', area: 'Y600', zh: '八丁堀', ja: '八丁堀', lat: 34.39390, lng: 132.46340 },
  { id: 'kamiyacho', area: 'Y600', zh: '紙屋町東', ja: '紙屋町東', lat: 34.39510, lng: 132.45817 },
  { id: 'genbakudome', area: 'Y600', zh: '原爆圓頂館前', ja: '原爆ドーム前', lat: 34.39616, lng: 132.45392 },
  // 宮城
  { id: 'sendai', area: 'Y550', zh: '仙台', ja: '仙台', lat: 38.26003, lng: 140.88216 },
  { id: 'hirosedori', area: 'Y550', zh: '廣瀨通', ja: '広瀬通', lat: 38.26297, lng: 140.87574 },
  { id: 'kotodai', area: 'Y550', zh: '勾當台公園', ja: '勾当台公園', lat: 38.26630, lng: 140.87129 },
  // 沖繩（單軌電車）
  { id: 'kenchomae', area: 'Y961', zh: '縣廳前', ja: '県庁前', lat: 26.21445, lng: 127.67934 },
  { id: 'miebashi', area: 'Y961', zh: '美榮橋', ja: '美栄橋', lat: 26.21925, lng: 127.68433 },
  { id: 'makishi', area: 'Y961', zh: '牧志', ja: '牧志', lat: 26.21725, lng: 127.69255 },
  { id: 'asahibashi', area: 'Y961', zh: '旭橋', ja: '旭橋', lat: 26.21191, lng: 127.67552 },
];

export const stationById = (id: string) => EAT_STATIONS.find(s => s.id === id);
export const stationsOf = (area: string) => EAT_STATIONS.filter(s => s.area === area);

/**
 * 半徑。code 是 HOT PEPPER 的 range（1=300m、2=500m、3=1000m）。
 * 只給到 1km：再遠就不是「走過去」，而且 2km 以上會吃進隔壁好幾區，等於沒篩。
 * 走路分鐘照不動產廣告的慣例 80m／分，畫面寫「約」。
 */
export const EAT_RANGES = [
  { code: 1, m: 300, zh: '300m' },
  { code: 2, m: 500, zh: '500m' },
  { code: 3, m: 1000, zh: '1km' },
] as const;
export type EatRange = (typeof EAT_RANGES)[number]['code'];

/** 兩點直線距離（公尺）。幾公里內用平面近似就夠準，不必 haversine */
export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number) {
  const k = Math.PI / 180;
  const x = (lng2 - lng1) * k * Math.cos(((lat1 + lat2) / 2) * k);
  const y = (lat2 - lat1) * k;
  return Math.round(Math.sqrt(x * x + y * y) * 6_371_000);
}

/** 「350m・走路約 5 分」。直線距離，實際走的路會比較長，所以分鐘無條件進位 */
export function distanceLabel(m: number) {
  const dist = m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)}m` : `${(m / 1000).toFixed(1)}km`;
  return `${dist}・走路約 ${Math.max(1, Math.ceil(m / 80))} 分`;
}
