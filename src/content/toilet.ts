/**
 * 「看懂日本」第二台：免治馬桶。玩法和券売機（ticketMachine.ts）同一套，寫內容的規則也看那邊。
 *
 * 這台和券売機不一樣的地方：沒有「交卷」，**按下去馬上有反應**。
 * 所以把馬桶做成一個小狀態機（`press`）：按錯不是跳答錯，而是真的噴水、吹風、警鈴響，
 * 要自己按「止」收拾。純函式，scripts 可以直接跑。
 *
 * - 坐在上面的是達摩，不畫人：不尷尬，被水沖飛也好笑。
 * - 不用「音姫」「ウォシュレット」：是廠商的註冊商標。寫「流水音」和「免治馬桶」。
 * - 反應照真的機器：沒坐著不出水（座位有感應）、有人坐著蓋子不會關、水沒開調水勢沒用。
 * - 按鈕名稱每家廠商不太一樣，選最常見的寫法。
 */
export type BtnId = 'stop' | 'oshiri' | 'soft' | 'bidet' | 'dry' | 'weak' | 'strong' | 'sound'
  | 'warm' | 'deo' | 'nozzle' | 'lid' | 'big' | 'small' | 'call' | 'notice';

export type Btn = {
  id: BtnId; ja: string; kana: string; zh: string; does: string;
  /** 印在按鈕上的字，兩行的用 \n */
  face: string;
  kind: 'stop' | 'wash' | 'care' | 'flush' | 'wall';
};

export const buttons: Btn[] = [
  { id: 'stop', face: '止', ja: '止', kana: 'とめる', zh: '停止', kind: 'stop',
    does: '水和風都會停。第一次用的人，先找到這顆再按別的。' },
  { id: 'oshiri', face: 'おしり', ja: 'おしり', kana: 'おしり', zh: '洗屁股', kind: 'wash',
    does: '噴出溫水，水柱比較集中。一直噴到你按「止」。' },
  { id: 'soft', face: 'やわらか', ja: 'やわらか', kana: 'やわらか', zh: '柔和的水', kind: 'wash',
    does: '一樣是洗屁股，但水比較柔。第一次用建議先按這顆。' },
  { id: 'bidet', face: 'ビデ', ja: 'ビデ', kana: 'びで', zh: '女性用', kind: 'wash',
    does: '女性清洗用，噴水的位置比較前面。' },
  { id: 'dry', face: '乾燥', ja: '乾燥', kana: 'かんそう', zh: '吹乾', kind: 'care',
    does: '吹出溫風。要吹一陣子才會乾，很多人會先用紙擦過再吹。' },
  { id: 'weak', face: '水勢\n弱', ja: '水勢 弱', kana: 'すいせい じゃく', zh: '水變小', kind: 'wash',
    does: '水噴著的時候按，按一下小一段。' },
  { id: 'strong', face: '水勢\n強', ja: '水勢 強', kana: 'すいせい きょう', zh: '水變大', kind: 'wash',
    does: '水噴著的時候按，按一下大一段。' },
  { id: 'sound', face: '流水音', ja: '流水音', kana: 'りゅうすいおん', zh: '播放流水聲', kind: 'care',
    does: '只有聲音，不會沖水。日本人不想讓隔壁聽到聲音的時候用。' },
  { id: 'warm', face: '便座\n温度', ja: '便座温度', kana: 'べんざおんど', zh: '座墊溫度', kind: 'care',
    does: '讓座墊變暖，冬天很有感。' },
  { id: 'deo', face: '脱臭', ja: '脱臭', kana: 'だっしゅう', zh: '除臭', kind: 'care',
    does: '把味道抽走，很多機型坐下就會自己開始。' },
  { id: 'nozzle', face: 'ノズル\n洗浄', ja: 'ノズル洗浄', kana: 'のずるせんじょう', zh: '清潔噴嘴', kind: 'care',
    does: '洗的是噴嘴自己，不是洗你。覺得不放心，用之前可以先按。' },
  { id: 'lid', face: 'ふた\n開閉', ja: 'ふた開閉', kana: 'ふたかいへい', zh: '開關蓋子', kind: 'care',
    does: '蓋子自動打開或關上，不用動手碰。' },
  { id: 'big', face: '流す\n大', ja: '流す 大', kana: 'ながす だい', zh: '沖水（水多）', kind: 'flush',
    does: '「流す」就是沖水。大號按這顆。' },
  { id: 'small', face: '流す\n小', ja: '流す 小', kana: 'ながす しょう', zh: '沖水（水少）', kind: 'flush',
    does: '小號按這顆，比較省水。' },
  { id: 'call', face: '呼出', ja: '呼出', kana: 'よびだし', zh: '緊急呼叫', kind: 'wall',
    does: '身體不舒服時求救用的，按了工作人員會趕過來。很多觀光客以為是沖水。' },
  { id: 'notice', face: 'トイレットペーパーは\n流してください', ja: 'トイレットペーパーは流してください',
    kana: 'といれっとぺーぱーはながしてください', zh: '衛生紙請直接沖掉', kind: 'wall',
    does: '日本的衛生紙丟馬桶沖掉就好。旁邊的小垃圾桶是丟生理用品的。' },
];
export const btnById = Object.fromEntries(buttons.map(b => [b.id, b])) as Record<BtnId, Btn>;

export type Sim = {
  seated: boolean; lidOpen: boolean;
  spray: 'oshiri' | 'soft' | 'bidet' | null; power: 1 | 2 | 3;
  dry: boolean; sound: boolean; warm: boolean; cold: boolean;
  flush: 'big' | 'small' | null; alarm: boolean;
};
export const START: Sim = { seated: true, lidOpen: true, spray: null, power: 2, dry: false, sound: false, warm: false, cold: false, flush: null, alarm: false };

/** 按一顆之後的狀態、旁邊冒出來的擬聲字、下面那句話 */
export type Result = { sim: Sim; sfx?: string; text: string };

export function press(s0: Sim, id: BtnId): Result {
  // 沖水和警鈴是一次性的，按下一顆就結束
  const s: Sim = { ...s0, flush: null, alarm: false };
  switch (id) {
    case 'oshiri': case 'soft': case 'bidet':
      if (!s.seated) return { sim: s, text: '沒反應。座位有感應，要坐著才會出水。' };
      return { sim: { ...s, spray: id, power: id === 'soft' ? 1 : 2, dry: false }, sfx: 'シャー',
        text: id === 'soft' ? '水柔柔地出來了。' : id === 'bidet' ? '水噴在比較前面，這是女性用的。' : '溫水噴出來了，有點力道。' };
    case 'stop':
      if (!s.spray && !s.dry) return { sim: s, text: '現在沒有水也沒有風，不用停。' };
      return { sim: { ...s, spray: null, dry: false }, sfx: 'ピタッ', text: '停了，得救。' };
    case 'weak': case 'strong': {
      if (!s.spray) return { sim: s, text: '水沒有開，調了也沒感覺。' };
      const power = Math.max(1, Math.min(3, s.power + (id === 'weak' ? -1 : 1))) as Sim['power'];
      if (power === s.power) return { sim: s, text: id === 'weak' ? '已經是最小了。' : '已經是最大了！' };
      return { sim: { ...s, power }, sfx: power === 3 ? 'ブシャー' : 'シャー', text: id === 'weak' ? '水小一點了。' : '水變大了！' };
    }
    case 'dry':
      if (!s.seated) return { sim: s, text: '沒反應。要坐著才會吹風。' };
      return { sim: { ...s, spray: null, dry: true }, sfx: 'ブォー', text: '溫溫的風吹出來了。' };
    case 'sound':
      return { sim: { ...s, sound: !s.sound }, sfx: s.sound ? undefined : 'ザー', text: s.sound ? '流水聲停了。' : '開始播流水聲。只有聲音，沒有沖水。' };
    case 'warm':
      return { sim: { ...s, warm: true, cold: false }, sfx: 'ぽかぽか', text: '座墊慢慢變暖了。' };
    case 'deo': return { sim: s, sfx: 'スー', text: '開始把味道抽走。' };
    case 'nozzle':
      if (s.spray) return { sim: s, text: '噴嘴正在用，先按「止」。' };
      return { sim: s, sfx: 'チョロチョロ', text: '噴嘴在洗自己，不是洗你。' };
    case 'lid':
      if (s.seated) return { sim: s, text: '有人坐著，蓋子不會關。' };
      return { sim: { ...s, lidOpen: !s.lidOpen }, sfx: 'パタン', text: s.lidOpen ? '蓋子自己關上了。' : '蓋子打開了。' };
    case 'big': return { sim: { ...s, flush: 'big' }, sfx: 'ジャーッ', text: '嘩啦，沖乾淨了。' };
    case 'small': return { sim: { ...s, flush: 'small' }, sfx: 'ジャー', text: '沖水了，水量比較少。' };
    case 'call': return { sim: { ...s, alarm: true }, sfx: 'ピーピー', text: '警鈴響了！工作人員跑過來：「大丈夫ですか？」' };
    case 'notice': return { sim: s, text: '貼紙說：衛生紙直接沖掉就好。' };
  }
}

export type Step = {
  want: string;
  /** 朋友用日文講的：先給日文，中文要自己點開 */
  ja?: { text: string; kana: string };
  /** 這一步按了不算失誤的 */
  good: BtnId[];
  done: (s: Sim) => boolean;
  hint: string; hintBtn: BtnId;
};
export type Mission = { who: string; init: Partial<Sim>; steps: Step[]; tip: string };

export const missions: Mission[] = [
  { who: '先學會沖水', init: {},
    steps: [
      { want: '上完大號了，把水沖掉。', good: ['big'], done: s => s.flush === 'big', hint: '沖水是「流す」，大號按「大」。', hintBtn: 'big' },
    ],
    tip: '沖水找「流す」。紅色的「呼出」是求救用的，常常有人按錯。' },
  { who: '第一次洗', init: {},
    steps: [
      { want: '想用溫水洗屁股，但是有點怕，水要柔一點。', good: ['soft'], done: s => s.spray === 'soft', hint: '柔和的水是「やわらか」。', hintBtn: 'soft' },
      { want: '洗好了！快讓水停下來。', good: ['stop'], done: s => !s.spray && !s.dry, hint: '停止只有一個字：「止」。', hintBtn: 'stop' },
    ],
    tip: '水不會自己馬上停。先記住「止」在哪裡，其他的都可以放心試。' },
  { who: '快飛起來了', init: { spray: 'oshiri', power: 3 },
    steps: [
      { want: '水太強了！調到最小，但先不要關掉。', good: ['weak', 'soft'], done: s => !!s.spray && s.power === 1, hint: '「水勢」是水的力道，按「弱」，可以按好幾下。', hintBtn: 'weak' },
      { want: '這樣剛好。洗完了，停下來。', good: ['stop'], done: s => !s.spray && !s.dry, hint: '按「止」。', hintBtn: 'stop' },
    ],
    tip: '「弱」和「強」在冷氣、電風扇、蓮蓬頭上也看得到，意思都一樣。' },
  { who: '隔壁有人', init: {},
    steps: [
      { want: '好安靜，不想讓隔壁聽到聲音，又不想浪費水。', good: ['sound'], done: s => s.sound, hint: '「流水音」只播聲音，不會真的沖水。', hintBtn: 'sound' },
      { want: '洗完濕濕的，想吹乾。', good: ['dry'], done: s => s.dry, hint: '吹乾是「乾燥」，和中文一樣。', hintBtn: 'dry' },
    ],
    tip: '「流水音」是為了不讓人一直沖水蓋掉聲音才發明的，很省水。' },
  { who: '去朋友家', init: { cold: true },
    steps: [
      { want: '座墊好冰！把它變暖。', ja: { text: '便座が冷たい！あたためて！', kana: 'べんざがつめたい！あたためて！' },
        good: ['warm'], done: s => s.warm, hint: '座墊是「便座」，找「便座温度」。', hintBtn: 'warm' },
      { want: '把蓋子關上，再沖水。', ja: { text: 'ふたを閉めてから流してね。', kana: 'ふたをしめてからながしてね。' },
        good: ['lid', 'big', 'small'], done: s => !s.lidOpen && !!s.flush, hint: '先按「ふた開閉」，再按「流す」。', hintBtn: 'lid' },
    ],
    tip: '「〜てから」是「先〜再〜」。在日本人家裡，先關蓋再沖水是很多人的習慣。' },
];

/** 一步開始時要不要換姿勢：最後那一步要關蓋子，達摩得先站起來 */
export const enterStep = (s: Sim, m: Mission, i: number): Sim =>
  m.steps[i].good.includes('lid') ? { ...s, seated: false, spray: null, dry: false, flush: null } : s;

/**
 * 這一下算不算失誤。
 * 按錯之後收拾殘局（水噴著按「止」、關掉了重新打開）不再多罰，金星已經沒了，
 * 但第一下就按這些照樣算錯。蓋子還開著就沖水也算：這一關考的就是順序。
 */
export function isSlip(st: Step, before: Sim, id: BtnId, after: Sim): boolean {
  if (!st.good.includes(id)) return true;
  if (st.good.includes('lid')) return id === 'lid' ? !before.lidOpen : after.lidOpen;
  return false;
}
