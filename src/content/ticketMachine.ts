/**
 * 「看懂日本」第一台：拉麵店券売機。
 *
 * ## 為什麼做成一台能按的機器
 * 免費課程教「怎麼開口」，這裡教「看到了要按哪裡」。券売機前面沒有店員可以問、後面有人排隊，
 * 而台灣人看得懂漢字，反而更容易猜錯（大盛り是加麵不是加肉、替え玉是吃完再加）。
 * 只列單字的話和圖鑑沒有差別；自己投錢、按鈕、拿到不是自己要的那碗，才會記得。
 *
 * ## 寫內容的規則
 * - `does` 寫「按了會怎樣」，不是再解釋一次中文意思。
 * - 任務的 `want` 只用中文講**他想吃什麼**，不要直接寫出按鈕上的字，不然只是在找字。
 * - `ok` 列出所有說得通的買法。兩種買法吃到的東西一樣就都要算對
 *   （叉燒麵 ＝ 拉麵＋叉燒，這台剛好同價），漏了會把答對的人判錯。
 * - 價格改了要重算任務的預算。店是虛構的，不用真實店名和商標。
 * - 每台機器長得不一樣，用語以常見的為準；不確定的寫「多半」「通常」。
 */

export type ItemId = 'ramen' | 'tsukemen' | 'chashumen' | 'ajitama' | 'chashu' | 'nori'
  | 'oomori' | 'kaedama' | 'negi' | 'rice' | 'gyoza' | 'beer';
export type PartId = 'notice' | 'satsu' | 'coin' | 'change' | 'call' | 'tray';

export type Item = {
  id: ItemId; ja: string; kana: string; zh: string; price: number; does: string;
  /** 主餐（碗會長不一樣）、加料、配餐：決定按鈕顏色和碗怎麼畫 */
  kind: 'main' | 'top' | 'side'; sold?: boolean;
};
export type Part = { id: PartId; ja: string; kana: string; zh: string; does: string };

/** 照機器上的排列，一列三顆 */
export const items: Item[] = [
  { id: 'ramen', ja: 'ラーメン', kana: 'らーめん', zh: '拉麵', price: 900, kind: 'main',
    does: '這家的基本款。很多店會把招牌放在左上角，不知道點什麼就先看那一顆。' },
  { id: 'tsukemen', ja: 'つけめん', kana: 'つけめん', zh: '沾麵', price: 950, kind: 'main',
    does: '麵和湯分開上，夾起麵去沾湯吃。湯很濃，不是拿來直接喝的。' },
  { id: 'chashumen', ja: 'チャーシューメン', kana: 'ちゃーしゅーめん', zh: '叉燒麵', price: 1250, kind: 'main',
    does: '叉燒比普通拉麵多好幾片。本身就是一碗麵，不用再按「ラーメン」。' },
  { id: 'ajitama', ja: '味玉', kana: 'あじたま', zh: '溏心蛋', price: 150, kind: 'top',
    does: '滷過的蛋，蛋黃多半是半熟的。這是加料，只按這顆不會有麵。' },
  { id: 'chashu', ja: 'チャーシュー', kana: 'ちゃーしゅー', zh: '加點叉燒', price: 350, kind: 'top',
    does: '只有肉。字比「チャーシューメン」少了「メン」，少這兩個字就沒有麵。' },
  { id: 'nori', ja: 'のり', kana: 'のり', zh: '海苔', price: 100, kind: 'top',
    does: '多給幾片海苔，沾了湯包著麵或白飯吃。' },
  { id: 'oomori', ja: '大盛り', kana: 'おおもり', zh: '麵加量', price: 150, kind: 'top',
    does: '加的是麵，不是肉。一開始就給你比較多，要和麵一起買。' },
  { id: 'kaedama', ja: '替え玉', kana: 'かえだま', zh: '吃完再加一球麵', price: 200, kind: 'top',
    does: '麵吃完、湯還在的時候再加一球。票可以先留著，要加的時候才給店員。' },
  { id: 'negi', ja: 'ねぎ', kana: 'ねぎ', zh: '加蔥', price: 100, kind: 'top',
    does: '多給一份蔥。' },
  { id: 'rice', ja: 'ライス', kana: 'らいす', zh: '白飯', price: 150, kind: 'side',
    does: '一碗白飯。ライス 是英文的 rice，日本人常配拉麵一起吃。' },
  { id: 'gyoza', ja: '餃子', kana: 'ぎょうざ', zh: '煎餃', price: 350, kind: 'side', sold: true,
    does: '日本的餃子多半是煎的。亮著「売切」就是今天賣完了，按了沒有反應。' },
  { id: 'beer', ja: '瓶ビール', kana: 'びんびーる', zh: '瓶裝啤酒', price: 650, kind: 'side',
    does: '一整瓶，通常會附小杯子。生啤酒寫的是「生ビール」。' },
];
export const itemById = Object.fromEntries(items.map(i => [i.id, i])) as Record<ItemId, Item>;

export const parts: Part[] = [
  { id: 'notice', ja: '一万円札は使えません', kana: 'いちまんえんさつはつかえません', zh: '不收一萬圓鈔',
    does: '很多券売機只收千圓鈔。身上只有萬圓鈔的話，先請店員換錢。' },
  { id: 'satsu', ja: 'お札', kana: 'おさつ', zh: '紙鈔口',
    does: '先放錢，買得起的按鈕才會亮。多半是先投錢再按，順序反過來沒有反應。' },
  { id: 'coin', ja: '硬貨', kana: 'こうか', zh: '硬幣口',
    does: '投 100 圓、500 圓硬幣的地方。1 圓和 5 圓通常不收。' },
  { id: 'change', ja: 'おつり', kana: 'おつり', zh: '找零',
    does: '買完按這裡，剩下的錢才會退出來。很多人拿了票就走，錢忘在機器裡。' },
  { id: 'call', ja: '呼出', kana: 'よびだし', zh: '呼叫店員',
    does: '按錯、卡鈔、不會用的時候按這顆，店員會過來。' },
  { id: 'tray', ja: '食券', kana: 'しょっけん', zh: '餐券',
    does: '票從這裡掉出來。拿給店員，或放在你座位前面的檯子上。' },
];

export type Ask = {
  ja: string; kana: string; zh: string;
  /** 這位客人想要的，用中文講 */
  want: string;
  options: { ja: string; kana: string; zh: string; ok?: boolean }[];
};
export type Mission = {
  who: string; want: string;
  /** 朋友用日文講的那一關：先給日文，中文要自己點開（`want` 就是中文） */
  ja?: { text: string; kana: string };
  ok: ItemId[][]; hint: string; tip: string; ask?: Ask;
};

export const missions: Mission[] = [
  { who: '第一次來', want: '不知道點什麼，就來一碗最基本的拉麵。',
    ok: [['ramen']], hint: '左上角那顆就是。先放錢，燈才會亮喔。',
    tip: '左上角多半是招牌。看不懂菜單的時候，按那顆很少出錯。' },
  { who: '想加料', want: '一碗拉麵，再加一顆蛋黃會流出來的蛋。',
    ok: [['ramen', 'ajitama']], hint: '蛋是「味玉」，和拉麵分開買，一共兩張票。',
    tip: '加料要另外買票。只按「味玉」的話，你會拿到一顆蛋。',
    ask: { ja: '麺のかたさは？', kana: 'めんのかたさは？', zh: '麵要多硬？', want: '你喜歡有嚼勁的麵。',
      options: [
        { ja: 'やわらかめで', kana: 'やわらかめで', zh: '煮軟一點' },
        { ja: 'かためで', kana: 'かためで', zh: '煮硬一點', ok: true },
        { ja: 'ふつうで', kana: 'ふつうで', zh: '一般就好' },
      ] } },
  { who: '餓壞了', want: '拉麵的麵要多一點，一上桌就是大份的，不要吃到一半再加。',
    ok: [['ramen', 'oomori']], hint: '一開始就加量是「大盛り」。「替え玉」是吃完才加的。',
    tip: '大盛り：一開始就多。替え玉：吃完再加一球。兩個都是加麵，不是加肉。' },
  { who: '肉食派', want: '想吃有很多片叉燒的麵，預算 1,300 圓。',
    ok: [['chashumen'], ['ramen', 'chashu']], hint: '看字尾有沒有「メン」：有才是一碗麵。',
    tip: '「チャーシューメン」是麵，「チャーシュー」只有肉。差兩個字，差一碗麵。',
    ask: { ja: 'ニンニク入れますか？', kana: 'にんにくいれますか？', zh: '要加蒜嗎？', want: '等一下要搭電車，今天不要蒜。',
      options: [
        { ja: 'なしでお願いします', kana: 'なしでおねがいします', zh: '不要，麻煩你', ok: true },
        { ja: '多めでお願いします', kana: 'おおめでおねがいします', zh: '多一點，麻煩你' },
        { ja: 'お願いします', kana: 'おねがいします', zh: '好，麻煩你' },
      ] } },
  { who: '幫朋友買', want: '沾麵，加蔥，還有啤酒。',
    ja: { text: 'つけめんにねぎ、あとビールもお願い！', kana: 'つけめんにねぎ、あとびーるもおねがい！' },
    ok: [['tsukemen', 'negi', 'beer']], hint: '一共三張票：つけめん、ねぎ、瓶ビール。錢不夠可以再投。',
    tip: '「あと〜も」是「還有〜也要」。聽到這個就知道他還沒點完。' },
];

export const PART_TOTAL = items.length + parts.length;

const same = (a: ItemId[], b: ItemId[]) => [...a].sort().join() === [...b].sort().join();
export const missionOk = (m: Mission, got: ItemId[]) => m.ok.some(o => same(o, got));

/** 和最接近的那種買法比：少買了什麼、多買了什麼。同一樣買兩張也要算多一張 */
export function missionDiff(m: Mission, got: ItemId[]) {
  const diff = (want: ItemId[]) => {
    const extra = [...got], missing: ItemId[] = [];
    for (const w of want) { const i = extra.indexOf(w); if (i >= 0) extra.splice(i, 1); else missing.push(w); }
    return { missing, extra };
  };
  return m.ok.map(diff).sort((a, b) => (a.missing.length + a.extra.length) - (b.missing.length + b.extra.length))[0];
}
