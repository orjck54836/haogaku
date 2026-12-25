/**
 * 商店有新版時提醒去更新（畫面在 ui/UpdatePrompt.tsx）。
 *
 * OTA（otaUpdate.ts）只推得動 JS；動到原生的改動（新套件、權限、icon）要使用者自己去商店更新，
 * 而舊 binary 連 OTA 都收不到新的 runtime——停在 1.0.3 的人會一直停在那裡，什麼都推不過去。
 *
 * 幾個決定的原因：
 * - **最新版本問 App Store 的公開 lookup API**，不自己在 Firestore 維護一個數字：
 *   送審過了就自動生效，不會忘了改。它回的是「上架中的版本」，審核中的不算，不會叫人去更新一個還買不到的版本。
 * - **手機上的版本要讀原生的**（expo-application），不能讀 `Constants.expoConfig.version`：
 *   OTA 是用現在的 app.json 發的，送到 1.0.3 的 binary 上那個值會寫 1.0.7，永遠判斷成已是最新。
 * - **iOS 版本太舊、裝不了新版的不提醒**（`minimumOsVersion`）：叫他去商店只會看到「需要 iOS 16.4」。
 * - **可以關，一天最多一次**：強制更新會把沒網路、沒空間、正在通勤的人整個擋在門外；
 *   免費使用者的量是主體（商業目標是廣告），不能為了版本號把人趕走。
 * - Android 還沒上架，只做 iOS。
 */
import { Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BUNDLE_ID = 'com.formaglobal.haogaku';
const APP_STORE_ID = '6830791694';
const SEEN_KEY = 'updatePrompt.v1';
const REMIND_MS = 24 * 3600_000;
// 回前景很頻繁，lookup 的 CDN 本來就會快取幾小時，問太勤沒有意義
const CHECK_MS = 6 * 3600_000;

// 舊 binary 不保證有這個原生模組（它是 expo-notifications 間接帶進來的），探到才 require
let cached: any | null | undefined;
function loadApplication() {
  if (cached !== undefined) return cached;
  try {
    const { requireOptionalNativeModule } = require('expo-modules-core');
    if (!requireOptionalNativeModule('ExpoApplication')) return (cached = null);
    cached = require('expo-application');
  } catch { cached = null; }
  return cached;
}

/**
 * 商店上的版號和安裝檔裡寫的不一樣的那幾版：安裝檔 → 商店。
 *
 * build 37 打包時是 1.0.10，在 App Store Connect 上架時填的是 1.1.0。照字面比的話，
 * 裝了最新版的人每天都會被叫去更新，到了商店卻沒東西可更新。
 * 安裝檔改不了，只能在這裡認。送審前先對過 app.json 和商店的版號，這張表就不必再加。
 */
const STORE_NAME: Record<string, string> = { '1.0.10': '1.1.0' };

export function installedVersion(): string | null {
  const A = loadApplication();
  const v = A?.nativeApplicationVersion;
  return typeof v === 'string' && v ? STORE_NAME[v] ?? v : null;
}

/** 「1.0.10」要比「1.0.9」新，不能用字串比 */
export function isNewer(a: string, b: string): boolean {
  const pa = a.split('.').map(n => parseInt(n, 10) || 0);
  const pb = b.split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0, y = pb[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

export type StoreUpdate = { from: string; to: string; notes: string };

let lastCheck = 0;

/** 有該提醒的新版就回內容，否則 null。所有失敗都當作沒有：這不是值得吵使用者的錯 */
export async function checkStoreUpdate(force = false): Promise<StoreUpdate | null> {
  if (Platform.OS !== 'ios') return null;
  if (!force && Date.now() - lastCheck < CHECK_MS) return null;
  const from = installedVersion();
  // Expo Go 回的是 Expo Go 自己的版本號（58.x），一定比我們新，自然不會跳
  if (!from) return null;
  lastCheck = Date.now();
  try {
    const r = await fetch(`https://itunes.apple.com/lookup?bundleId=${BUNDLE_ID}&country=tw&t=${Math.floor(Date.now() / CHECK_MS)}`);
    const j = await r.json();
    const app = j?.results?.[0];
    const to = typeof app?.version === 'string' ? app.version : '';
    if (!to || !isNewer(to, from)) return null;
    const minOs = typeof app?.minimumOsVersion === 'string' ? app.minimumOsVersion : '';
    if (minOs && isNewer(minOs, String(Platform.Version))) return null;
    if (!force) {
      const seen = JSON.parse((await AsyncStorage.getItem(SEEN_KEY)) ?? 'null');
      if (seen?.v === to && Date.now() - seen.at < REMIND_MS) return null;
    }
    return { from, to, notes: typeof app?.releaseNotes === 'string' ? app.releaseNotes.trim() : '' };
  } catch { return null; }
}

/** 顯示了就記下來，不管他按更新還是稍後：按了更新卻沒真的更新的人，隔天再提醒 */
export function markPrompted(to: string) {
  AsyncStorage.setItem(SEEN_KEY, JSON.stringify({ v: to, at: Date.now() })).catch(() => {});
}

export function openStore() {
  // itms-apps 直接開 App Store 那一頁；開不了（極少數）才退回網頁版，網頁也會轉進商店
  Linking.openURL(`itms-apps://apps.apple.com/app/id${APP_STORE_ID}`)
    .catch(() => Linking.openURL(`https://apps.apple.com/tw/app/id${APP_STORE_ID}`).catch(() => {}));
}
