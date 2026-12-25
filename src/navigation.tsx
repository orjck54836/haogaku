import { useEffect, useRef, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer, NavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator, NativeStackScreenProps } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, useNavTheme, fonts, space } from './theme';
import { T, Button } from './ui';
import { useAuth } from './state/auth';
import { useData } from './state/data';
import type { ReportBody } from './lib/reports';
import { PlanId } from './content/plans';
import { trackScreen, trackTap } from './lib/analytics';
import { onYuiOpen, onLessonOpen } from './lib/reminders';
import { lessonRef } from './content/curriculum';
import { YUI_SCENARIO } from './lib/inbox';
import YuiBanner from './ui/YuiBanner';
import YuiFab from './ui/YuiFab';
import QuotaUpsell from './ui/QuotaUpsell';
import UpdatePrompt from './ui/UpdatePrompt';
import TrialSheet from './ui/TrialSheet';
import { openYui } from './ui/YuiMessage';

import LoginScreen from './screens/LoginScreen';
import OnboardingScreen from './screens/OnboardingScreen';
import HomeScreen from './screens/HomeScreen';
import CourseScreen from './screens/CourseScreen';
import AIHubScreen from './screens/AIHubScreen';
import WordbookScreen from './screens/WordbookScreen';
import ProfileScreen from './screens/ProfileScreen';
import LessonScreen from './screens/LessonScreen';
import ChatScreen from './screens/ChatScreen';
import ReportScreen from './screens/ReportScreen';
import ReportsScreen from './screens/ReportsScreen';
import ReviewScreen from './screens/ReviewScreen';
import KanaChartScreen from './screens/KanaChartScreen';
import SlangScreen from './screens/SlangScreen';
import SeasonScreen from './screens/SeasonScreen';
import EatsScreen from './screens/EatsScreen';
import EatShopScreen from './screens/EatShopScreen';
import EatsMineScreen from './screens/EatsMineScreen';
import JapanHubScreen from './screens/JapanHubScreen';
import WordMapScreen from './screens/WordMapScreen';
import MembersScreen from './screens/MembersScreen';
import WordMapQuizScreen from './screens/WordMapQuizScreen';
import ChapterReviewScreen from './screens/ChapterReviewScreen';
import WordMapTalkScreen from './screens/WordMapTalkScreen';
import TicketMachineScreen from './screens/TicketMachineScreen';
import ToiletScreen from './screens/ToiletScreen';
import PhotoMapsScreen from './screens/PhotoMapsScreen';
import PhotoMapScreen from './screens/PhotoMapScreen';
import ReadingsScreen from './screens/ReadingsScreen';
import ReadingScreen from './screens/ReadingScreen';
import LeaderboardScreen from './screens/LeaderboardScreen';
import RanksScreen from './screens/RanksScreen';
import PlansScreen from './screens/PlansScreen';
import QuotaScreen from './screens/QuotaScreen';
import PurchaseScreen from './screens/PurchaseScreen';
import TopicScreen from './screens/TopicScreen';
import LessonContentScreen from './screens/LessonContentScreen';
import EditProfileScreen from './screens/EditProfileScreen';
import JlptScreen from './screens/JlptScreen';
import JlptQuizScreen from './screens/JlptQuizScreen';
import OmikujiScreen from './screens/OmikujiScreen';
import YuiQuizScreen from './screens/YuiQuizScreen';
import PlacementScreen from './screens/PlacementScreen';
import BattleScreen from './screens/BattleScreen';
import type { JlptLevel, JlptSection } from './content/jlpt';
import type { Practice } from './lib/practice';
import { setEarlyApply } from './lib/otaUpdate';
import { useDailyOmikuji } from './lib/dailyOmikuji';

import type { HpShop } from './lib/hotpepper';

export type RootStack = {
  Tabs: undefined;
  Topic: { topicId: string };
  Lesson: { lessonId: string; step?: number; at?: number };
  LessonContent: { lessonId: string };
  /** 章末總複習（lib/chapterReview.ts）。chapter 是第幾章；from：從哪點進來（完成頁 done／旅程卡 route） */
  ChapterReview: { chapter: number; from?: 'done' | 'route' };
  EditProfile: undefined;
  /** opener：從ゆい的訊息點進來時，她傳的那句（見 lib/inbox.ts） */
  /** practice：上完主題課跟ゆい演一次（見 lib/practice.ts），帶著那堂課的句子進來 */
  /** via：opener 不是ゆい的訊息時講從哪來（籤頁 'omikuji'、ゆい解說 'explain'），漏斗才不會把它算成點訊息進來的 */
  Chat: { scenarioId: string; lessonId?: string; opener?: { ja: string; zh: string }; practice?: Practice; via?: 'omikuji' | 'explain' };
  /** savedAt 有值代表是從歷史點進來看的，不是剛練完——畫面和返回行為都不同 */
  Report: { report: ReportBody; scenarioId: string; lessonId?: string; savedAt?: number };
  Reports: undefined;
  Review: undefined;
  KanaChart: undefined;
  Slang: undefined;
  /** 今日の日本（節氣、祝日、行事）。入口在首頁今日精選，見 content/season.ts */
  Season: undefined;
  /** 日本美食（HOT PEPPER）。genre：從拉麵課點進來就先選拉麵；from 給漏斗 */
  Eats: { genre?: string; from?: string } | undefined;
  /** 一家店。從搜尋帶整筆 shop；從「我的美食地圖」只有 id，進來再拿最新的 */
  EatShop: { shop?: HpShop; id?: string; area: string; from?: string };
  EatsMine: undefined;
  /** 「在日本」總入口：日本才有的服務都從這裡進。from 給漏斗 */
  Japan: { from?: string } | undefined;
  /** AI 教練（原本是底部分頁）。入口在首頁功能一覽的「話」 */
  AIHub: undefined;
  /** 單字圖鑑（會員專區）。入口在單字本分頁和圖鑑頁底部，見 content/wordMaps.ts */
  /** from：從哪裡點進來（漏斗 wordmap_open 帶著，看課程連過去的有沒有用） */
  WordMap: { mapId: string; from?: string };
  /** 圖鑑的中翻日測驗，入口在圖鑑頁 */
  WordMapQuiz: { mapId: string };
  WordMapTalk: { mapId: string };
  /** 「看懂日本」：拉麵店券売機，入口在會員精選 */
  TicketMachine: undefined;
  /** 「看懂日本」：免治馬桶 */
  Toilet: undefined;
  /** 拍照變圖鑑：做新的＋我做過的（content/photoMap.ts） */
  PhotoMaps: undefined;
  /** 一張拍照圖鑑。id 是 'sample' 就是範例；fresh：剛做好的，詞一個一個跳出來 */
  PhotoMap: { id: string; fresh?: boolean };
  Reading: { readingId: string };
  /** tab：從首頁「戰」標記點進來時直接開排名賽 */
  Leaderboard: { tab?: 'xp' | 'arena' } | undefined;
  Ranks: undefined;
  Plans: undefined;
  /** 次數規則說明。入口在方案頁和 AI 教練頁 */
  Quota: undefined;
  Purchase: { planId: PlanId; cycle?: 'monthly' | 'yearly' };
  Jlpt: undefined;
  /** wrongOnly：只抽最近一次答錯的題目。section 不給就是整級混著出 */
  JlptQuiz: { level: JlptLevel; wrongOnly: boolean; section?: JlptSection };
  /** 每日簽到＝抽籤。入口在首頁功能一覽的「籤」（今天還沒抽時變金色）和「我的」的連續學習卡 */
  Omikuji: undefined;
  /** via 給分析用（訊息、浮標、AI 教練頁）；fromInbox 表示是點她的訊息進來的，進來就算讀了 */
  YuiQuiz: { via?: string; fromInbox?: boolean } | undefined;
  /** 程度測驗。from 給分析用：日檢專區、我的 */
  Placement: { from?: string } | undefined;
  /** 排名賽的一場。opponent：發起挑戰；battleId：應戰（或回到自己還沒答完的那場） */
  Battle: {
    opponent?: { uid: string; name: string };
    battleId?: string;
    /** 應戰時：對方的名字和他答對幾題，開始前就講——有個要超過的數字比較想打 */
    oppName?: string; theirScore?: number;
    /** 雙方語言等級（CEFR，沒測是空字串）：開打前預告「贏了拿幾個勝點、是不是下剋上」。沒帶就不預告 */
    myCefr?: string; oppCefr?: string;
    /** 雙方目前的積分：等級低但積分比對方高時不算下剋上（arenaRules 的 effectiveGap），預告要照同一條算 */
    myRating?: number; oppRating?: number;
  };
};
export type Tabs = { Home: undefined; Course: undefined; Readings: undefined; Members: undefined; Words: undefined; Me: undefined };
export type StackProps<K extends keyof RootStack> = NativeStackScreenProps<RootStack, K>;

const Stack = createNativeStackNavigator<RootStack>();
const Tab = createBottomTabNavigator<Tabs>();

const tabIcons: Record<keyof Tabs, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
  Home: ['home', 'home-outline'],
  Course: ['grid', 'grid-outline'],
  Readings: ['book', 'book-outline'],
  Members: ['diamond', 'diamond-outline'],
  Words: ['bookmark', 'bookmark-outline'],
  Me: ['person-circle', 'person-circle-outline'],
};

function MainTabs() {
  const t = useTheme();
  return (
    // 底部分頁不是我們的 Pressable，自動記錄抓不到，在這裡補
    <Tab.Navigator screenListeners={({ route }) => ({ tabPress: () => trackTap(`分頁 ${route.name}`) })} screenOptions={({ route }) => ({
      headerShown: false,
      tabBarActiveTintColor: t.primary,
      tabBarInactiveTintColor: t.faint,
      tabBarStyle: { backgroundColor: t.surface, borderTopWidth: 0, height: 86, paddingTop: 8,
        shadowColor: t.shadow, shadowOpacity: 1, shadowRadius: 16, shadowOffset: { width: 0, height: -4 }, elevation: 12 },
      // 6 格之後每格只剩約 65pt，11pt 的「AI 教練」會被擠到換行。
      // 降到 10pt 並把字距收緊，四字標籤才排得下
      tabBarLabelStyle: { fontSize: 10, fontWeight: '700', letterSpacing: -0.3 },
      tabBarItemStyle: { paddingHorizontal: 0 },
      tabBarIcon: ({ focused, color, size }) => (
        <Ionicons name={tabIcons[route.name][focused ? 0 : 1]} size={size} color={color} />
      ),
    })}>
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: '首頁' }} />
      <Tab.Screen name="Course" component={CourseScreen} options={{ title: '主題' }} />
      <Tab.Screen name="Readings" component={ReadingsScreen} options={{ title: '讀物' }} />
      {/* 原本這格是 AI 教練，2026-12-09 換成會員精選；AI 教練改由首頁功能一覽的「話」進去（AIHub）。
          ゆい的未讀原本掛在這格，現在由浮標（ui/YuiFab）的紅色數字講 */}
      <Tab.Screen name="Members" component={MembersScreen} options={{ title: '會員精選' }} />
      <Tab.Screen name="Words" component={WordbookScreen} options={{ title: '單字本' }} />
      <Tab.Screen name="Me" component={ProfileScreen} options={{ title: '我的' }} />
    </Tab.Navigator>
  );
}

function Loading() {
  const t = useTheme();
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}><ActivityIndicator color={t.primary} /></View>;
}

/**
 * 讀不到學習紀錄時停在這裡，**不要放行到引導頁**。
 * 這個人很可能是重裝或換手機的老使用者，只是這一刻連不上——讓他重新走一次引導，
 * 存檔時會把雲端原本那份整個蓋掉（見 state/data.tsx 的 loadFailed）。
 */
function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, backgroundColor: t.bg }}>
      <Ionicons name="cloud-offline-outline" size={40} color={t.faint} />
      <T variant="heading" style={{ marginTop: space.lg, textAlign: 'center' }}>讀不到你的學習紀錄</T>
      <T variant="small" color={t.sub} style={{ marginTop: space.sm, textAlign: 'center', lineHeight: 21 }}>
        {'目前連不上網路。你的進度和單字本都還在，連上之後再試一次就會回來。'}
      </T>
      <Button label="再試一次" icon="refresh" onPress={onRetry} style={{ marginTop: space.xl, alignSelf: 'stretch' }} />
    </View>
  );
}

export default function AppNavigator() {
  const navTheme = useNavTheme();
  const t = useTheme();
  const { user, ready } = useAuth();
  const { loaded, loadFailed, retryLoad, profile, checkedInToday } = useData();

  /**
   * screen_view 集中在這裡送，不要散到每個畫面的 useEffect——
   * 22 個畫面各寫一次，遲早會有人新增畫面時忘記，而漏掉的那一頁在報表上
   * 不是「數字偏低」而是「完全不存在」，很難發現。
   * 用 getCurrentRoute 而不是從 state 推：它回報的是使用者真正在看的那一頁，
   * 分頁內的子頁也算得進去。
   *
   * **這兩個 useRef 一定要在下面那幾個提早 return 的上面。**
   * 放在後面的話，登入前後呼叫到的 Hook 數量不一樣，React 會噴
   * 「change in the order of Hooks」——而且是在載入完成的那一刻才炸。
   */
  const navRef = useRef<NavigationContainerRef<RootStack>>(null);
  const lastScreen = useRef<string | null>(null);
  /** 現在這一頁。ゆい的通知橫幅用它判斷要不要先別打斷（見 ui/YuiBanner） */
  const [screen, setScreen] = useState<string | null>(null);
  const report = () => {
    const name = navRef.current?.getCurrentRoute()?.name;
    if (!name || name === lastScreen.current) return;
    setScreen(name);
    lastScreen.current = name;
    trackScreen(name);
  };

  /**
   * 點ゆい的通知直接進對話。要等導覽建好才登記（onReady）：冷啟動被通知點開時，
   * reminders 會先把那則記著，登記的這一刻才補跳。
   * 登出時 NavigationContainer 被拆掉、navRef 變 null，舊的 handler 碰到 `?.` 就什麼都不做；
   * 重新登入時 onReady 會再登記一次，蓋掉舊的。
   */
  const offYui = useRef<(() => void) | null>(null);
  const offLesson = useRef<(() => void) | null>(null);
  const listenYui = () => {
    report();
    offYui.current?.();
    offYui.current = onYuiOpen(m => {
      navRef.current?.navigate('Chat', { scenarioId: YUI_SCENARIO, opener: { ja: m.ja, zh: m.zh } });
    });
    // 點名「下一堂」的提醒直接進那堂課：通知上寫了課名，點開還要自己找就斷掉了
    offLesson.current?.();
    offLesson.current = onLessonOpen(id => {
      const r = lessonRef(id);
      if (!r) return;
      if (r.lesson.kind === 'ai') navRef.current?.navigate('Chat', { scenarioId: r.lesson.scenarioId!, lessonId: r.lesson.id });
      else navRef.current?.navigate('Lesson', { lessonId: r.lesson.id });
    });
  };
  useEffect(() => () => { offYui.current?.(); offLesson.current?.(); }, []);
  // 還沒進主畫面（登入頁、新手設定）時，新版 JS 下載好就立刻換上：第一堂課才會是最新的（見 lib/otaUpdate）
  const beforeMain = !user || (loaded && !profile.onboarded);
  useEffect(() => { setEarlyApply(beforeMain); }, [beforeMain]);
  // 每天第一次回到首頁自動打開御神籤（見 lib/dailyOmikuji）。要在下面那幾個提早 return 的上面
  useDailyOmikuji(screen, checkedInToday, () => navRef.current?.navigate('Omikuji'));

  if (!ready) return <Loading />;
  if (!user) return <LoginScreen />;
  // 要排在 loaded 前面：讀不到資料時 loaded 會一直是 false，不攔就是永遠轉圈
  if (loadFailed) return <LoadFailed onRetry={retryLoad} />;
  if (!loaded) return <Loading />;
  if (!profile.onboarded) return <OnboardingScreen />;

  return (
    <View style={{ flex: 1 }}>
    <NavigationContainer theme={navTheme} ref={navRef} onReady={listenYui} onStateChange={report}>
      <Stack.Navigator screenOptions={{
        headerTintColor: t.ink, headerStyle: { backgroundColor: t.bg }, headerShadowVisible: false,
        headerTitleStyle: { color: t.heading, fontSize: 17, fontWeight: '700' },
        headerBackTitle: '返回', contentStyle: { backgroundColor: t.bg },
      }}>
        <Stack.Screen name="Tabs" component={MainTabs} options={{ headerShown: false }} />
        <Stack.Screen name="Topic" component={TopicScreen} options={{ title: '' }} />
        <Stack.Screen name="Lesson" component={LessonScreen} options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="LessonContent" component={LessonContentScreen} options={{ title: '單元內容' }} />
        <Stack.Screen name="EditProfile" component={EditProfileScreen} options={{ title: '編輯個人資料' }} />
        <Stack.Screen name="Chat" component={ChatScreen} options={{ title: 'AI 會話' }} />
        {/* 剛練完時鎖住返回（會退回已結束的會話），但從歷史點進來一定要退得回去 */}
        <Stack.Screen name="Report" component={ReportScreen}
          options={({ route }) => ({ title: '會話分析', headerBackVisible: !!route.params.savedAt, gestureEnabled: !!route.params.savedAt })} />
        <Stack.Screen name="Reports" component={ReportsScreen} options={{ title: '會話分析紀錄' }} />
        <Stack.Screen name="Review" component={ReviewScreen} options={{ title: '單字複習' }} />
        <Stack.Screen name="KanaChart" component={KanaChartScreen} options={{ title: '五十音表' }} />
        <Stack.Screen name="Slang" component={SlangScreen} options={{ title: '日本流行語' }} />
        <Stack.Screen name="Season" component={SeasonScreen} options={{ title: '今日の日本' }} />
        <Stack.Screen name="Eats" component={EatsScreen} options={{ title: '日本美食' }} />
        <Stack.Screen name="EatShop" component={EatShopScreen} options={{ title: '店家' }} />
        <Stack.Screen name="EatsMine" component={EatsMineScreen} options={{ title: '我的美食地圖' }} />
        <Stack.Screen name="Japan" component={JapanHubScreen} options={{ title: '在日本' }} />
        <Stack.Screen name="WordMap" component={WordMapScreen} options={{ title: '單字圖鑑' }} />
        <Stack.Screen name="WordMapQuiz" component={WordMapQuizScreen} options={{ title: '圖鑑測驗' }} />
        <Stack.Screen name="PhotoMaps" component={PhotoMapsScreen} options={{ title: '拍照變圖鑑' }} />
        <Stack.Screen name="PhotoMap" component={PhotoMapScreen} options={{ title: '' }} />
        <Stack.Screen name="ChapterReview" component={ChapterReviewScreen} options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="WordMapTalk" component={WordMapTalkScreen} options={{ title: '情境對話' }} />
        {/* 整頁是一台機器，自己畫離開鈕；關手勢是怕按左邊那排按鈕時滑出去 */}
        <Stack.Screen name="TicketMachine" component={TicketMachineScreen} options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="Toilet" component={ToiletScreen} options={{ headerShown: false, gestureEnabled: false }} />
        {/* AI 教練頁自己有深色殼和返回鈕，不用系統 header */}
        <Stack.Screen name="AIHub" component={AIHubScreen} options={{ headerShown: false }} />
        {/* 讀物的標題橫幅要頂到畫面最上緣，所以不用系統 header，返回靠手勢和底部按鈕 */}
        <Stack.Screen name="Reading" component={ReadingScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Leaderboard" component={LeaderboardScreen} options={{ title: '排行榜' }} />
        <Stack.Screen name="Ranks" component={RanksScreen} options={{ title: '段位' }} />
        <Stack.Screen name="Jlpt" component={JlptScreen} options={{ title: '' }} />
        <Stack.Screen name="JlptQuiz" component={JlptQuizScreen} options={{ title: '模擬測驗' }} />
        <Stack.Screen name="Omikuji" component={OmikujiScreen} options={{ title: '' }} />
        <Stack.Screen name="YuiQuiz" component={YuiQuizScreen} options={{ title: 'ゆい的小考' }} />
        <Stack.Screen name="Placement" component={PlacementScreen} options={{ title: '程度測驗' }} />
        {/* 對戰中不給手勢返回：滑一下就放棄整場，計時還在跑 */}
        <Stack.Screen name="Battle" component={BattleScreen} options={{ title: '排名賽', gestureEnabled: false, headerBackVisible: false }} />
        {/* 方案頁自己有深色殼和返回鈕，不用系統 header */}
        <Stack.Screen name="Plans" component={PlansScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Quota" component={QuotaScreen} options={{ title: '次數怎麼算' }} />
        {/* 購買頁也自己畫頂欄，而且用 modal 呈現——付款是一段有始有終的流程，
            用往上推的卡片比橫向 push 更清楚它可以隨時關掉 */}
        <Stack.Screen name="Purchase" component={PurchaseScreen}
          options={{ headerShown: false, presentation: 'modal' }} />
      </Stack.Navigator>
    </NavigationContainer>
    <YuiBanner route={screen} onOpen={m => openYui((n, p) => navRef.current?.navigate(n as any, p as any), m, 'banner')} />
    {/* 沒有未讀就是一般的跟ゆい聊天（固定開場白，有手寫提示） */}
    <YuiFab route={screen} onOpen={m => openYui((n, p) => navRef.current?.navigate(n as any, p as any), m, 'fab')}
      navigate={(n, p) => navRef.current?.navigate(n as any, p as any)} />
    {/* 額度用完的升級引導（lib/upsell.ts）：蓋在會話、小考上面，所以也掛在最外層 */}
    <QuotaUpsell navigate={(n, p) => navRef.current?.navigate(n as any, p as any)} />
    {/* 商店有新版時提醒去更新（lib/appUpdate.ts）：舊 binary 收不到新 runtime 的 OTA，只能叫他自己更新 */}
    <UpdatePrompt route={screen} />
    {/* 免費試用的邀請、扣款前提醒、結束（lib/trial.ts） */}
    <TrialSheet route={screen} navigate={(n, p) => navRef.current?.navigate(n as any, p as any)} />
    </View>
  );
}
