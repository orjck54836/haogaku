/**
 * 空中更新：回到前景時也檢查，並在「離開夠久再回來」那一刻套用。
 *
 * expo-updates 預設只在冷啟動時下載、而且要等「下一次」冷啟動才套用。
 * 實際上大部分人是從背景切回來，很少真的冷啟動兩次——2026-12-01 查 EAS：
 * 7 天活躍 35 人，最新那包只有 11 人收到，課程漏斗和新手問通知那兩包各只有 2 人，
 * 11/24 修掉的 setDoc 錯誤到 11/29 還在舊版上跳。更新送不到，後台的新資料也收不回來。
 *
 * 為什麼只在「離開 30 分鐘以上再回來」才重新載入：重新載入會把畫面打回首頁、
 * 清掉記憶體裡的狀態（上到一半的課、輸入到一半的訊息）。短暫切出去回個訊息的人
 * 不該被這樣打斷；離開半小時的人回來本來就不太記得停在哪一步。
 * 進度不會掉：data.tsx 每次變動都立刻寫手機快取，切到背景時也會把雲端那份先送出去。
 */
import { AppState, type AppStateStatus } from 'react-native';
import { flushAnalytics, track } from './analytics';

const AWAY_MS = 30 * 60_000;

// 探測結果 cache 起來：Expo Go／dev client 沒有這個原生模組，也根本不吃更新
let cached: any | null | undefined;
function loadUpdates() {
  if (cached !== undefined) return cached;
  try {
    const { requireOptionalNativeModule } = require('expo-modules-core');
    if (!requireOptionalNativeModule('ExpoUpdates')) return (cached = null);
    const U = require('expo-updates');
    // isEnabled 是 false 的是開發版（跑 Metro），檢查更新只會丟錯
    cached = U?.isEnabled ? U : null;
  } catch { cached = null; }
  return cached;
}

let ready = false;      // 已經下載好、等待套用
let checking = false;
let lastCheck = 0;

async function check() {
  const U = loadUpdates();
  if (!U || ready || checking) return;
  // 一天切前景很多次，每次都打 Expo 的伺服器沒必要；10 分鐘內只問一次
  if (Date.now() - lastCheck < 10 * 60_000) return;
  checking = true;
  lastCheck = Date.now();
  try {
    const r = await U.checkForUpdateAsync();
    if (r?.isAvailable) {
      const f = await U.fetchUpdateAsync();
      if (f?.isNew) ready = true;
    }
  } catch { /* 沒網路或伺服器沒回應：下次回前景再試，不吵使用者 */ }
  finally { checking = false; }
}

async function apply() {
  const U = loadUpdates();
  if (!U || !ready) return;
  try {
    track('ota_reload');
    // 重新載入等於把這個 JS 環境整個丟掉，還沒送出的事件會跟著消失
    await flushAnalytics();
    await U.reloadAsync();
  } catch { /* 重新載入失敗就留到下次冷啟動，那時一樣會套用 */ }
}

/** 在 App 最外層呼叫一次，回傳取消訂閱的函式 */
export function watchUpdates(): () => void {
  if (!loadUpdates()) return () => {};
  let leftAt = 0;
  // 冷啟動那次 expo-updates 自己會檢查，但它下載好的那包要下一次冷啟動才用；
  // 這裡也查一次，ready 起來之後下一次「離開夠久再回來」就能套用
  void check();
  const sub = AppState.addEventListener('change', (st: AppStateStatus) => {
    if (st === 'background') { leftAt = Date.now(); return; }
    if (st !== 'active') return;
    const away = leftAt ? Date.now() - leftAt : 0;
    leftAt = 0;
    if (ready && away >= AWAY_MS) { void apply(); return; }
    void check();
  });
  return () => sub.remove();
}
