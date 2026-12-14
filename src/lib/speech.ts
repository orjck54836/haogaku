import * as Speech from 'expo-speech';
import { createAudioPlayer, setAudioModeAsync, AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import { httpsCallable } from 'firebase/functions';
import { auth, functions } from './firebase';
import { stripFurigana } from './furigana';
import { speakableJa } from './speakable';

export type Voice = 'female' | 'male';

let rate = 1.0;
/** 由使用者設定的語速（0.85 慢、1.0 標準、1.15 快） */
export const setSpeechRate = (r: number) => { rate = r; };
export const getSpeechRate = () => rate;

let player: AudioPlayer | null = null;
let token = 0;
let audioReady = false;
let deviceVoice: string | undefined;
let deviceVoiceLoaded = false;

/**
 * 「現在有沒有在出聲」的訊號，給會話頁的ゆい對嘴用。
 * speakJa 的 Promise 在「開始出聲」時就完成（見下面），拿它判斷不出什麼時候唸完，
 * 所以另外從播放器的 didJustFinish／手機語音的 onDone 推出來。
 */
let speaking = false;
const speakingListeners = new Set<(on: boolean) => void>();
let speakingTimer: ReturnType<typeof setTimeout> | null = null;
/**
 * `ms` 是保險絲：時間到就當作唸完。
 * 實測模擬器上 expo-audio 的 didJustFinish 沒有來，嘴巴就一直動下去——
 * 「唸完了」的事件只要漏一次，畫面就永遠停在說話中，所以不能只靠事件。
 */
function setSpeaking(on: boolean, ms?: number) {
  if (speakingTimer) { clearTimeout(speakingTimer); speakingTimer = null; }
  if (on && ms) speakingTimer = setTimeout(() => setSpeaking(false), ms);
  if (speaking === on) return;
  speaking = on;
  speakingListeners.forEach(f => f(on));
}
/** 還不知道音檔多長時先用字數估：日文語音一秒約 7 個字，多給 1.5 秒緩衝，最多 20 秒 */
const guessMs = (text: string) => Math.min(20_000, (text.length / 7 / rate) * 1000 + 1500);
export function onSpeakingChange(f: (on: boolean) => void): () => void {
  speakingListeners.add(f);
  return () => { speakingListeners.delete(f); };
}

/**
 * 設定為「播放」模式：
 * - playsInSilentMode：靜音開關打開也會出聲
 * - allowsRecording: false：語音輸入後把音訊從「錄音模式」切回來，否則聲音會很小或從聽筒出來
 * - shouldRouteThroughEarpiece: false：一律從喇叭播放
 */
async function applyPlaybackMode() {
  await setAudioModeAsync({
    playsInSilentMode: true,
    allowsRecording: false,
    shouldRouteThroughEarpiece: false,
    interruptionMode: 'duckOthers',
  });
}

async function ensureAudioMode() {
  if (audioReady) return;
  try {
    await applyPlaybackMode();
    audioReady = true;
  } catch {
    // 設定失敗下次再試
  }
}

/**
 * 語音辨識結束後呼叫。
 *
 * 只把旗標清掉不夠：辨識的原生 session 是在 'end' 事件之後才真正關閉，
 * 這時候搶著設定播放模式會被它收尾時覆蓋回錄音用的 session，
 * 結果就是「使用者講完話之後，AI 的回覆變得很小聲」。
 * 所以這裡先立刻設一次（讓馬上要播的那句有正確模式），
 * 再延遲補設一次，蓋掉辨識收尾留下的設定。
 */
export function resetAudioMode() {
  audioReady = false;
  const retry = async () => { try { await applyPlaybackMode(); audioReady = true; } catch { audioReady = false; } };
  void retry();
  setTimeout(retry, 400);
}

/** 備援：手機內建語音，優先選高品質的日文語音 */
async function speakOnDevice(text: string) {
  if (!deviceVoiceLoaded) {
    deviceVoiceLoaded = true;
    try {
      const ja = (await Speech.getAvailableVoicesAsync()).filter(v => v.language?.toLowerCase().startsWith('ja'));
      deviceVoice = (ja.find(v => v.quality === Speech.VoiceQuality.Enhanced) ?? ja[0])?.identifier;
    } catch { /* 忽略 */ }
  }
  const my = token;
  // 只認自己這一次：被下一句打斷時，舊那句的 onStopped 會晚到，不能把新那句的嘴巴關掉
  const off = () => { if (my === token) setSpeaking(false); };
  setSpeaking(true, guessMs(text));
  Speech.speak(text, { language: 'ja-JP', rate, voice: deviceVoice, onDone: off, onStopped: off, onError: off });
}

/**
 * 快取檔名的版本前綴。
 *
 * v1（`tts-`）那一版寫檔沒有 await，可能留下寫到一半的 MP3——檔案大小看起來正常、
 * 播出來卻是雜音，而且永遠不會自己重抓。沒辦法從外面判斷一個 MP3 是不是截斷的，
 * 所以**整批作廢**：換前綴等於舊的全部不採用，第一次播會重新跟雲端要一份乾淨的。
 */
const CACHE_VERSION = 'tts2';

async function cacheFile(text: string, voice: Voice) {
  const key = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA1, `${voice}|${rate}|${text}`);
  return new File(Paths.cache, `${CACHE_VERSION}-${key}.mp3`);
}

/**
 * 把 v1 留下來的檔案清掉。不清的話，那些（有些是壞的）MP3 會一直佔著手機空間，
 * 而且再也沒有人會去讀它。整個 app 生命週期只跑一次，失敗就算了。
 */
let swept = false;
function sweepOldCache() {
  if (swept) return;
  swept = true;
  try {
    for (const entry of new Directory(Paths.cache).list()) {
      if (entry instanceof File && entry.name.startsWith('tts-')) {
        try { entry.delete(); } catch { /* 忽略 */ }
      }
    }
  } catch { /* 忽略：清不掉只是佔空間，不該影響播放 */ }
}

/**
 * 把 base64 寫成快取檔。
 *
 * **一定要先寫暫存檔再搬過去，而且要 await。**
 * `file.write()` 是非同步的，直接接著用 `file.uri` 去播，會播到一個還沒寫完
 * （甚至 0 byte）的檔案——聽起來就是一陣雜音。更糟的是那個半成品會用正式檔名
 * 留在快取裡，`file.exists` 永遠是 true，所以**那一句從此每次都是雜音**，
 * 重開 app 也不會好。先寫 .part 再 move，中斷時壞檔不會佔到正式檔名。
 */
async function writeCache(file: File, base64: string) {
  const part = new File(Paths.cache, `${file.name}.part`);
  try { if (part.exists) part.delete(); } catch { /* 忽略 */ }
  await part.write(base64, { encoding: 'base64' });
  part.moveSync(file);
}

/**
 * 唸之前先清兩樣：中文敘述（見 speakable.ts：日文聲音唸中文，聽到的和畫面上寫的對不起來），和注音。
 * 注音：TTS 會把括號裡的假名當成另一個詞，
 * 「陳(ちん)さん」聽起來是「ちん ちん さん」。和畫面共用 stripFurigana，
 * 兩邊的結果一致，快取 key 才不會因為「看到的」和「唸到的」不同而各存一份。
 */
const forSpeech = (text: string) => speakableJa(stripFurigana(text));

/** 快取檔小到不可能是一段 MP3，就是上面那種寫壞的半成品 */
const MIN_AUDIO_BYTES = 256;
const usableCache = (file: File) => file.exists && (file.size ?? 0) >= MIN_AUDIO_BYTES;

/** 把後端一起回傳的語音存進快取（AI 會話用：文字和語音同時到，不必再多等一次） */
export async function cacheAudio(text: string, voice: Voice, base64: string) {
  try {
    const file = await cacheFile(forSpeech(text), voice);
    if (!usableCache(file)) await writeCache(file, base64);
  } catch { /* 忽略，播放時會再向雲端要 */ }
}

/** 雲端自然語音：第一次產生後存在手機，之後離線也能播、不再計費 */
async function cloudAudio(text: string, voice: Voice): Promise<string | null> {
  sweepOldCache();
  const file = await cacheFile(text, voice);
  if (usableCache(file)) return file.uri;
  // 舊版留下來的壞檔要先清掉，否則下面寫不進去，使用者會一直聽到雜音
  try { if (file.exists) file.delete(); } catch { /* 忽略 */ }
  if (!auth.currentUser) return null;
  const res = await httpsCallable(functions, 'aiSpeak')({ text, voice, rate });
  const audio = (res.data as { audio?: string })?.audio;
  if (!audio) return null;
  await writeCache(file, audio);
  return file.uri;
}

/**
 * 播放日文。回傳的 Promise 在「開始出聲」（或確定改用手機語音）時完成，
 * 畫面可以用它顯示「語音準備中」。
 */
export async function speakJa(raw: string, voice: Voice = 'female'): Promise<void> {
  const my = ++token;
  stopPlayback();
  // 注音在這裡就拿掉：快取的 key 和送上雲端的字串都用唸出來的那一份，
  // 「陳(ちん)さん」和「陳さん」才不會各存一份一模一樣的音檔
  const text = forSpeech(raw);
  if (!text.trim()) return;
  await ensureAudioMode();
  try {
    const uri = await cloudAudio(text, voice);
    if (my !== token) return;          // 期間又按了別的
    if (uri) {
      const p = createAudioPlayer(uri);
      player = p;
      let timed = false;
      p.addListener('playbackStatusUpdate', s => {
        // 播到尾巴也算唸完：didJustFinish 不一定會來（見 setSpeaking）
        const ended = s.didJustFinish || (s.isLoaded && !s.playing && s.duration > 0 && s.currentTime >= s.duration - 0.05);
        if (ended) { p.remove(); if (player === p) { player = null; setSpeaking(false); } return; }
        // 知道真正的長度後，把字數估的保險絲換成實際剩下的時間
        if (!timed && player === p && s.duration > 0) { timed = true; setSpeaking(true, (s.duration - s.currentTime) * 1000 + 600); }
      });
      p.play();
      setSpeaking(true, guessMs(text));
      return;
    }
  } catch (e) {
    console.warn('雲端語音失敗，改用手機語音', e);
  }
  if (my === token) await speakOnDevice(text);
}

/**
 * 唸一個**單詞**。有假名讀音就唸假名，不要唸漢字字形。
 *
 * 單獨一個漢字詞沒有上下文，TTS 只能猜，而且常常猜錯：
 * 實際踩到的是「空」——字幕標的是から（空的），語音唸成そら（天空）。
 * 同類的還有「角」（かど／つの）、「生」（なま／せい）、「人気」（にんき／ひとけ）。
 * 句子不會有這個問題（前後文夠 TTS 判斷），所以整句照樣送原文。
 *
 * **唸出來的必須和畫面上標的讀音一致**。標了から卻唸そら，
 * 學習者會把錯的讀音記起來——這比沒有語音更糟。
 */
export function speakWord(ja: string, kana?: string, voice: Voice = 'female'): Promise<void> {
  return speakJa(kana?.trim() ? kana : ja, voice);
}

function stopPlayback() {
  setSpeaking(false);
  Speech.stop();
  if (player) { try { player.remove(); } catch { /* 忽略 */ } player = null; }
}

export function stopSpeech() {
  token++;
  stopPlayback();
}
