import { useEffect, useState } from 'react';
import { View, ScrollView, Text, Image } from 'react-native';
import { Pressable } from '../ui/Tap';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import {
  Screen, Sheet, T, Card, RoundButton, Pill, ProgressDots, ProgressBar,
  SectionTitle, StationSign, Rule, Button,
} from '../ui';
import { TopBar, WineCard, BrandFooter } from '../ui/brand';
import { TopicThumb } from '../ui/seal';
import ReviewCard from '../ui/ReviewCard';
import { PlanButton } from '../ui/PlanButton';
import { RankStrip } from '../ui/RankCard';
import { photoFor } from '../ui/images';
import { useTheme, space, radius, fonts } from '../theme';
import { useData, REVIEW_BATCH } from '../state/data';
import { nextLesson, lessonRef, recommendedTopics, topicProgress, collectionOf, collectionMeta, chapterOfTopic } from '../content/curriculum';
import { categories } from '../content/topics';
import { slang, todaySlangIndex } from '../content/slang';
import { readings, todayReadingIndex, readingLessonId, genreLabels } from '../content/readings';
import { RootStack } from '../navigation';
import { useAuth } from '../state/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import BindCard from '../ui/BindCard';
import SeasonCard from '../ui/SeasonCard';
import JlptFab from '../ui/JlptFab';
import YuiMessage, { useYuiInbox, openYui } from '../ui/YuiMessage';
import { YUI_SCENARIO } from '../lib/inbox';
import { consumeFirstLesson } from '../lib/firstRun';
import { askReminderOnReturn } from '../lib/reminders';
import { isReadingLesson } from '../content/readings';
import { jlptQuestions, jlptPoints, isNewJlpt } from '../content/jlpt';
import { today } from '../lib/date';
import ChallengeCards from '../ui/ChallengeCards';
import Glow from '../ui/Glow';

/** 「新手三步」被按掉了。存手機不存 profile：理由同 follow.ts，這是提示狀態不是學習成果 */
const STARTER_HIDDEN_KEY = 'starter-hidden-v1';
/** 「去測程度」提示按「稍後」的時間。存時間不存旗標：沒測的人隔幾天要再看到一次 */
const PLACEMENT_SNOOZE_KEY = 'placement-snooze-v1';
const PLACEMENT_SNOOZE_MS = 3 * 86_400_000;

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'こんばんは' : h < 11 ? 'おはよう' : h < 18 ? 'こんにちは' : 'こんばんは';
}

export default function HomeScreen() {
  const t = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const d = useData();
  const { progress, profile } = d;
  const a = useAuth();
  const name = profile.nickname || a.user?.displayName || '';

  const resumeRef = progress.resume ? lessonRef(progress.resume.lessonId) : undefined;
  const next = resumeRef ?? nextLesson(progress.completed, profile.goal, profile.startLevel);
  // 只講這一輪的量（REVIEW_BATCH）：掛著「80」的格子沒人想點
  const due = Math.min(d.dueWords().length, REVIEW_BATCH);
  const recs = recommendedTopics(profile.goal, profile.startLevel, progress.completed, 8);
  const chatTopic = recs[0];
  const w = slang[todaySlangIndex()];
  const todayRead = readings[todayReadingIndex()];
  /**
   * 非主題的課屬於哪一個集合。
   *
   * 以前這裡寫死成 'basics'：那時候非主題課只有五十音，所以沒出過事。
   * 多了文法和擬聲擬態語之後，寫死會讓這兩個集合的課
   * 配上五十音的照片和「基礎」兩個字。
   */
  const coll = next.topic ? undefined : collectionOf(next.lesson.id) ?? 'basics';
  const cat = next.topic ? categories.find(c => c.id === next.topic!.cat)?.title
    : coll ? collectionMeta[coll].title : '基礎';
  const tp = topicProgress(next.topic?.id ?? coll ?? 'basics', progress.completed);
  // 下一堂落在路線的第幾章（只有有路線的目標才有）：講「走到哪」，不只講「下一堂是什麼」
  const chapter = chapterOfTopic(profile.goal, next.topic?.id, progress.completed);
  const goTab = (screen: string) => (nav as any).navigate('Tabs', { screen });
  const yui = useYuiInbox();
  const jlptFresh = [...jlptPoints, ...jlptQuestions].some(x => isNewJlpt(x.added, today()));
  const todayReadDone = progress.completed.includes(readingLessonId(todayRead.id));
  const todayReadPhoto = photoFor(todayRead.photo);

  /**
   * 功能一覽。首頁原本把同一個功能放好幾次（下一堂課 ×3、複習 ×2、AI ×3、日檢 ×2），
   * 區塊一多反而看不出「這個 App 有什麼」。改成一張八格的表，每個功能只出現一次，
   * 「今天有事」用格子右上角的標記講（待複習數、日檢新題、籤還沒抽），
   * 不再另外排一份「今日計畫」——那份清單的三列全是這裡和酒紅卡的重複。
   *
   * 底部分頁已經有的（主題、單字本、我的）不放；AI 和讀物雖然也有分頁還是放，
   * 因為這張表要回答的是「能做什麼」，少了這兩個最有特色的會讓人以為沒有。
   */
  const features: FeatureItem[] = [
    { kanji: '音', label: '五十音', onPress: () => nav.navigate('Topic', { topicId: 'basics' }) },
    { kanji: '覚', label: '單字複習', badge: due ? String(due) : undefined, onPress: () => nav.navigate('Review') },
    { kanji: '話', label: 'AI 會話', onPress: () => nav.navigate('AIHub') },
    { kanji: '検', label: '日檢考前', badge: jlptFresh ? '新' : undefined, onPress: () => nav.navigate('Jlpt') },
    { kanji: '読', label: '日文讀物', onPress: () => goTab('Readings') },
    { kanji: '流', label: '流行語', onPress: () => nav.navigate('Slang') },
    // 籤沒抽時整格換金色：它原本是深色殼裡的一條，搬進來之後要靠顏色維持「今天第一件事」的份量
    { kanji: '籤', label: '御神籤', badge: d.checkedInToday ? undefined : '抽', gold: !d.checkedInToday,
      onPress: () => nav.navigate('Omikuji') },
    // 戰帖的標記搬到下面的排名賽卡上：這格只管 XP 榜，兩個入口各講各的
    { kanji: '榜', label: '排行榜', onPress: () => nav.navigate('Leaderboard') },
  ];

  const open = () => next.lesson.kind === 'ai'
    ? nav.navigate('Chat', { scenarioId: next.lesson.scenarioId!, lessonId: next.lesson.id })
    : nav.navigate('Lesson', { lessonId: next.lesson.id });

  // 剛走完新手設定：直接進第一堂課（理由見 lib/firstRun.ts）
  useEffect(() => {
    if (consumeFirstLesson()) { open(); return; }
    // 隔天以後回來、還沒被問過通知的人問一次（理由見 askReminderOnReturn）。
    // 晚幾秒才問：一開 App 就跳視窗，他連首頁都還沒看到
    const id = setTimeout(() => { void askReminderOnReturn(); }, 2500);
    return () => clearTimeout(id);
    // 只在掛載時看一次。open 每次 render 都是新的，放進依賴會變成每次 render 都檢查
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * 新手三步。首頁的入口太多，新的人不知道先做哪個，所以把「留下來的人都做過的事」
   * 排成三步，做完一步打一個勾：
   * 1. 完成第一堂課——有了 XP，後面的綁定才有東西可以保存
   * 2. 收藏一個單字——單字本是讓人隔天回來的理由（有東西到期要複習）
   * 3. 訪客：綁定帳號；已登入：試一場 AI 會話
   *
   * 第 3 步訪客和登入者不同。當初是因為訪客的 AI 每天只有 1 次；提到 5 次之後
   * 仍然讓訪客先綁定——綁定是唯一保得住紀錄的事，而 AI 已經由ゆい的訊息帶進去了。
   * 舊理由留著備查：1 次的時候
   * 叫他去試一場會話，第二句就撞到「試用次數已用完」，那是反效果。
   * 三步都做完就自己消失；也可以按「先不用」收起來，不做成擋不掉的東西。
   */
  const [starterHidden, setStarterHidden] = useState(true);
  useEffect(() => {
    AsyncStorage.getItem(STARTER_HIDDEN_KEY).then(v => setStarterHidden(v === '1')).catch(() => setStarterHidden(false));
  }, []);
  const lessonsDone = progress.completed.filter(id => !isReadingLesson(id)).length;
  const starter = [
    { done: lessonsDone > 0, title: '完成第一堂課', sub: `${next.lesson.title} · 約 ${next.lesson.minutes} 分鐘`, onPress: open },
    { done: d.words.length > 0, title: '收藏一個單字', sub: '課程裡每句旁邊的書籤點一下，就會進單字本', onPress: open },
    a.isGuest
      ? { done: false, title: '綁定帳號', sub: '保存學習紀錄，換手機也找得回來', onPress: undefined }
      : { done: d.progress.chats > 0, title: '試一場 AI 會話',
          sub: chatTopic ? `推薦：${chatTopic.title}` : '和 AI 用日語聊一段',
          onPress: () => chatTopic ? nav.navigate('Chat', { scenarioId: `t-${chatTopic.id}` }) : nav.navigate('AIHub') },
  ];
  const starterLeft = starter.filter(x => !x.done).length;
  const showStarter = !starterHidden && starterLeft > 0;
  /**
   * 沒測過程度的人在首頁看到的提示。排行榜上每個人名字旁邊都掛著實力，
   * 沒測的人掛「未測」——這張卡把那件事講出來，給一個理由去測。
   * 「稍後」只藏 3 天：藏一輩子的話，按掉的人就永遠不知道自己在榜上是「未測」。
   * 起始值是藏著，讀完 AsyncStorage 才決定，免得一開首頁先閃一下再消失。
   */
  const [placementSnoozed, setPlacementSnoozed] = useState(true);
  useEffect(() => {
    AsyncStorage.getItem(PLACEMENT_SNOOZE_KEY)
      .then(v => setPlacementSnoozed(!!v && Date.now() - Number(v) < PLACEMENT_SNOOZE_MS))
      .catch(() => setPlacementSnoozed(false));
  }, []);
  const snoozePlacement = () => {
    setPlacementSnoozed(true);
    AsyncStorage.setItem(PLACEMENT_SNOOZE_KEY, String(Date.now())).catch(() => {});
  };
  const showPlacementHint = !d.progress.placement && !placementSnoozed;

  const hideStarter = () => {
    setStarterHidden(true);
    AsyncStorage.setItem(STARTER_HIDDEN_KEY, '1').catch(() => {});
  };

  return (
    // 外層 View 是給浮動按鈕的：它要在 ScrollView 外面，才不會跟著內容捲走
    <View style={{ flex: 1 }}>
    <Screen shell padded={false}>
      {/* 深色殼：頂列＋酒紅大卡 */}
      <View style={{ paddingHorizontal: space.xl, paddingBottom: space.section }}>
        {/* 左邊不放漢堡：它去的「單字複習」下面的白面板已經有一格，重複的入口只是噪音 */}
        <TopBar right={<PlanButton />} />
        {/* 段位條在頂列正下方：XP 每堂課都在漲，要讓人每次開 App 都看得到自己在哪一段 */}
        <View style={{ marginTop: space.xs }}>
          <RankStrip xp={progress.xp} />
        </View>
        {/* ゆい的訊息排在「下一站」上面：一則別人傳來的未讀訊息，比 App 推薦的下一課更讓人想點 */}
        {yui.msg ? (
          <View style={{ marginTop: space.lg }}>
            <YuiMessage compact msg={yui.msg} where="home" onDismiss={yui.hide}
              onOpen={() => openYui((n, p) => nav.navigate(n as any, p as any), yui.msg, 'home')} />
          </View>
        ) : null}

        <WineCard style={{ marginTop: space.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <T variant="small" color="rgba(255,255,255,0.72)">
                {greeting()}{name ? `，${name}` : ''}
              </T>
              <T variant="title" color="#FFFFFF" style={{ marginTop: 2 }} numberOfLines={1}>
                {resumeRef ? '上次的課程' : '下一站'}
              </T>
              {chapter ? (
                <T variant="caption" color="rgba(255,255,255,0.85)" style={{ marginTop: space.xs, fontWeight: '700' }} numberOfLines={1}>
                  {`第 ${chapter.n} 章・${chapter.title}　${chapter.done}/${chapter.total}`}
                </T>
              ) : null}
            </View>
            <RoundButton tapId="下一站" icon="arrow-forward" accessibilityLabel={resumeRef ? '繼續學習' : '開始這一課'} onPress={open} />
          </View>

          <View style={{ marginTop: space.lg }}>
            {/* 站名牌鋪這一課所屬主題的照片。五十音沒有 topic，用 basics 這個假 id 去查 */}
            <StationSign compact kana={next.group} zh={cat ?? ''} bar={next.lesson.title} barColor={t.shell}
              photo={photoFor(next.topic?.id ?? (coll ? collectionMeta[coll].photoKey : 'basics'), next.topic?.cat) ?? undefined} />
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: space.lg, marginBottom: space.md }}>
            <T variant="caption" color="rgba(255,255,255,0.72)">{next.lesson.subtitle}</T>
            <T variant="caption" color="rgba(255,255,255,0.72)">約 {next.lesson.minutes} 分鐘</T>
          </View>
          {/* 點太多會擠成一團（五十音單元有 11 堂），超過 6 站就改用進度條 */}
          {tp.total <= 6
            ? <ProgressDots total={tp.total} done={tp.done} icon="walk" />
            : <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <View style={{ flex: 1 }}>
                  <ProgressBar value={tp.done / tp.total} color="#FFFFFF" track="rgba(255,255,255,0.28)" />
                </View>
                <T variant="caption" color="rgba(255,255,255,0.8)">{tp.done}/{tp.total}</T>
              </View>}
        </WineCard>
      </View>

      {/* 白色面板，大圓角往上疊住酒紅卡 */}
      <Sheet>
        {/* 新手三步排在白面板最上面：它是新的人唯一該看的東西，放在功能一覽下面會被當成又一個區塊 */}
        {/* SectionTitle 自帶區塊間距，放在面板頂端會多出一大段空白，用負邊距抵掉 */}
        {showStarter ? <View style={{ marginTop: -space.section, marginBottom: space.lg }}>
          <SectionTitle title={`新手三步 · 還剩 ${starterLeft} 步`} ja="はじめの一歩" action="先不用" onAction={hideStarter} />
          <Card tone="soft" style={{ paddingVertical: space.sm }}>
            {starter.map((x, i) => (
              <View key={x.title}>
                {i > 0 ? <Rule /> : null}
                <PlanRow n={String(i + 1)} title={x.title} sub={x.sub} done={x.done}
                  onPress={x.done ? undefined : x.onPress} />
              </View>
            ))}
          </Card>
          {/* 綁定那一步直接給按鈕，不導去「我的」：多一頁就多一層流失。
              等第一堂課完成才出現——還沒有 XP 的時候叫人保存紀錄，他沒有東西可以保存 */}
          {a.isGuest && lessonsDone > 0 ? <BindCard placement="home" style={{ marginTop: space.md }} /> : null}
        </View> : null}
        {showPlacementHint ? <PlacementHint style={{ marginBottom: space.md }}
          onStart={() => nav.navigate('Placement', { from: 'home-hint' })} onLater={snoozePlacement} /> : null}
        {/* 功能一覽緊接在面板頂端：第一屏就要看得到 App 的全部家當。
            一張白卡包八格，而不是八塊各自帶陰影的磚——八個浮起來的東西擠在一起就是「雜」 */}
        <Card style={{ paddingVertical: space.lg, paddingHorizontal: space.sm }}>
          {[features.slice(0, 4), features.slice(4)].map((row, i) => (
            <View key={i} style={{ flexDirection: 'row', marginTop: i ? space.lg : 0 }}>
              {row.map(f => <FeatureTile key={f.label} {...f} />)}
            </View>
          ))}
        </Card>
        {/* 程度測驗和排名賽：原本藏在二層沒人找得到，理由見 ChallengeCards */}
        <ChallengeCards style={{ marginTop: space.md }} hidePlacement={showPlacementHint} />

        <SectionTitle title="為你推薦" ja="おすすめ" action="所有主題" onAction={() => goTab('Course')} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl }}
          contentContainerStyle={{ paddingHorizontal: space.xl, gap: space.md, paddingVertical: 4 }}>
          {recs.map(r => {
            const p = topicProgress(r.id, progress.completed);
            return (
              <Card key={r.id} tapId="為你推薦卡" onPress={() => nav.navigate('Topic', { topicId: r.id })} accessibilityLabel={r.title}
                style={{ width: 176 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <TopicThumb topicId={r.id} title={r.title} cat={r.cat} size={44} />
                  <Pill label={p.done ? `${p.done}/${p.total}` : '未開始'} color={p.done ? t.primary : t.sub} />
                </View>
                <T variant="heading" style={{ marginTop: space.md }} numberOfLines={1}>{r.title}</T>
                <T variant="caption" color={t.sub} style={{ marginTop: 3 }} numberOfLines={2}>{r.focus}</T>
              </Card>
            );
          })}
        </ScrollView>

        {/* 評價卡夾在兩段內容中間：放頁尾會被整個滑過去（方案入口和排行榜都踩過） */}
        <ReviewCard placement="list" style={{ marginTop: space.section }} />

        {/* 「今日」只放每天會換的：今日讀物、今日流行語、今日の日本。
            讀物原本是六張橫捲卡，但讀物分頁就是那份清單；首頁只需要告訴他「今天這篇」 */}
        <SectionTitle title="今日精選" ja="きょうの一品" />
        <Card tapId="今日讀物" onPress={() => nav.navigate('Reading', { readingId: todayRead.id })}
          accessibilityLabel={`今日讀物 ${todayRead.titleZh}`} style={{ padding: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            {/* 照片的外層 View 給確定寬高：Image 只下 inset 會照原圖尺寸放大成局部特寫（CLAUDE.md） */}
            <View style={{ width: 84, height: 84, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: t.shell,
              alignItems: 'center', justifyContent: 'center' }}>
              {todayReadPhoto ? <Image source={todayReadPhoto} resizeMode="cover"
                style={{ position: 'absolute', top: 0, left: 0, width: 84, height: 84 }} /> : null}
              {/* 沒照片才壓字：有照片時再疊一個「読」等於同一件事講兩次 */}
              {todayReadPhoto ? null : <Text style={{ fontFamily: fonts.serif, fontSize: 24, color: '#FFFFFF' }}>読</Text>}
            </View>
            <View style={{ flex: 1, paddingRight: space.sm }}>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                <Pill label={genreLabels[todayRead.genre]} color={t.primary} bg={t.primarySoft} />
                {todayReadDone ? <Pill icon="checkmark" label="讀過" color={t.success} bg={t.successSoft} /> : null}
              </View>
              <T variant="heading" style={{ marginTop: 6 }} numberOfLines={1}>{todayRead.titleZh}</T>
              <T variant="caption" color={t.sub} style={{ marginTop: 2 }} numberOfLines={1}>
                {`${todayRead.title}・${todayRead.minutes} 分鐘`}
              </T>
            </View>
          </View>
        </Card>

        {/* 流行語一共 100 個、每天換一個 */}
        <Card tapId="今日流行語" onPress={() => nav.navigate('Slang')} accessibilityLabel={`今日的流行語 ${w.word}`}
          style={{ marginTop: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              {/* Pill 要包一層 row，不然在直向容器裡會被拉成整行寬 */}
              <View style={{ flexDirection: 'row' }}>
                <Pill icon="today" label="今日流行語" color={t.primary} bg={t.primarySoft} />
              </View>
              <T style={{ fontSize: 28, fontFamily: fonts.serifRegular, color: t.heading, lineHeight: 38, marginTop: space.sm }}>{w.word}</T>
              {w.kana ? <T style={{ fontSize: 15, fontFamily: fonts.serifRegular }} color={t.primary}>{w.kana}</T> : null}
            </View>
            <RoundButton icon="arrow-forward" size={40} bg={t.surface2} onPress={() => nav.navigate('Slang')} accessibilityLabel="看更多流行語" />
          </View>
          <T variant="body" color={t.ink} style={{ marginTop: space.sm, fontWeight: '600' }}>{w.meaning}</T>
          <View style={{ backgroundColor: t.surface2, borderRadius: radius.lg, padding: space.md, marginTop: space.md }}>
            <T style={{ fontFamily: fonts.serifRegular, fontSize: 15, color: t.ink }}>{w.example}</T>
            <T variant="caption" color={t.sub} style={{ marginTop: 3 }}>{w.exampleZh}</T>
          </View>
        </Card>

        {/* 節氣、祝日、行事。不是功能一覽的一格：它每天都在變，屬於「今日」這一段 */}
        <SeasonCard onPress={() => nav.navigate('Season')} />

        <BrandFooter />
      </Sheet>
    </Screen>
    <JlptFab onPress={() => nav.navigate('Jlpt')} />
    </View>
  );
}

type FeatureItem = { kanji: string; label: string; onPress: () => void; badge?: string; gold?: boolean };

/**
 * 功能一覽的一格：明體漢字章＋下面一行標籤。
 * 不用照片磚（IconTile）：八張照片排在一起每格都在搶眼，正好是「雜」的來源；
 * 照片留給酒紅卡的站名牌和讀物，這裡只要掃得過去。
 */
function FeatureTile({ kanji, label, onPress, badge, gold }: FeatureItem) {
  const t = useTheme();
  return (
    <Pressable tapId={`首頁功能｜${label}`} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ flex: 1, alignItems: 'center', opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 54, height: 54, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
        backgroundColor: gold ? t.gold : t.surface2 }}>
        <Text style={{ fontFamily: fonts.serif, fontSize: 23, color: gold ? '#231A08' : t.ink, includeFontPadding: false }}>{kanji}</Text>
        {badge ? (
          <View style={{ position: 'absolute', top: -3, right: -6, minWidth: 20, height: 20, paddingHorizontal: 5,
            borderRadius: radius.pill, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center',
            borderWidth: 2, borderColor: t.surface }}>
            <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <Text style={{ marginTop: 7, fontSize: 12, fontWeight: '600', color: t.ink, letterSpacing: -0.2 }}
        numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/** 沒測過程度的人在首頁看到的提示卡。淺金底：首頁的飽和色已經給了「下一站」 */
function PlacementHint({ onStart, onLater, style }: { onStart: () => void; onLater: () => void; style?: object }) {
  const t = useTheme();
  // 未測的人才看得到這張，所以一律發光：淡金底在白面板上本來就容易被當成一般說明滑過去
  return (
    <Glow on radius={radius.lg} style={style}>
    <View style={{ backgroundColor: t.goldSoft, borderRadius: radius.lg, padding: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ width: 44, height: 44, borderRadius: radius.pill, backgroundColor: t.gold,
          alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="speedometer" size={22} color="#231A08" />
        </View>
        <View style={{ flex: 1 }}>
          <T variant="heading" color={t.ink}>你的實力還是「未測」</T>
          <T variant="caption" color={t.sub} style={{ marginTop: 2 }}>
            {'排行榜上每個人都標著程度。20 題、約 3 分鐘，測出詞彙量和 A1〜C2'}
          </T>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
        <Button label="開始測驗" size="md" variant="dark" tapId="首頁｜測驗提示 開始" onPress={onStart} style={{ flex: 1 }} />
        <Button label="稍後" size="md" variant="ghost" tapId="首頁｜測驗提示 稍後" onPress={onLater} />
      </View>
    </View>
    </Glow>
  );
}

/** 新手三步的一列 */
function PlanRow({ n, title, sub, onPress, done }: { n: string; title: string; sub: string; onPress?: () => void; done?: boolean }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} disabled={!onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, opacity: pressed ? 0.65 : 1 })}>
      <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: done ? t.successSoft : t.surface2, alignItems: 'center', justifyContent: 'center' }}>
        {done ? <Ionicons name="checkmark" size={16} color={t.success} />
          : <Text style={{ fontSize: 13, fontWeight: '700', color: t.sub }}>{n}</Text>}
      </View>
      <View style={{ flex: 1 }}>
        <T variant="heading" color={t.ink} numberOfLines={1}>{title}</T>
        <T variant="caption" color={t.sub} numberOfLines={1} style={{ marginTop: 1 }}>{sub}</T>
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={17} color={t.faint} /> : null}
    </Pressable>
  );
}

