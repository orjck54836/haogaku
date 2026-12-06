import { NativeModules, Platform } from 'react-native';
import Constants from 'expo-constants';
import { analyticsEnabled } from './analytics';

/**
 * Meta（FB／IG）廣告的安裝歸因。
 *
 * ## 為什麼要裝
 *
 * 沒有 SDK 時 Meta 看不到誰真的裝了 App，「應用程式推廣」只能照點擊優化——
 * 找到的是愛點連結的人，不是會裝、會留下來的人。預算少的時候這差很多。
 * 安裝和開啟（fb_mobile_activate_app）由 SDK 自動回報——但原生層的自動初始化和自動回報都先關著，
 * 由 metaInit 讀到使用者的分析選擇後才打開，這裡另外補一個我們自己的事件：完成第一堂課，
 * 之後可以改成照「會留下來的人」優化。
 *
 * ## 不收 IDFA、不跳「允許追蹤」視窗
 *
 * advertiserIDCollectionEnabled 關掉、也不設 NSUserTrackingUsageDescription：
 * 歸因走 Apple 的 SKAdNetwork／Meta 的 AEM，資料晚一點、粗一點，但新人一打開 App
 * 不會被一個系統視窗嚇走，審查也單純。
 *
 * ## 載入方式：探測過才 require
 *
 * 這個套件用的是舊式 NativeModules，不是 expo 模組，所以不能用 requireOptionalNativeModule 探。
 * 而且它的 index 一載入就會 `new NativeEventEmitter(NativeModules.FBAccessToken)`——
 * 模組不在時那一行在 iOS 會直接丟錯，只包 try/catch 不夠（CLAUDE.md 寫的 expo-notifications 那個坑）。
 * 所以先確認載入時會碰到的幾個模組都在，才 require。
 * 舊版 App、Expo Go、還沒重 build 的 dev client 都沒有這些模組，一律安靜略過。
 */

type Fbsdk = typeof import('react-native-fbsdk-next');

// 套件 index 載入時會用到的原生模組，缺一個 require 就可能丟錯
const PROBE = ['FBAccessToken', 'FBAppEventsLogger', 'FBSettings'];

let cached: Fbsdk | null | undefined;

function loadFbsdk(): Fbsdk | null {
  if (cached !== undefined) return cached;
  try {
    // 原生模組是 autolink 進來的，有沒有填 Meta App ID 都會在；沒填 ID 的 build 呼叫 SDK
    // 可能在原生層出事，所以多看一個旗標：app.config.ts 只在有 ID 時才設 metaEnabled
    if (!Constants.expoConfig?.extra?.metaEnabled) return (cached = null);
    if (Platform.OS !== 'ios' || PROBE.some(m => !NativeModules[m])) return (cached = null);
    cached = require('react-native-fbsdk-next') as Fbsdk;
  } catch {
    cached = null;
  }
  return cached;
}

/**
 * 冷啟動時呼叫一次。
 * 選了「不要分析我」的人連安裝和開啟都不回報：那個開關說的是「不要分析我」，不分是誰在分析。
 */
export function metaInit(optedIn: boolean) {
  try {
    const sdk = loadFbsdk();
    if (!sdk) return;
    sdk.Settings.setAdvertiserIDCollectionEnabled(false);
    sdk.Settings.setAutoLogAppEventsEnabled(optedIn);
    sdk.Settings.initializeSDK();
  } catch {
    // 歸因失敗不影響使用者
  }
}

/** 完成第一堂課。用 Meta 的標準事件「完成教學」，廣告管理員才選得到它當優化目標 */
export function metaFirstLesson() {
  try {
    const sdk = loadFbsdk();
    if (!sdk || !analyticsEnabled()) return;
    sdk.AppEventsLogger.logEvent(sdk.AppEventsLogger.AppEvents.CompletedTutorial);
  } catch {
    // 歸因失敗不影響使用者，安靜放掉
  }
}
