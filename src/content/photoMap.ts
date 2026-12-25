/**
 * 拍照變圖鑑：拍自己的早餐、房間、街景，AI 做成一張以那張照片為中心的單字圖鑑。
 *
 * 為什麼做：AI 會話要自己想話題、還要打日文，試過的人累計中位數才 10 次。
 * 這個不用打字，成果是自己的東西，而且分享出去別人看得懂在玩什麼。
 *
 * prompt、張數規則在 functions/src/photoMap.ts，資料存在手機上（lib/photoMaps.ts）。
 */

/**
 * 還沒開放：只有開發模式看得到入口、方案頁也才會提到。
 * 開放前要做完：部署 aiPhotoMap、更新隱私權政策（照片會送去辨識）和服務條款，再把這行改成 true 推 OTA。
 */
export const PHOTO_MAP_ON: boolean = typeof __DEV__ !== 'undefined' && __DEV__;

/** 只拿來顯示，真正的上限在 functions/src/photoMap.ts 的 PHOTO_LIMIT，要一起改 */
export const PHOTO_SHOWN = { guest: 1, free: 3, memberMonthly: 30 };

export type PhotoWord = { ja: string; kana: string; zh: string; ex: { ja: string; kana: string; zh: string } | null };
export type PhotoMapBody = { title: string; ja: string; caption: { ja: string; kana: string; zh: string }; words: PhotoWord[] };

/** 範例。照片是 images.ts 的 konbini（那個便當），手寫的：沒用掉張數之前就看得到會做出什麼 */
export const SAMPLE_PHOTO = 'konbini' as const;
const w = (ja: string, kana: string, zh: string, exJa: string, exKana: string, exZh: string): PhotoWord =>
  ({ ja, kana, zh, ex: { ja: exJa, kana: exKana, zh: exZh } });
export const samplePhotoMap: PhotoMapBody = {
  title: '今天的便當', ja: '今日のお弁当',
  caption: { ja: '今日のお弁当、お肉がたっぷりでうれしい！', kana: 'きょうのおべんとう、おにくがたっぷりでうれしい！', zh: '今天的便當肉好多，好開心！' },
  words: [
    w('ご飯', 'ごはん', '白飯', 'ご飯を大盛りにしてください。', 'ごはんをおおもりにしてください。', '飯請幫我加大。'),
    w('焼き肉', 'やきにく', '烤肉', '焼き肉弁当を一つください。', 'やきにくべんとうをひとつください。', '請給我一個烤肉便當。'),
    w('巻き寿司', 'まきずし', '壽司捲', '巻き寿司は手で食べてもいいです。', 'まきずしはてでたべてもいいです。', '壽司捲用手拿著吃也可以。'),
    w('サラダ', '', '沙拉', 'サラダも付いています。', 'サラダもついています。', '也有附沙拉。'),
    w('レタス', '', '萵苣', 'レタスがシャキシャキです。', 'レタスがシャキシャキです。', '萵苣很清脆。'),
    w('黒ごま', 'くろごま', '黑芝麻', 'ご飯に黒ごまをかけます。', 'ごはんにくろごまをかけます。', '在飯上撒黑芝麻。'),
    w('たれ', '', '醬汁', 'たれは別にしてください。', 'たれはべつにしてください。', '醬汁請分開放。'),
    w('弁当箱', 'べんとうばこ', '便當盒', 'この弁当箱は赤いです。', 'このべんとうばこはあかいです。', '這個便當盒是紅色的。'),
    w('おいしそう', '', '看起來好吃', 'わあ、おいしそう！', 'わあ、おいしそう！', '哇，看起來好好吃！'),
    w('たっぷり', '', '份量很多', 'お肉がたっぷり入っています。', 'おにくがたっぷりはいっています。', '裡面放了好多肉。'),
    w('甘辛い', 'あまからい', '甜甜鹹鹹', '甘辛い味が好きです。', 'あまからいあじがすきです。', '我喜歡甜甜鹹鹹的味道。'),
    w('彩りがいい', 'いろどりがいい', '配色好看', '彩りがいいお弁当ですね。', 'いろどりがいいおべんとうですね。', '這個便當配色真好看。'),
  ],
};
