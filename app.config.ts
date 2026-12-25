import { ExpoConfig, ConfigContext } from 'expo/config';

// 沿用 app.json 的設定，只覆蓋需要的欄位
const googleScheme = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME
  || 'com.googleusercontent.apps.816924704019-ku81u20vmkg1cb47jdphgoa8tbto7j8c';

/**
 * EAS Update（空中更新）的設定**留在 app.json**：`updates.url` 和 `runtimeVersion`。
 *
 * `runtimeVersion` 用 **fingerprint**，不是 appVersion。
 * appVersion 的意思是「所有 1.0.0 的 build 都吃同一包更新」——我們一旦裝了新的原生模組
 * 卻忘了改版號，更新就會推到一個沒有那個模組的 binary 上，變成啟動即死
 * （見 CLAUDE.md「新裝的原生模組不要頂層 import」，同一個坑）。
 * fingerprint 會把原生相依算進去，原生層一變、指紋就不同，舊 build 自然收不到那包更新。
 *
 * **expo-updates 只在正式 build 生效**，Expo Go 和 dev client 照常跑 Metro。
 * 純 JS／樣式／圖片的修正可以 `eas update --branch production` 推給已安裝的測試者；
 * 動到原生（新套件、權限、icon、splash）一律還是要重新 build。
 */
/**
 * Meta（FB／IG）廣告 SDK，見 src/lib/metaAds.ts。
 * ID 從環境變數讀（EAS 的 production 環境要設這兩個），沒設就不加 plugin、metaEnabled 為 false，
 * JS 那邊就不會碰 SDK——原生模組照樣會被 autolink 進來，沒有 App ID 時呼叫它不保證安全。
 * 不設 iosUserTrackingPermission：不收 IDFA、不跳「允許追蹤」視窗，歸因走 SKAdNetwork／AEM。
 */
const metaAppId = process.env.META_APP_ID;
const metaClientToken = process.env.META_CLIENT_TOKEN;
const metaEnabled = !!(metaAppId && metaClientToken);

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: '皓學日語',
  slug: config.slug ?? 'haogaku-app',
  // 版號**只寫在 app.json**。這裡原本也寫了一份，改版號時只改 app.json
  // 會被這裡蓋掉，build 出來還是舊版號——而 App Store 不收重複的版號，
  // 要一路跑到上傳失敗才看得出來。上面的 ...config 已經把 app.json 的帶進來了
  // 固定淺色：品牌是米白＋酒紅，不跟系統深色模式
  userInterfaceStyle: 'light',
  ios: {
    ...config.ios,
    bundleIdentifier: 'com.formaglobal.haogaku',
    supportsTablet: false,
    usesAppleSignIn: true,
    infoPlist: {
      ...(config.ios?.infoPlist ?? {}),
      ITSAppUsesNonExemptEncryption: false,
      // 沒有這段，iOS 會在開啟相簿的瞬間直接閃退（而且審查也會退件）
      NSPhotoLibraryUsageDescription: '皓學日語需要讀取相簿，讓你挑一張照片當大頭照，或做成單字圖鑑。',
      // 不寫的話會是 expo-image-picker 的英文預設值
      NSCameraUsageDescription: '皓學日語需要使用相機，讓你拍一張照片做成單字圖鑑。',
      // App Store 頁面的「語言」欄是從 binary 裡讀的，不是在 App Store Connect 填的：
      // 包裡沒有任何 .lproj 時就退回開發地區，而 Expo 範本預設是 en，商店頁就寫「英文」。
      // 這裡改開發地區，下面的 locales 再產出 zh-Hant.lproj，兩邊都指向繁中
      CFBundleDevelopmentRegion: 'zh-Hant',
      CFBundleLocalizations: ['zh-Hant'],
    },
    // expo-store-review 在原生評分視窗叫不出來時（例如 iOS 一年三次的上限已滿）
    // 會用這個網址退回商店頁。id 和 eas.json 的 ascAppId 是同一個。
    //
    // 加這一行會讓 fingerprint 變掉（app.config.ts 是指紋的輸入），所以當初先關著，
    // 等「反正要重新 build」的那一次再打開——就是加評價星星卡送 TestFlight 這一次。
    appStoreUrl: 'https://apps.apple.com/tw/app/id6830791694',
  },
  // 產出 zh-Hant.lproj。只放 App 名稱就夠——商店判斷語言看的是 .lproj 存不存在，
  // 介面文字本來就寫死繁中，不走系統的在地化
  locales: {
    'zh-Hant': { CFBundleDisplayName: '皓學日語' },
  },
  extra: { ...config.extra, metaEnabled },
  android: {
    ...config.android,
    package: 'com.formaglobal.haogaku',
  },
  plugins: [
    ...(config.plugins ?? []),
    'expo-apple-authentication',
    // App 內購買（StoreKit 2）。只有 config plugin，JS 那邊一律走 src/lib/iap.ts 的
    // 探測式載入——裝了套件但沒重 build 的 dev client 不該一啟動就死
    'expo-iap',
    // 啟動畫面。沒有這段 app.json 也沒有 splash 設定，開啟會是一片純白，
    // 接著跳到 App.tsx 等字型的米白底——白閃一下再換色很廉價。
    //
    // 背景色和 App.tsx 字型載入中那一屏同一個米白（theme 的 cream），
    // 整段啟動看起來就是同一塊底色上換內容，沒有閃白。
    //
    // 只設 config plugin、**不在 JS 裡 import expo-splash-screen**：
    // 它是原生模組，頂層 import 會讓沒重 build 的 dev client 一啟動就死
    // （見 CLAUDE.md「新裝的原生模組不要頂層 import」）。
    // 靜態啟動畫面不需要 JS API，字型載入中那一屏已經接得上。
    ['expo-splash-screen', {
      image: './assets/splash-icon.png',
      backgroundColor: '#F8F3EA',
      // contain＋200pt：logo 本身是 1024 見方滿版的，不限寬會鋪到整個螢幕
      resizeMode: 'contain',
      imageWidth: 200,
    }],
    ['expo-speech-recognition', {
      microphonePermission: '皓學日語需要使用麥克風，讓你用說的和 AI 練習日語會話。',
      speechRecognitionPermission: '皓學日語需要使用語音辨識，把你說的日語轉成文字。',
    }],
    // 填好 Google 設定後才啟用，未設定時不影響啟動
    ...(googleScheme ? [['@react-native-google-signin/google-signin', { iosUrlScheme: googleScheme }] as [string, any]] : []),
    ...(metaEnabled ? [['react-native-fbsdk-next', {
      appID: metaAppId, clientToken: metaClientToken, displayName: '皓學日語',
      // 原生層先全關，等 JS 讀到「不要分析我」的選擇才初始化（metaInit）：
      // 開著的話 SDK 會在 JS 跑起來前就送出第一次開啟，選了不要分析的人也會被記到
      isAutoInitEnabled: false,
      autoLogAppEventsEnabled: false,
      advertiserIDCollectionEnabled: false,
    }] as [string, any]] : []),
  ],
});
