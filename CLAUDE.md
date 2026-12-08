# 皓學日語

給台灣人的日語學習 App。React Native 0.88 / Expo SDK 58 / Firebase / Claude API。
介面文字一律**繁體中文**，程式註解也用中文，而且**寫原因不寫動作**（「為什麼這樣做」比「這段在做什麼」有用）。

## 驗證一定要跑完三段

少一段就會漏東西，這是實際踩出來的：

```bash
npx tsc --noEmit                    # 1. 型別（functions/ 要另外在該目錄再跑一次）
npx expo export --platform ios      # 2. 打包：抓 require 路徑、循環相依、資源有沒有進 bundle
npx expo start --go --ios           # 3. 模擬器實跑 ← 版面問題只有這段抓得到
```

**第 3 段不能跳過。** 這個專案絕大多數的真實缺陷（圖片撐破卡片、白字讀不到、
面板沒撐到底、Pill 被擠成直排）前兩段全部顯示通過。

Metro 要背景跑並導到 log 檔再輪詢——直接接 `| tail` 會卡住，因為 dev server 不會結束。
用完記得 `pkill -f "expo start --go"`。

## 設計系統

`src/theme.ts` 檔頭有四條規則，改版面前先讀。摘要：

1. **圓角要大**。卡片 `lg`(24)／`xl`(28)，按鈕和標籤一律 `pill`。不要出現小圓角
2. **層次靠「殼」**：`Screen shell` 深色底 → `WineCard` 彩色大卡 → `Sheet` 白面板用大圓角往上疊
3. 標題用重字重（800）＋負字距；中日文混排負字距給 -0.3 就好
4. 一個畫面只有一塊飽和色鋪滿，其餘是白、淺灰、黑

日文內容一律用明體（`fonts.serifMedium`／`serifRegular`），中文 UI 用系統字。

## 照片

87 個主題全部有圖，共 90 張（含 `basics` 和兩張介面用圖），登記在 `src/ui/images.ts`。

挑圖的兩條**硬規則**，和完整的來源表、39 筆否決紀錄都在
[`assets/topics/CREDITS.md`](assets/topics/CREDITS.md)：

1. **不要可辨識的人臉**（Pexels／Unsplash 的授權不含肖像權）
2. **不要可辨識的第三方商標**

搜尋頁的文字描述**看不出**這兩件事，每張都要下載下來親眼確認。
最常踩到的第三類是**拍錯國家**（中國、義大利、德國、泰國的場景混進日語 App）。

拍不到本體的主題（自我介紹、道謝、相槌）用**意象相近的物件**：名片、封蠟信、耳機。

## 已知的版面陷阱

都踩過一次，寫在 `src/ui/index.tsx` 的註解裡：

- **鋪底的 `<Image>` 一定要給 `width`/`height`**，只下四邊 inset 會照圖片內建尺寸放大成局部特寫
  （同一類問題：`aspectRatio` 下在 `<Image>` 上不生效，要放外層 `View`）
- **`height: '100%'` 需要父層有確定高度**，靠 padding 撐出來的 auto 高度算不出百分比
- **父層有左右 padding 時，絕對定位子層的 `width: '100%'` 算的是內容區寬度**，右邊會露出一條底色
- **沒有裝漸層套件**。不要用多層矩形模擬漸層，邊界在實機上是看得見的灰帶；遮罩一律單層平光
  （真的需要漸層時用 `react-native-svg` 的 `RadialGradient`／`LinearGradient`，那是真漸層，例：`ui/JlptFab.tsx` 的玻璃球）
- **`TopBar` 的左右欄固定 44pt**，只能放 44pt 的圓形元件，塞寬的 Pill 進去字會變直排
- `ImageBackground` 在 RN 0.88 已棄用，用 `View` + 絕對定位的 `Image`

## 新裝的原生模組不要頂層 import

`expo-*` 這類有原生模組的套件，**用到才 require，而且 require 之前先探原生模組在不在**：

```ts
import { requireOptionalNativeModule } from 'expo-modules-core';

// 探測結果 cache 起來：這種函式常常被放在 render 的判斷式裡
let cached: any | null | undefined;
function loadX() {
  if (cached !== undefined) return cached;
  try {
    // 找不到回 null、不丟錯。確定在才 require，throw 就不會發生
    if (!requireOptionalNativeModule('ExpoX')) return (cached = null);
    cached = require('expo-x');
  } catch { cached = null; }
  return cached;
}
```

**只包 try/catch 不夠。** `expo-notifications` 就這樣漏過去：它的 index 在載入時會一口氣
抓一整排原生模組（`ExpoPushTokenManager`、channel、scheduler…），實際炸掉的是推播 token
那個，而那個 throw 沒有留在我們的 try 裡，變成 uncaught 直接白畫面。
探測要探「這個套件載入時會用到的」模組名，不是只探你自己要呼叫的那個。

**載入判斷不要寫在 render 的判斷式裡**，在 `useEffect` 裡問一次存進 state：
在 render 裡丟錯是整頁白掉，在 effect 裡最多是那一列不顯示。

原因：這種套件在 import 當下就會 `requireNativeModule`。原生模組是編進 binary 的，
`npx expo install` 不會讓它出現在**已經裝在手機上的 dev client** 裡，
於是 app 一啟動就死在「Cannot find native module 'ExpoXxx'」——整個打不開，
不只是那個功能壞掉。（`expo-store-review` 就這樣炸過一次。）

而且**模擬器的 Expo Go 驗不出來**：Expo Go 內建了大部分 expo 模組，一切正常；
裝 dev client 的實機才會炸。裝新的原生套件後要嘛重新 build dev client
（`npx expo run:ios` 或 EAS），要嘛確保程式在模組不存在時能安靜降級。

## 內容

- **課程**：`src/content/generated/lessons.json`，**初級 261 堂＋進階 261 堂**（87 主題 × 3），兩階都齊了。
  產生要 `ANTHROPIC_API_KEY`（console.anthropic.com 發的 `sk-ant-api03-`，
  Claude Code 的登入憑證不能用）：`npm run generate-lessons -- --levels=L3`
- **流行語**：`src/content/slang.ts`，100 個，每天輪一個。
  含漢字的要填 `kana`（平假名讀音），假名詞不用——詞形本身就是讀音
- **主題**：`src/content/topics.ts`。`topicNumber()` 的編號是畫面上的身分，
  順序改了編號就會變，**不要拿它當資料的 key**，key 一律用 `topic.id`
- **讀物**：`src/content/readings.ts`，41 篇，四類：小說／隨筆／文化／**時事**。
  文章全部**自己寫**，不收青空文庫或任何現成作品——
  授權乾淨，而且明治大正的文體學了用不出去。寫作的三條約束寫在檔頭。
  完成紀錄也進 `progress.completed`，但 id 有 `read-` 前綴，統計「完成課程」時
  要用 `isReadingLesson()` 排掉，不然數字會灌水。
  `photo` 共用 `images.ts` 的主題照片，但**每篇要不同張**——重複了列表掃下來像同一篇。
  **時事**（11 篇，`genre: 'news'`，id 都是 `news-` 開頭）事實取自公開報導、句子一律重寫，
  不確定的用「〜そうです」「〜見通しです」收——後來翻盤文章也不會變成錯的。
  題目要挑講得出制度或背景的，不挑當週突發：三個月後點進來還得讀得到東西。
  取材月份寫在每篇的 `hook` 裡，整批換比逐篇修容易

## 日檢考前專區

`src/content/jlpt.ts`（內容）＋ `JlptScreen`（各級重點＋測驗入口）＋ `JlptQuizScreen`。入口有兩個：首頁右下角的浮動按鈕（`ui/JlptFab.tsx`，不管捲到哪都看得到），和首頁「功能一覽」裡的「検」那格（有新內容時掛「新」）。
內容**每天慢慢加**，往陣列尾巴補、帶 `added` 日期（三天內顯示「新」）。寫題規則在檔頭，最重要的兩條：
**`choices[0]` 是正解**（畫面會打亂），以及**錯誤選項必須確定是錯的**——兩個說法都通的選項會讓答對的人被判錯。
題目 id 是作答紀錄的 key（`progress.jlpt`），發出去就不要改。
題型照正式考試分八種（`jlptTypes`：漢字讀法、表記、文脈規定、近義替換、用法、文法、句子重組 ★、讀解），
`q` 裡用［］標底線、★ 標重組的位置，讀解的文章放 `passage`。用法只從 N4 起出（N5 正式考試沒有）。
句子重組寫完要把四塊換著排一遍，別的排法也通就換題。
**必考單字**（`jlptWords`，每級 100 個，畫面每頁 10 個，超過 7 頁時頁碼退成「3 / 10」）只挑中文看漢字會猜錯、或常被放在同一題當陷阱的詞，陷阱寫在 `note`；收藏走 `SaveButton`，存的是 `ja`，`source` 是「日檢 N3」。聽解沒做：TTS 不像考場錄音。XP 只在每題第一次答對給（`JLPT_XP`，記在 `progress.jlptXp`）。

## 單字本的自己加單字

使用者手打一個單字或句子，後端 `aiExample` 回讀音、中文意思和**一句**例句
（`src/lib/ai.ts` → `functions/src/index.ts`）。幾個決定的原因：

- **快取查在扣額度之前**。共用快取在 `examples/{sha1(詞條|程度)}`，
  「ありがとう」這種高頻詞全 app 只打一次 API；命中的那次沒花錢，扣額度等於在
  懲罰選了熱門字的人。代價是擋不住「一直查同幾個字」，但那本來就免費。
  這個 collection 對 client **讀寫全關**——開放讀等於讓人跳過額度撈別人產生過的內容。
- **不在後端判斷「這是不是日文」**。純漢字的中文和日文漢字詞分不開
  （「中文」和「勉強」長得一樣），怎麼寫都會錯一邊。只擋掉完全沒有日文字元的輸入，
  其餘交給模型正規化：打中文回對應的日文說法，寫法不自然就修。
  **存進單字本的是回傳的 `ja`，不是使用者打的字**。
- **例句是空的就不寫快取**。寫了的話那個詞永遠拿不到例句，重試也只會讀到那筆空的。
- **查無此字要退額度**。模型回 `found: false`（亂打、拼錯到認不出、日文根本沒這說法）時
  `refundQuota()` 把剛扣的那次還回去——查不到的結果對使用者沒有價值，扣他一次等於罰他打錯字。
  API 的錢我們還是付了，但那是成本問題，不該轉嫁到額度上。這種結果**也不寫快取**：
  模型有可能看走眼，下次重查該有機會翻盤。畫面要說「查無此單字或用法」，
  不要說成「產生失敗、請重試」——重試只會再查一次同樣查不到的字。
- **快取 key 帶版本**（目前 `v2`）。改過例句的句數或 prompt 之後，
  不帶版本的話舊格式會一直被回出來。

`Word` 的 `kana`／`examples` 是**選填**，舊資料不必遷移。重試走 `fillWord`，
只補內容不動 `box`／`due`——動了複習進度會歸零。

語音**只有點了才唸**，不預先合成：一句日文約 30 字 ≈ NT$0.029，
是產生這一筆例句本身的 20 倍。

## 等級與 XP

`src/lib/rank.ts`。兩個容易混的概念，命名上分開了：

- **日語程度**（`LevelId`）：使用者自己選的難度，只有**兩階**——初級（N5〜N4）和進階（N3〜N2）。
  切換入口在**主題頁**上方的 `LevelTabs`（不在「我的」——它影響的是主題頁的
  「進階」標記和課程內容的難度，要調完就看到結果）。

  **id 仍然是 `L2`／`L3`，不要改名**。原本是 L1〜L4，但只有兩份內容，L1 降級抓 L2、
  L4 降級抓 L3，四格裡有兩組畫面一模一樣。砍成兩階時沿用舊 id，是因為改名要動
  lessons.json 的 498 筆 key、Cloud Functions 和所有已存的使用者資料。
  舊資料的 L1／L4 在 `data.tsx` 的 `migrateLevel()` 搬到 L2／L3，
  後端 `parseLevel()` 也會把舊 App 送上來的 L1／L4 收斂掉。

  **手寫的「基本說法」只有初級那一階**（`curriculum.ts` 的 `handwritten`：
  地鐵、便利商店、餐廳、飯店四個主題）。它走 `Lesson.basicSteps`，
  由 `useLesson` 只在初級時採用，進階一律用產生的——
  直接塞進 `steps` 的話這四個主題切程度會看到一模一樣的 N5 句子。
- **段位**（`Rank`，Lv.1〜10）：XP 換來的成就，畫面上寫「Lv.3 辛」，十天干從癸（Lv.1）爬到甲（Lv.10），甲最高。
  段位章一律用 `src/ui/RankSeal.tsx`（越高段越華麗：灰→酒紅→金環→金底光暈→墨底雙環），不要用通用的 `Seal` 配固定色。
  段位的露出點：首頁頂列下方一條（`RankStrip`）、課程完成頁（沒升段時一條 `RankRow`）、「我的」、排行榜

XP 依難度加權，不是每堂課都一樣：基本說法 ×1，道地說法 ×1.3，情境練習 ×1.6，
AI 會話 ×2，主題標為進階（`minLevel: 'L3'`）再 +15%。三堂給一樣的分等於在獎勵只刷基本說法。
改 XP 一律改 `rank.ts`，不要在畫面裡寫死數字（ReportScreen 的「+30 XP」就犯過這個錯）。

## 排行榜

公開資料在 Firestore 的 `leaderboard/{uid}`，**和 `users/{uid}` 分開**——
users 裡有單字本、學習目標、自我介紹，不能為了做榜單就整份開放。
規則用 `hasOnly` 鎖住欄位，改 client 也塞不進 email 之類的東西。

改過 `firestore.rules` 一定要部署，不然排行榜只會顯示「還沒啟用」：

```bash
firebase deploy --only firestore:rules
```

推送時機有兩個，**兩個都需要**：`commit()`（有變動時）和**載入完成後那一次**。
只靠 commit 的話，既有使用者會一直不在榜上，直到他下次賺到 XP。
退出排行榜要主動 `deleteDoc`，只停止更新的話他會永遠卡在最後一次的分數。

## 評價彈窗

`src/lib/review.ts` ＋ `useReviewPrompt(active)`。**兩段式**：先自己問一句，
說喜歡才叫原生評分視窗，說有意見就導去 LINE。原因是 iOS 一年只准跳三次原生視窗，
跳給不爽的人等於浪費額度又換來一顆星。

只掛在「剛完成一件事」的畫面（課程完成頁、讀物讀完、**AI 會話拿 75 分以上的分析頁**），不要在啟動時問。
時機規則（2 堂課或讀物以上、間隔 30 天、一輩子 3 次；原本 5 堂沒人走到）全部集中在 review.ts，不要散出去。

第一段**不要用星星**。自己畫五顆星、只把 4〜5 星送去商店，就是 Apple 5.6.1 和
Google Play 在抓的 review gating；星數留給系統視窗。

**課程完成頁例外**：另有常駐的五顆星（`src/ui/StarReview.tsx`），還沒點過的人每堂都看得到，
點過一次（`review.rated`）才收起來。兩條紅線：**點幾顆都直接開商店的撰寫評論頁**（不分流、
不導 LINE），文案**不拿任何好處換**。不走 `requestReview()`：一年三次、被吞掉時畫面不知道，
常駐的入口點了沒反應就是壞掉。訪客要綁定的那一次評價讓位
（卡片沒 render 就不燒額度）。漏斗事件：`review_prompt_shown` → `review_answer`。

## 官方連結

`src/content/links.ts`，網站／LINE／IG 都在這裡，畫面只讀不寫死。
`url` 留空的項目會自動從畫面消失，所以要加新平台可以先補一筆再補網址。
官網那一列用 `image`（`assets/logo.png`）而不是 Ionicons——通用的地球圖示
和 LINE、IG 擺在一起，看不出哪個才是「我們自己」。

## 開銷

模擬器截圖很貴（一張約 2k token，而且會一直留在對話裡被重複計費）。
驗證時用 `scale: 0.4`，只截關鍵畫面；大量比對圖片這種工作交給 subagent，
中間過程才不會佔住主對話。

## 首頁版面

由上到下：段位條 → ゆい的一行橫幅（有訊息時）→ 酒紅「下一站」→ 白面板：新手三步（新人）→
**功能一覽**（八格：五十音、單字複習、AI 會話、日檢、讀物、流行語、御神籤、排行榜）→ 為你推薦 → 評價卡 → 今日精選（今日讀物＋流行語）。

**每個功能在首頁只出現一次。** 2026-12-02 整理前，下一堂課出現三次、AI 會話三次、複習和日檢各兩次，
十三個區塊裡一半是重複的入口，結果反而看不出 App 有什麼。「今天有事」用格子右上角的標記講
（待複習數、日檢「新」、籤沒抽），不要再加一份「今日計畫」清單或深色殼裡的提示條。
新功能要上首頁，先問能不能是功能一覽的一格。

## 分頁（底部 tab）

六格：首頁、主題、讀物、AI 教練、單字本、我的。**六格是上限**——
每格只剩約 65pt，標籤字級已經壓到 10pt 才讓「AI 教練」排得下一行，
再加第七格就會換行或截斷。要再放新功能，先想清楚拿掉哪一個。

排行榜不在 tab 裡，入口是「我的」最上方那張酒紅卡。它是偶爾看一次的東西，
但入口必須是色塊——之前只做成區塊標題右邊的一行小字，實測會被整個滑過去。

## 付費

`src/content/plans.ts` 定義方案，`PlansScreen` 是畫面。一條原則：
**沒有用到 AI 的東西一律免費**（課程、讀物、五十音、單字複習、排行榜、
等級、成長曲線），付費買的只有 AI 次數和語音次數。

成本結構（匯率 NT$31.5）：會話用 claude-haiku-5-5（$0.10/$0.50 per MTok），
一則回覆約 3000 input ＋ 吃滿 700 output ≈ **NT$0.0205**，
一份會話分析 ≈ **NT$0.0425**（吃整份逐字稿，output 上限 2000）——**是一則回覆的兩倍**。
Chirp3-HD 語音一句日文約 30 字 ≈ **NT$0.029**，和一則回覆差不多，
但語音額度給得比 AI 多一個量級，所以總成本裡語音仍然佔大頭。

**月費不等於入袋。Apple 抽 30%，而且台灣定價含 5% 營業稅：NT$150 實際只拿到 NT$100。**
這一條以前整個漏算，毛利因此高估一倍以上。申請 App Store 小型企業方案
（年營收 100 萬美元以下）抽成降到 15%，入袋變 NT$121，不用改程式。

## 語音算字元，不算次數

Google 按字元收費，播一個 5 字的單字和一句 60 字的例句成本差 12 倍。
舊版記「每天 600 次」，乘 30 天是 NT$520 的成本，而月費 NT$150——用好用滿會賠。
現在後端 `PLAN_ALLOWANCE` 用**每月字元**，額度和成本同一個單位，最壞情況算得出來：

| 方案 | AI 文字 | 語音 | 用滿月成本 | 入袋 | 利潤 |
|---|---|---|---|---|---|
| 訪客 | 5 次/天 | 500 字 | NT$3.6 | 0 | −3.6 |
| 免費 | 10 次/天 | 8k 字 | NT$14.4 | 0 | −14.4 |
| 標準 | 60 次/天 | 40k 字 HD | NT$74.7 | 100 | +25.3（25%）|
| 無限 | 150 次/天 | 100k 字 HD | NT$186.6 | 233 | +46.7（20%）|

付費方案用好用滿還是賺，但毛利是 25%／20%。免費和訪客用滿一定虧，那是獲客成本：
**1 個標準訂戶的淨利養得起 1.8 個「天天用滿」的免費使用者**。

免費額度 2026-12-01 從「半場會話」（5 次＋3k 字）放回 10 次＋8k 字：商業目標是累積免費用戶賣廣告，
留存比訂閱轉換率重要，而上線一個月實測全站平均每人每月只花 NT$0.31。
砍半時的理由（打平要 40% 轉換率）是把訂閱當主要收入在算，前提不成立。

**不要開 `minInstances`。** 以前 `aiChat` 常駐 1 個實例，2026-11 一個月 27 天計費 211 萬秒，
同期只服務 160 次會話——Cloud Functions 帳單幾乎全是它，其他 12 支加起來不到 0.3%。
冷啟動改由會話頁打開時送 `warmChat()`（`aiChat` 帶 `warm: true`，不扣額度、不叫 AI）預熱。

**會話分析另外限次**（`PLAN_ALLOWANCE` 的 `reportsPerDay`，免費 1／標準 10／無限 20）。
分析和會話共用 `aiPerDay` 的桶但成本是兩倍：次數全拿去產分析的話，
標準一個月成本 NT$114（虧 14）、無限 NT$286（虧 53），而且不需要惡意——
一個很認真複盤的人就做得到。份數用完不影響會話，錯誤訊息要講清楚是哪一個用完了。

兩條省錢的設計：

- **音色不分方案**。所有人（含訪客）共用同一條 `VOICES` fallback 鏈，Chirp3-HD 打頭。
  以前免費走 Neural2 省一半，但那等於把「聽起來自然」做成付費功能；付費賣的是用量。
- **額度用完不擋，降級**。`aiSpeak` 回傳 `audio: null`（不是丟錯），
  手機端 `speakJa` 自己改用內建語音——使用者還是聽得到，只是音色退一階。
  用 throw 的話畫面會跳錯誤，對一個「還能用」的降級太吵。

`plans.ts` 的數字只負責**顯示**，真正的額度在 `functions/src/index.ts` 的 `PLAN_ALLOWANCE`。
兩邊要一起改，不然畫面會承諾後端不給的東西。

## 方案資格只信 `entitlements/{uid}`

後端判斷方案時**只讀 `entitlements/{uid}`，不讀 `users/{uid}`**。
後者是手機寫上去的，改個 client 就能把自己變成無限方案。
`firestore.rules` 把 entitlements 的寫入對所有人關閉（本人也不行），
只有 Cloud Functions 用 admin SDK 寫得進去。

**升級當下要重置當天的 AI 次數**（`resetQuotaOnUpgrade()`）。次數用完、當場決定付費
是最常見的購買時機，讓免費版用掉的 10 次跟著進新方案，等於他買的是「標準方案的剩下那一段」。
只在方案真的往上跳的那一次重置——不比較舊方案的話，「還原購買」重打幾次就能洗掉當天用量。
語音額度不跟著重置：它按月算，重置等於每次升級多送一整個月的字元，而語音才是成本大宗。

`allowanceOf()` 的 `entCache` 是**每個實例自己的 Map**，`verifyPurchase` 的
`entCache.delete()` 只清得掉它自己那一個，`aiChat` 跑在別的實例上只能等自己的快取過期。
所以 TTL 壓到 10 秒：那個數字就是「剛付完錢的人要等多久才吃得到新額度」。

**iOS 的訂閱已經接上**（`expo-iap` ＋ `verifyPurchase`）：收據送到 Cloud Functions，
用 App Store Server API 查證過**才由後端**寫 `entitlements/{uid} = { plan, expiresAt }`。
`profile.plan` 永遠只拿來顯示畫面。Android 還沒接，那邊目前每個人都是 free。

`verifyPurchase` 擋匿名帳號：訂閱綁在訪客 uid 上，換一台手機就沒了。
所以**審查員要測購買必須先綁定帳號**，送審備註要寫這件事。

## 錯誤與付款紀錄

四份紀錄，各管一段，對不上的時候擺在一起看（後台 `public/admin` 可以用 uid 或交易編號一次查三份）：

| collection | 誰寫 | 記什麼 | 保存 |
|---|---|---|---|
| `storeNotifications` | Apple → `appStoreNotifications` | Apple 告訴我們什麼（含價錢、退款時間） | 永久，刪帳號不刪 |
| `subscriptionEvents` | 後端 | 我們因此做了什麼（開通、續訂、退款、扣款失敗…） | 永久，刪帳號不刪 |
| `clientLogs` | 手機 | JS 錯誤、沒接住的 Promise、購買失敗的 StoreKit 步驟紀錄 | 90 天（TTL） |
| Cloud Logging | 後端 | `[ALERT]` 開頭的是要有人去看的 | 30 天 |

- **Apple 的通知不驗簽章，改成拿裡面的 transactionId 回頭問 App Store Server API**，
  內容一律以 API 回的為準。偽造的通知最多只能讓我們多對帳一次。理由寫在 `appStoreNotifications` 上面。
- 方案判斷手機和通知共用 `syncEntitlement`，不要各寫一份。
- 冷啟動對帳**不要拿掉**：通知可能沒設定、可能送丟。
- 原生層閃退抓不到（沒裝 Sentry，理由見 `errlog.ts` 檔頭）。

三個要在後台手動設定一次的東西（不是程式，部署不會帶上去）：

1. **App Store Connect → App →「一般」底下的「App 資訊」→ 往下捲到「App Store 伺服器通知」**，
   正式和沙盒兩格都填 `https://asia-east1-haogaku-60c56.cloudfunctions.net/appStoreNotifications`，
   版本選「第 2 版」。網頁上**沒有**測試按鈕：測試通知要打 App Store Server API 的
   `requestTestNotification`，成功的話後台「Apple 通知」那塊會多一筆 TEST。
2. **警報**：Google Cloud Console → Logging → Logs Explorer，在上方的查詢框貼
   `resource.type="cloud_run_revision" AND "[ALERT]"` → 執行 →「動作」→「建立記錄快訊」，
   通知管道選 email。不加 `severity`：沒把握 console.error 一定被標成 ERROR，
   標錯了警報永遠不響；`[ALERT]` 只有 `alertLog()` 會寫，不會誤報。`alertLog()` 只用在真的要人處理的錯，不要拿來記雜訊。
3. **clientLogs 的 TTL**：Firestore → TTL →「建立政策」，collection group `clientLogs`、欄位 `expireAt`。
   之前的舊紀錄沒有這個欄位，不會被刪。

## 營運後台（使用者與留存）

`public/admin` 除了成本和紀錄，還有使用者、學習、付費、趨勢與留存。數字來自兩支後端：

- **`adminStats`**：當下即時算（Auth 帳號、users 學習資料、entitlements、檢舉）。
  users 規則只開給本人，所以彙總在後端做、只回數字，不為後台把 users 開給 admin。
- **`dailySnapshot`**：每天台北 23:50 存 `dailyStats/{日期}`（數字）和 `dailyActive/{日期}`（uid 名單，連 admin 都讀不到）。
  Auth 只記得「最後一次」活躍，**沒存的那天事後補不回來**，所以排程不要停。
  留存是拿第 C 天的新人名單和第 C+N 天的活躍名單取交集，寫回 C 那一天的文件。
  後台的「立刻存今天的快照」只能存今天，過去的日子算不出來。

**每日提醒**是手機本機排程，後端沒有發送紀錄。後台「提醒」那段的數字全是手機回報的
（`reminders.ts` 的 `reportStatus` → `reminderStatus/{uid}`）：送達只在使用者下次開 App 時、
而且通知還留在通知中心才讀得到，所以只會偏低；點開才是確定看到。

「帳號數」不是下載數（下載只在 App Store Connect）。活躍用 `lastRefreshTime`，
不是 `lastSignInTime`——匿名帳號的後者只在第一次登入時寫。

## 中文排版：JSX 的換行會變成空格

多行的 JSX 文字，原始碼換行會被當成一個半形空格。接在全形句號後面
就會留下一個看得見的缺口（「各算一次。 一場完整的」）。
一句話一個 `<T>`，或整句包成 `{'…'}` 字串，不要靠原始碼換行排版。

## 空中更新（EAS Update）

純 JS／樣式／圖片的修正不用重新 build，推給已安裝的人就好：

```bash
eas update --branch production --message "說明"
```

兩件事要記得：

- **回前景也會套用**（`lib/otaUpdate.ts`）。expo-updates 預設要「冷啟動兩次」才換上新版，
  而大部分人只是從背景切回來——2026-12-01 查到 7 天活躍 35 人，最新那包只有 11 人收到，
  課程漏斗那包 2 人。現在回前景會檢查並下載，**離開 30 分鐘以上再回來**才重新載入
  （短暫切出去的人不會被打回首頁）。事件 `ota_reload`。
- **只有正式 build 吃得到。** Expo Go 和 dev client 照常跑 Metro，驗不出更新行為。
  build 5／6（接 EAS Update 之前打的）也收不到，要等下一次 build 之後才開始生效。
- **動到原生就一定要重新 build**：新套件、權限字串、icon、splash。
  `runtimeVersion` 用 **fingerprint**（不是 appVersion），原生層一變指紋就不同，
  舊 binary 自然收不到那包更新——不然會把需要新原生模組的 JS 推到沒有那個模組的
  binary 上，變成啟動即死（和「新裝的原生模組不要頂層 import」同一個坑）。

- **`.gitignore` 也算進指紋**（因為專案裡有 `ios/` 資料夾，指紋把它當 bare 專案算）。
  改一行 `.gitignore`，runtime 版本就變，那次更新會發布成功但**沒有任何 build 收得到**——
  實際踩過：只是加了 `*.ipa`，更新就送到一個不存在的 runtime 上。
  要忽略本機檔案寫在 `.git/info/exclude`。發布完對一下輸出的 `Runtime version`
  和上一次是不是同一個；想先確認就跑 `npx expo-updates fingerprint:generate --platform ios`。
- **非互動模式要帶 `--environment production`**。EAS 上 production 環境的變數和本機 `.env` 是同一組九個。

設定在 `app.json` 的 `updates`／`runtimeVersion`，channel 在 `eas.json`，
理由寫在 `app.config.ts` 檔頭。

## App icon

`assets/icon.png` 是從 `assets/logo.png` 產出來的，不是手工檔案。要換 logo 就重跑產生程序。

兩條硬規則：
- **iOS 的 icon 必須 1024×1024 且不含 alpha 通道**。有透明度 App Store Connect 會直接退件，
  所以產出時一定要把 logo 疊到不透明底色（目前用 theme 的 cream `#F8F3EA`）再存成 RGB。
- 系統自己會把方形裁成圓角，logo 要留安全邊距（目前佔 82%）。Android 的 adaptive icon
  foreground 相反：要保留透明，而且中心安全區只有約 66%，所以只放到 62%。

Expo Go 裡**看不到自訂 icon**（顯示的是 Expo Go 自己的），要驗證得做 dev build 或 prebuild。

## 購買流程

方案比較（`PlansScreen`）和購買（`PurchaseScreen`）**刻意分成兩頁**：
前者回答「我該買哪個」，後者回答「扣多少、什麼時候扣、怎麼取消」。
擠在一起的話，比較的資訊會把付款條件壓掉——而付款條件正是審查在看的。

購買頁的版面是照 App Store Guideline 3.1.2 排的，**這五項必須在購買當下同一畫面看得到**：
訂閱名稱、期間長度、每期價格、服務條款連結、隱私權政策連結。少一項就是退件，
不要為了版面好看拿掉。另外「還原購買」也是訂閱型 app 的必備項目，
**它不跟著「現在買不買得到」一起消失**：商品還沒核准或查價時離線，`canBuy` 會是 false，
但已經付過錢的人就只剩這一條自助的路。它只看「這台手機有沒有 StoreKit」（`supported`）。

畫面上的價錢一律用商店回的（`fetchPrices`），方案比較頁也是。`plans.ts` 的 NT$150／NT$350
只是問不到時的備案——寫死台幣，別的地區看到的價錢會和實際收費對不起來。

`legalLinks`（`src/content/links.ts`）已經指向官網的四頁實頁（terms／privacy／support／
delete-account），**不要為了省事改回首頁**，指向首頁會被退件。

**年繳先關著**（`plans.ts` 的 `YEARLY_AVAILABLE = false`）。價錢和 productId 都留著，
但畫面上只開月繳，購買頁的年繳格子顯示「日後推出」且不能點。
原因是語音按字元計價、目前的定價只是依成本結構推的估算——年繳等於先收 12 個月的錢，
單位成本抓錯就得整年虧著跑，或者去動已經收錢的訂閱。先跑幾個月月繳、
對過 Google Cloud 和 Firebase 的真實帳單，再把那個值改成 true。

方案入口在「我的」的**金邊照片色塊**，排在「學習設定」上面。
原本是設定清單裡的一列小字、位置在整頁倒數第三段，實測會被整個滑過去。
和排行榜那張酒紅卡用不同顏色分開——兩張都是入口，去的地方不一樣。

## 新手引導與綁定提示

大部分人用「試用體驗」進來後就沒有下一步，所以保留試用，但補了三個地方：

- **新手設定完直接進第一堂課**（`lib/firstRun.ts`）。首頁入口太多，新的人不知道從哪開始。
  旗標只存在記憶體：存起來的話 App 在那一瞬間被殺掉，下次開啟會莫名被丟進課程。
- **首頁「新手三步」**：第一堂課 → 收藏一個單字 → 訪客綁定帳號／登入者試 AI 會話。
  訪客的第 3 步是綁定不是 AI 會話：綁定是唯一保得住紀錄的事，AI 已經由ゆい的訊息帶進去了
  （當初的理由是訪客 AI 只有 1 次，2026-11-23 提到 5 次）。
  排在白面板最上面、功能一覽之前，可以按「先不用」收起來。
- **綁定卡 `BindCard`**：課程完成頁第 1、3 堂、之後每 5 堂，以及首頁新手三步裡
  （第一堂課完成後才出現——沒有 XP 時叫人保存紀錄沒有意義）。按鈕直接是 Apple／Google，
  不導去「我的」。和 IG 邀請互斥，綁定優先。
  事件：`bind_prompt_shown` → `bind_from_prompt`，GA4 上看這兩個的比例。
  `signInApple`／`signInGoogle` 回傳 boolean：使用者按取消時不丟錯，只看有沒有 throw 會把取消算成綁定。
- **通知權限第一次在新手設定的最後一步問**（選完「每天想練多久」之後，挑提醒時段，
  `answerOnboardingReminder()`），不在冷啟動問：冷啟動的視窗蓋在登入頁上最容易被拒，
  而 iOS 拒絕一次就永遠不能再問——對沒綁定的訪客，通知是唯一拉得回來的管道。
  原本只在課程完成頁問，但當天上完第一堂的新人不到一半，2026-11-27 後台回報的手機
  77% 一輩子沒被問過。新手設定是每個人都會經過的地方。按「先不用」不燒系統那一次，
  之後交給完成頁（`askReminderAfterLesson()`）和隔天回來（`askReminderOnReturn()`），
  三處共用「隔 2 天、最多 3 次」。已經有權限或系統不准再問時，這一步不出現。

## AI 會話：先快、再鼓勵

使用者大多是不敢開口的初學者，所以會話的設計目標是「讓他願意說下一句」，不是挑錯。

- **拆兩段**（`aiChat` 的 `mode`）：`reply` 只產角色那一句（約 120 output token、不合成語音，手機另叫 `aiSpeak`），
  `coach` 在他讀回覆時於背景產稱讚／糾正／提示／填空／followUp，只帶最近 6 則（輸入約 800 token，每句成本只多約 10%）。
  不帶 `mode` 的是舊版 App，照舊一次全產。`coach` 放在同一支函式裡，避免另一份冷啟動。
- `coach` 不扣額度，靠 `reply` 發的券（`usage/{uid}.coach`，最多 3 張）擋白嫖。
- prompt 規則：**先稱讚一個具體的點再糾正、一次只改一處**、打中文照樣接住意思。糾正框寫「也可以這樣說」，不寫「錯誤」。
  沒有假名的句子手機端不顯示稱讚——實測模型會去稱讚它自己翻出來的日文。
- 提示分三階：照著說（整句）→ 填空（`frame`，一格＿＿）→ 自己說。固定開場白沒有叫 AI，
  第一句的提示是手寫的（`content/openingHints.ts`），改 `topics.ts` 的 `opening` 要一起改。
- 卡住 15 秒輕推一次（固定文字、不叫 AI、一場最多兩次）。
- **會動的對話對象**（`ui/ChatAvatar.tsx`）：會話頁上方的頭像會呼吸、眨眼、說話時對嘴、等回覆時歪頭冒「…」、被稱讚時跳一下；鍵盤打開時縮成一列。
  只用 react-native-svg（不重新 build、OTA 推得出去、零成本），不用影片頭像（每句成本是回覆的幾十倍）。
  角色名有「ゆい」才用她的臉，其他情境照 `voice` 用店員／男性的臉——不然像ゆい去當警察。
  對嘴吃 `speech.ts` 的 `onSpeakingChange`；**模擬器上 expo-audio 的 `didJustFinish` 實測沒來**，所以另有播到尾巴的判斷和依長度的保險絲，拿掉的話嘴巴會停不下來。

## ゆい主動傳訊息

`src/lib/inbox.ts` ＋ `src/ui/YuiMessage.tsx`。AI 會話用的人少，主因是要自己決定「去聊」和「聊什麼」；
這裡改成ゆい先開口，使用者只要回她。原則：**只做別的 AI 做不到的**——它靠的是上一場聊過的內容和本機推播。

- 內容是 `aiChat` 每則回覆順手帶的 `followUp`（多約 50 output token），手機只留最後一則，
  離開時才存。不在離開時另叫一次 AI：離開常常是直接滑掉 App。
- 送達時間對齊每日提醒、至少隔 12 小時（`nextDelivery`）；那天的提醒**換成**她的訊息，不另外多排一則。
  4 天後過期。一次只留一則，不堆成未讀清單。
- 從沒聊過的人，新手設定一完成就收到「交朋友」的開場白（零成本），不等第一堂課——沒上完課就走的人最多。訪客也送（訪客 AI 為此從 1 次提到 5 次/天）。
- 「稍後」只在這次開 App 期間藏起來，不刪——刪了晚上那則通知也會跟著沒了。
- 點通知直接進對話（`onYuiOpen`）；排程一律排隊跑（`scheduleAhead`），同時重排會讓同一天跳兩則。
- **上完課／讀完讀物也會傳**（`kind: 'event'`，`inbox.ts` 的 `yuiEventFor`）：40 秒後送達、一天最多一則，
  依主題分類挑一句寫死的問句（零成本），每句附手寫的回覆提示（`eventHints`）。
  不蓋掉還沒讀的 welcome／followup。原因：followUp 只有聊過天的人拿得到，大部分人原本永遠收不到她的訊息。
- **App 內通知橫幅**（`ui/YuiBanner.tsx`，掛在 `NavigationContainer` 外）：訊息送達那一刻從上方滑下，
  6 秒收起，同一則每次開 App 只滑一次。上課、會話、測驗、讀物、付款頁不打斷，等離開那頁再滑。
  `useYuiInbox` 會在送達時間自己重畫，紅點和首頁卡才會準時出現。
- 漏斗：`inbox_shown` → `inbox_open {via}` → `chat_first_send {inbox}`；會話入口另有 `chat_open`。
  `via`／`where` 是 `banner` 的就是從橫幅點進來的。
- **浮標**（`ui/YuiFab.tsx`，和橫幅一樣掛在 `NavigationContainer` 外）：底部六個分頁的右下角常駐ゆい的頭像
  （svg 自己畫的日式可愛風：齊瀏海、櫻花髮夾、和服領，酒紅底；不用網路插圖，授權要逐張確認），
  有未讀就在右上角掛紅色數字（像 LINE 的 App 圖示）。**頭像下方**常駐一行字（未讀「開啟今天的對話」／小考「打開ゆい的小考」／已讀「跟ゆい聊天」）——
  只有圖的話沒人知道點了做什麼；放下方不放旁邊，旁邊會往左伸進內容區擋住卡片。不攤開訊息內容，常駐的東西攤開會一直擋畫面。
  首頁疊在日檢那顆上面（日檢被 ✕ 掉就往下補位，`useJlptFabShown`）。沒訊息時點了就是跟ゆい聊天。
  **不給 ✕**：它是 AI 會話唯一常駐的入口。子頁不掛——底部都有主要按鈕。
  位置用分頁列高度 86 推，改分頁列高度要一起改 `TAB_BAR_H`。`via: 'fab'`。
- **每日問候**（`kind: 'daily'`，`inbox.ts` 的 `yuiDailyFor`＋`data.tsx` 的 `yuiDaily`）：那天沒別的訊息時，
  開 App／回前景就傳一句依時段挑的手寫問候（附提示），所以浮標上的未讀是常態、而且每一則都是真的。
  一天一則；那天讀過她任何一則（`clearInbox` 記 `yuiDailyDay`）就不再傳。事件訊息可以蓋掉它，其他的不蓋。
  **不進推播也不滑橫幅**：「おはよう」排到晚上的提醒很怪，每天開 App 被橫幅蓋一次也太吵。

## 學習者檔案與ゆい的小考

AI 功能不只有「你一句我一句」的口說。通用 AI 比不過我們的地方是**它不知道這個人收藏過什麼、在哪一題錯過**，
所以 AI 功能要讀 App 裡的紀錄。這份紀錄集中在 `src/lib/learner.ts` 的 `quizMaterial()` 裡算；
小考、之後的個人讀物和日記批改都讀這一份，不要各自去撈單字本和進度。

- **素材挑「還不會的」**，最多 10 筆，少於 `QUIZ_MIN`（3）就不開放：
  - 單字本熟練度 ≤1 的詞（不到 3 個才放寬到 ≤2）；
  - 課程第一次答錯的題（`progress.misses`，`LessonScreen` 寫入，最多 20 題）；
  - 日檢錯題（按天輪替）；
  - 最近 5 份會話分析的 `improvements`。
- **後端 `aiQuiz`** 的 prompt 和清理寫在 `functions/src/quiz.ts`。拆出來是為了能在本機直接拿模型試題目品質，
  因為 index.ts 一載入就初始化 firebase-admin。
  - 共 5 題，`choices[0]` 是正解。
  - **扣 1 次 AI 額度**，不足 3 題能用的話退還。
  - 不合格的題目整題丟掉，不修補：修過的題目沒人審過。
  - **填空題作答前就顯示整句的中文翻譯**。只看日文的話常常好幾個選項都填得進去
    （「駅で（　）を買いました」填「財布」也通），實測 20 題錯 3〜4 題，都是這種。
    有了「在車站買了車票」，意思對不上的就確定是錯的。選擇題的翻譯照舊答完才給。
  - `cleanQuiz` 會擋掉幾種實測抓到的壞題：句子裡已經有正解、正解和空格前後重複（までにに）、
    把中文意思放進日文空格，以及 `SAME_MEANING` 裡的同義詞（ので／から…，整句選項也比）。
    發現新的「兩個都對」，就往 `SAME_MEANING` 補，prompt 規則 4 也要一起補。
    試題目品質用本機腳本直接打模型，不必部署（見 quiz.ts 檔頭）。
- **寫回**：每個素材第一次被考到時走 `reviewWord`，所以小考等於一次複習；答對的錯題由 `finishQuiz` 移掉。
  XP 照 `rank.ts` 的 `QUIZ_XP`。
- **入口**：AI 分頁頂端的「ゆい小考卡」。另外ゆい的訊息裡有一種 `kind: 'quiz'`：素材夠、而且昨天和今天都沒考過時，
  它會**取代當天的每日問候**。和 daily 一樣不進推播、不滑橫幅。點開一律走 `YuiMessage.tsx` 的 `openYui()`，
  那裡負責分流：quiz 去小考，其他去對話。

**怎麼讓使用者感覺到「她記得你」**（這是功能的賣點，畫面不能省）：

1. 邀請訊息**點名他自己存的詞**（「你存的「かため」還記得嗎？」），不寫「來做個測驗」；
2. 每題上方有出處小標（「出自：你的單字本・11/20 收藏」）；
3. 結果頁列出「已經寫回你的紀錄」：熟練度從幾到幾、下次哪天複習。
   做完沒看到東西改變的話，跟網路上隨便一份測驗沒有差別。

## 連續學習與簽到

`src/lib/streak.ts`（純函式）＋ `src/ui/StreakCard.tsx`（在「我的」，排行榜酒紅卡下面）。兩條線刻意分開：

- **連續學習**：有賺 XP 的日子才算（上課、讀物、複習單字），會斷。
- **簽到＝抽御神籤**（`content/omikuji.ts`＋`OmikujiScreen`）：大吉〜末吉決定 XP（20／12／8／6／5，`rank.ts` 的 `CHECKIN_XP`），
  第 7、14、21…次必中大吉 +25。籤上一句諺語（可唸、可收藏），抽過的收進「籤帳」，沒抽過的優先出。
  **沒有凶**：每天第一件事抽到凶只會讓人不想來。入口在首頁「功能一覽」的「籤」那格（今天還沒抽時整格變金色、掛「抽」）和「我的」。
  原本是按一下 +5 XP，每天都一樣，可有可無。**累計不歸零**——
  連續的壓力由上面那條擔，簽到再做一條會斷的，等於一天斷兩次。
  簽到不走 `addXp`：走了的話「打開按一下」就能維持連續學習，那條紀錄就沒意義了。也不算進每日目標。
- **保護卡**：新人送 1 張、每連續 7 天再送 1 張、最多 2 張。漏的天數夠補就在開 App／回前景時**自動用掉**，
  不夠補一張都不扣（斷了還吃卡是雙重懲罰）。補的日子進 `frozenDays`，不算進天數。
- **晚上提醒**：最後一次學習的隔天、連續 2 天以上時，那則換成「連續 N 天，今天還沒練」
  （`reminders.ts` 的 `setStreakReminder`）。只換那一則：再往後紀錄已經斷了，講天數是在說謊。
- 排行榜的 `streak` 用 `liveStreak()`，存著的 `progress.streak` 斷了不會自己歸零。
- 漏斗：`checkin`（帶 `luck`）、`streak_day`、`streak_freeze_earned`、`streak_freeze_used`。

## 明天的課

課程完成頁底部預告「明天接著上「便利商店・道地說法」」，隔天第一則提醒點名那一堂，點通知直接進課
（`reminders.ts` 的 `setNextLessonReminder`／`onLessonOpen`）。原因：首日上第一堂已經從 37% 拉到 82%，
但隔天回來一直卡在 23〜25%，上完就走的人缺的是「明天回來做什麼」。

- 同主題還有下一堂就是那一堂，否則用首頁 `nextLesson()` 同一套規則挑——兩邊推的課要一樣。
- 主題課名只有「基本說法」，一律帶主題名。
- 只點名第一則：同一堂連續幾天被點名就變成催債。ゆい的訊息優先，連續紀錄那則會把課名併進內文。
- 通知 `kind` 仍是 `daily`（後台送達／點開照這個算），課程 id 放 `lessonId`；點開送 `reminder_lesson_open`。

## 課程逐步漏斗與課後回饋

`LessonScreen` 每一步第一次走到時送 `lesson_step`（完成記成第 `total` 步），
第一次答錯送 `lesson_wrong`，完成頁的 `ui/LessonFeedback.tsx`（太簡單／剛剛好／有點難／看不懂）送 `lesson_feedback`。
後端 `countLessons` 逐日加總進 `lessonStats/{日期}`，後台「課程漏斗」讀那份，預設只看**第一堂課**（`f`）。

- 記「走到第幾步」而不是「按了離開」：大部分人是直接滑掉 App，離開按鈕全站只被按過 3 次。
  相鄰兩步的差就是在那一步走掉的人。
- `analytics.ts` **進背景時立刻 flush**。不然滑掉 App 的人最後 30 秒的事件全部消失，
  而那正是漏斗要找的流失點。
- 課後回饋**不能拿來決定要不要推商店評分**（答「剛好」才給星星＝review gating），兩張卡各自獨立。
- **成績**：上完時送 `lesson_result`（作答題數 `q`、第一次就答對 `ok`、前景秒數 `sec`、是否重上），
  加總進 `lessonStats` 的 `r`，後台「成績」分頁由答對率低排到高。每題只看**第一次作答**——可以一直按到對，看最後結果人人滿分。
  時間只算前景（AppState），切出去回訊息不算。
- **錯題**：`lesson_wrong` 帶 `pick`（選了哪個錯的），進 `wo`。後台「錯題」分頁列錯誤率最高的題目和大家選錯的選項：
  很多人選同一個錯的，多半是題目有兩個說得通的答案，該改題目。
  題目原文讀 `public/admin/lessons.json`（`npm run admin-lessons` 產生，選內容的規則和 `useLesson` 一樣）。
  **改過課程內容要重跑再部署 hosting**，不然後台的題目會對到別題。
- **個別學生**：`progress.lessonLog` 留最近 50 堂（課程、時間、答對、秒數），後台使用者清單點「課程」數字，
  經 `adminLearner` 讀（users 不開給 admin）。2026-12-07 前上完的課只有 id、沒有成績。

## 按鈕點擊統計

`Pressable` 一律從 `src/ui/Tap.tsx` import，**不要直接用 react-native 的**——它會自動記點擊，
後端（`track` 裡的 `countTaps`）依「畫面｜按鈕」逐日加總進 `tapStats/{日期}`，後台「按鈕點擊」那段直接讀。
漏用一顆，那顆按鈕在後台就是不存在，和「沒人點」分不出來。

按鈕名稱自動抓（`tapId` → 無障礙標籤 → 按鈕上的字 → 圖示），**標籤裡有使用者內容或數字的要給 `tapId`**
（播放某個單字、「還差 115 XP」）：不給的話每個單字都變一顆按鈕，而且使用者打的字會進 GA4。
`Card`／`Button`／`RoundButton` 也收 `tapId`。底部分頁和讀物裡的生字（`Text onPress`）是手動補的。
內部帳號（`INTERNAL_UIDS`）的點擊不進 tapStats；GA4 那份照送。

**功能使用**（後台同一段的上半）：`trackScreen` 的 `screen_view` 也進 `tapStats/{日期}`——
`v` 畫面打開次數、`u` 每畫面人・天、`fv` 進入功能次數（功能內換頁不算）、`fu` 每功能人・天。
「今天第一次」由手機判斷（AsyncStorage 記當天看過的畫面），伺服器不存誰看了什麼。
畫面歸哪個功能看 `analytics.ts` 的 `FEATURE_OF`，對照表跟著事件寫進文件的 `sf`，後台照它分組、不另抄一份；
**新增畫面要補進 `FEATURE_OF`**，沒補的會在後台以英文畫面名自成一格。
人數不能拿各畫面的 `u` 加總成功能的人數：同一人看了主題頁又看課程頁會被算兩次，所以另外送 `ffirst`。

## Meta 廣告 SDK（安裝歸因）

`src/lib/metaAds.ts` ＋ `react-native-fbsdk-next`。只做 App 安裝的投放（預算只夠一條線），
所以 SDK 只回報**安裝／開啟**和**完成第一堂課**（標準事件 CompletedTutorial），不做登入、分享。

- **ID 走環境變數** `META_APP_ID`／`META_CLIENT_TOKEN`（EAS production 環境要設）。沒設的 build 不加 config plugin、
  `extra.metaEnabled` 為 false，JS 完全不碰 SDK——原生模組照樣會被 autolink，沒 App ID 時呼叫它不保證安全。
- **不收 IDFA、不跳「允許追蹤」**：`advertiserIDCollectionEnabled: false`、不設 NSUserTrackingUsageDescription，歸因走 SKAdNetwork／AEM。
- **原生層的自動初始化和自動回報都關著**，`metaInit()` 讀到「不要分析我」的選擇才打開：
  開著的話 SDK 在 JS 跑起來前就會送出第一次開啟，選了不分析的人也被記到。
- 探測要探 `FBAccessToken`／`FBAppEventsLogger`／`FBSettings`：套件 index 一載入就 `new NativeEventEmitter(FBAccessToken)`，
  模組不在時那行在 iOS 直接丟錯（和 expo-notifications 同一類坑）。這是舊式 NativeModules，不能用 `requireOptionalNativeModule` 探。
- 裝了這個套件 fingerprint 就變了：**合進 main 之前，main 上推的 OTA 都還是送給舊 runtime；合進去之後要先出新 build，OTA 才收得到**。

## 程度測驗（詞彙量＋CEFR）

`src/lib/placement.ts`（演算法）＋ `src/ui/PlacementTest.tsx`（畫面本體）＋ `PlacementScreen`。
入口：日檢專區頂端、「我的 → 學習設定」、新手設定「你目前的程度？」那一步（Modal，因為在 NavigationContainer 外面）。

- **20 題上下樓梯**：答對往難一帶、答錯往簡單一帶。估算用最大概似擬合「認得機率隨常用度名次下降」的曲線，
  不用「每帶答對率 × 帶寬」加總——樓梯法每帶只考兩三題，直接加總一題的運氣就差一千字。
  本機模擬過：各程度中位數都對得上，20 題的誤差約 ±35%，所以畫面上一律寫「約」。
- **題目只給假名**，漢字答完才給：台灣人看漢字猜得到意思，用漢字出題零基礎也會被測成 B1。
- CEFR 門檻對齊日檢常見的詞彙量估計（N5≈A1…N1≈C1），**只量詞彙**，結果頁要講清楚。
- 測完只**建議**初級／進階，要他自己按才改。不給 XP（可以無限重測）。

## 排名賽

`functions/src/arena.ts`（規則和理由都在檔頭）＋ `src/lib/arena.ts` ＋ `BattleScreen` ＋ 排行榜的「排名賽」分頁（`ui/ArenaPanel.tsx`）。

- **非同步一對一**：A 先答 10 題，B 三天內回來答同一套（選項順序也一樣），答對多的贏、同分比時間，Elo（K=32，起始 1000）。
  不是即時對戰：活躍人數湊不到兩個人同時在線。對方沒應戰就過期、**不計分**——不應戰扣分的話偶爾開 App 的人會被刷。
- **分數、輸贏、積分一律在後端算**，題目和正解在 `battleSecrets`（client 讀不到）。積分是拿別人的分數算的，手機寫得動就等於能扣對手的分。
  `arena`（公開積分榜）、`arenaLog`（本人戰績）、`battles`（雙方可讀）也全部只有後端寫得進去。
- 題庫和程度測驗共用 `src/content/vocabBank.ts`，**後端那份是 prebuild 複製過去的**（`functions/package.json`），只改 src 那份。
  寫題規則在檔頭：避開同音詞（只看假名）、`choices[0]` 是正解、id 發出去不改。
- 限制：一天最多發起 5 場、同時最多等 5 人、同一對手同時只能一場。拿到題目 5 分鐘內沒交卷整份 0 分。
- 首頁「榜」那格有戰帖時掛「戰」，點進去直接開排名賽分頁。XP 照後端對過的分數給（`rank.ts` 的 `ARENA_XP`）。
- 每天 04:00 `battleSweep` 清過期戰帖、放棄的場次、退出排行榜的人的積分榜那筆。
- 上線要部署**規則和函式兩樣**（`firebase deploy --only firestore:rules,functions`），只部署一樣的話分頁會顯示「還沒啟用」或按挑戰沒反應。
