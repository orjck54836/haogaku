import { useEffect, useRef, useState } from 'react';
import { View, ScrollView, AppState } from 'react-native';
import { Pressable } from '../ui/Tap';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Button, ProgressBar, Card, Pill } from '../ui';
import SaveButton from '../ui/SaveButton';
import { useTheme, space, radius, fonts } from '../theme';
import { useData } from '../state/data';
import { lessonRef, allLessons, nextLesson, chapterJustDone, routeProgress, ChapterState } from '../content/curriculum';
import { topics as allTopics } from '../content/topics';
import { ChoiceStep, LearnStep, Lesson } from '../content/types';
import { useLesson } from '../lib/useLesson';
import { ActivityIndicator } from 'react-native';
import { speakJa, speakWord, stopSpeech } from '../lib/speech';
import { speakableJa } from '../lib/speakable';
import { StackProps } from '../navigation';
import { lessonXp, rankOf, weightLabel } from '../lib/rank';
import StarReview from '../ui/StarReview';
import LessonPath from '../ui/LessonPath';
import { askReminderAfterLesson, setNextLessonReminder } from '../lib/reminders';
import { RankSeal } from '../ui/RankSeal';
import { RichNote, NoteTable } from '../ui/LearnNote';
import { RankRow } from '../ui/RankCard';
import FollowInvite from '../ui/FollowInvite';
import BindCard from '../ui/BindCard';
import { shareToThreads } from '../lib/share';
import { useAuth } from '../state/auth';
import { isReadingLesson } from '../content/readings';
import { track } from '../lib/analytics';
import LessonFeedback from '../ui/LessonFeedback';
import CultureTip from '../ui/CultureTip';
import TopicWordMap from '../ui/TopicWordMap';
import TopicEats from '../ui/TopicEats';
import { canPractice, practicePhrases } from '../lib/practice';
import { AskYuiChoice } from '../ui/AskYui';

/** 外層：AI 主題課先載入內容 */
export default function LessonScreen(props: StackProps<'Lesson'>) {
  const t = useTheme();
  const { ref, lesson, error, reload: load } = useLesson(props.route.params.lessonId);

  if (lesson) return <LessonPlayer {...props} lesson={lesson} />;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg, padding: space.xl }}>
      <Pressable accessibilityRole="button" accessibilityLabel="離開" onPress={() => props.navigation.goBack()} hitSlop={12}>
        <Ionicons name="close" size={26} color={t.sub} />
      </Pressable>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg }}>
        {error ? <>
          <Ionicons name="cloud-offline-outline" size={44} color={t.faint} />
          <T color={t.sub} style={{ textAlign: 'center' }}>{error}</T>
          <Button label="再試一次" onPress={load} />
        </> : <>
          <ActivityIndicator color={t.primary} size="large" />
          <T variant="heading">正在準備「{ref.topic?.title}・{ref.lesson.title}」</T>
          <T variant="small" color={t.sub} style={{ textAlign: 'center' }}>第一次開啟需要十幾秒，之後就能立即開始</T>
        </>}
      </View>
    </SafeAreaView>
  );
}

function LessonPlayer({ route, navigation, lesson }: StackProps<'Lesson'> & { lesson: Lesson }) {
  const t = useTheme();
  const d = useData();
  const ref = lessonRef(route.params.lessonId)!;
  // 從「單元內容」點某一張進來時，直接跳到那一張
  const jump = route.params.step;
  const startStep = jump !== undefined ? Math.max(0, Math.min(jump, lesson.steps.length - 1))
    : d.progress.resume?.lessonId === lesson.id ? Math.min(d.progress.resume.step, lesson.steps.length - 1) : 0;

  const [step, setStep] = useState(startStep);
  /**
   * 每一題的作答狀態分開存。
   * 原因：可以回到上一題，而回去時必須看得到當時答對／答錯的樣子；
   * 若只用單一組 wrong/solved，一往回走就被清空，看起來像沒作答過。
   */
  const [answers, setAnswers] = useState<Record<number, { wrong: number[]; solved: boolean; hint: string }>>({});
  const cur = answers[step];
  const wrong = cur?.wrong ?? [];
  const solved = cur?.solved ?? false;
  const hint = cur?.hint ?? '';
  const [finished, setFinished] = useState(false);
  const earned = useRef(0);
  /** 已經給過 XP 的題號，回到上一題重答時不再加分 */
  const scored = useRef<Set<number>>(new Set());
  /** 進這一課時的總 XP。完成後拿它跟現在的比，才知道這一課有沒有升段 */
  const xpAtStart = useRef(d.progress.xp);
  // 難度加權：道地說法、情境練習和進階主題的 XP 比基本說法高
  const xp = lessonXp(lesson, ref.topic);
  const s = lesson.steps[step];

  const { isGuest } = useAuth();

  /**
   * 逐步漏斗：每一步第一次走到時記一筆（後端加總進 lessonStats，理由見 functions 的 countLessons）。
   * 「這是不是他的第一堂課」在進來那一刻就鎖住：完成時 completed 會多一筆，之後再算就錯了。
   * 往回翻、從單元內容跳回來看過的步驟不重記，不然一個人會在同一步算成好幾個人
   */
  const firstLesson = useRef(d.progress.completed.filter(id => !isReadingLesson(id)).length === 0);
  /**
   * 同一個課程 id 在初級和進階是兩份不同的內容（便利商店基本說法：初級手寫 7 步、進階產生的 10 步）。
   * 不分開記的話後台把兩份疊成一條漏斗：初級的「上完」落在進階的第 8 步，
   * 看起來像 8 個人裡 6 個在那一步走掉（2026-12-05 實際被這樣誤判過）。
   * 非主題課（五十音、文法）兩階內容一樣，不帶
   */
  const variant = lesson.kind === 'gen' ? d.profile.startLevel : undefined;
  const reached = useRef<Set<number>>(new Set());

  /**
   * 這堂課的成績（完成時送 `lesson_result`、存進 `progress.lessonLog`）。
   * 漏斗只說得出「在哪一步走掉」，說不出「上完的人上得怎樣」——太難和太簡單的課
   * 完成率可能一樣高，要看第一次就答對的比例才分得出來。
   *
   * 每題只看**第一次作答**對不對：可以一直按到對，看最後結果的話每個人都是滿分。
   * 用 ref 不用 answers：從單元內容跳張時 answers 會清空，成績不能跟著清
   */
  const firstTry = useRef<Map<number, boolean>>(new Map());
  const again = useRef(d.progress.completed.includes(lesson.id));
  /** 前景時間：切出去回訊息的時間不算，不然平均時間會被少數人拉到半小時 */
  const activeMs = useRef(0);
  const activeSince = useRef<number | null>(AppState.currentState === 'active' ? Date.now() : null);
  useEffect(() => {
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') { activeSince.current ??= Date.now(); return; }
      if (activeSince.current !== null) { activeMs.current += Date.now() - activeSince.current; activeSince.current = null; }
    });
    return () => sub.remove();
  }, []);
  function reportResult() {
    if (activeSince.current !== null) { activeMs.current += Date.now() - activeSince.current; activeSince.current = Date.now(); }
    const sec = Math.min(3600, Math.round(activeMs.current / 1000));
    const q = firstTry.current.size;
    const ok = [...firstTry.current.values()].filter(Boolean).length;
    track('lesson_result', {
      lesson: lesson.id, q, ok, sec, total: lesson.steps.length, first: firstLesson.current, again: again.current,
      ...(variant ? { v: variant } : {}),
    });
    d.recordLessonResult({ id: lesson.id, q, ok, sec, ...(variant ? { v: variant } : {}), ...(again.current ? { again: true } : {}) });
    // 同一個畫面從單元內容跳回去再上完一次，那次就是重上
    again.current = true;
  }
  useEffect(() => {
    // 完成記成「第 total 步」：漏斗的終點和每一步用同一把尺，後台才直接相減得出流失
    const i = finished ? lesson.steps.length : step;
    if (reached.current.has(i)) return;
    reached.current.add(i);
    track('lesson_step', {
      lesson: lesson.id, step: i, total: lesson.steps.length, first: firstLesson.current, ...(variant ? { v: variant } : {}),
      ...(finished ? {} : { kind: lesson.steps[step].type }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, finished]);

  /**
   * 通知權限在這裡問，不在冷啟動問（理由見 lib/reminders.ts 的 `ensureScheduled`）。
   * 晚 1.2 秒才跳：先讓他看到 +XP，Alert 一進場就蓋住慶祝的話，問句聽起來像在討東西。
   *
   * 升段**不讓位**：第一堂課就給 150 XP 以上，新手的第一堂一定升到 Lv.2。
   * 升段讓位的話第一堂永遠問不到，而只上一堂就離開的人正是最需要提醒的人。
   */
  useEffect(() => {
    if (!finished) return;
    const id = setTimeout(() => { askReminderAfterLesson(); }, 1200);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  /**
   * 明天的課：完成頁預告、當晚的提醒點名同一堂（lib/reminders.ts 的 `setNextLessonReminder`）。
   * 後台 2026-12：當天上第一堂已經從 37% 拉到 82%，但隔天回來一直卡在 23〜25%——
   * 上完就走的人缺的是「明天回來做什麼」。同主題還有下一堂就是那一堂，
   * 主題上完了就用首頁「繼續學習」同一套規則挑，兩邊才不會推不同的課。
   * 有通知權限才回傳時段：沒權限的人寫「20 點提醒你」是在說謊。
   */
  const [chapterDone, setChapterDone] = useState<ChapterState | null>(null);
  const [tomorrow, setTomorrow] = useState<{ title: string; hour: number | null } | null>(null);
  useEffect(() => {
    if (!finished || isReadingLesson(lesson.id)) return;
    const done = d.progress.completed.includes(lesson.id) ? d.progress.completed : [...d.progress.completed, lesson.id];
    const r = nextRef ?? nextLesson(done, d.profile.goal, d.profile.startLevel);
    if (!r || r.lesson.id === lesson.id) return;
    // 主題課的課名只有「基本說法」「道地說法」，單獨出現看不出是哪一課，前面要帶主題名
    const n = { id: r.lesson.id, title: r.topic ? `${r.topic.title}・${r.lesson.title}` : r.lesson.title };
    setTomorrow({ title: n.title, hour: null });
    let alive = true;
    // 完成頁 1.2 秒後可能才問通知權限，答應之後要再問一次時段，「幾點提醒你」才寫得出來
    const ask = () => setNextLessonReminder(n).then(hour => { if (alive && hour !== null) setTomorrow({ title: n.title, hour }); });
    void ask();
    const again = setTimeout(ask, 8000);
    return () => { alive = false; clearTimeout(again); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  useEffect(() => { d.setResume(lesson.id, step); }, [step]);
  // 漏斗起點：完成頁上看得到「跟ゆい演一次」的次數（後台拿 practice_open 除以它）
  useEffect(() => {
    if (finished && ref.topic && canPractice(lesson, ref.topic.id)) track('practice_shown', { lesson: lesson.id });
  }, [finished]);
  // 已在上課時，從「單元內容」點別張回來：跳到那一張
  useEffect(() => {
    if (jump === undefined || route.params.at === undefined) return;
    setStep(Math.max(0, Math.min(jump, lesson.steps.length - 1)));
    setAnswers({}); setFinished(false);
  }, [route.params.at]);
  useEffect(() => {
    if (finished) return;
    if (s.type === 'learn') speakLearn(s);
    else if (s.speak) speakJa(s.speak);
    return () => stopSpeech();
  }, [step, finished]);

  function choose(i: number) {
    const c = s as ChoiceStep;
    if (solved) return;
    if (!firstTry.current.has(step)) firstTry.current.set(step, i === c.answer);
    if (i === c.answer) {
      // 只有第一次答對才給 XP：可以回到上一題，不擋的話來回走就能重複刷分
      if (!scored.current.has(step)) {
        scored.current.add(step);
        const got = wrong.length ? xp.retry : xp.first;
        earned.current += got; d.addXp(got);
      }
      setAnswers(a => ({ ...a, [step]: { wrong, solved: true, hint: '' } }));
    } else {
      // 每題只記第一次答錯：要看的是「幾個人在這題卡住」，不是有人連按五個錯的
      if (!wrong.length) {
        // pick：選了哪個錯的。很多人選同一個的話，多半是那個選項其實也說得通，該改題目
        track('lesson_wrong', { lesson: lesson.id, step, pick: i, total: lesson.steps.length, ...(variant ? { v: variant } : {}) });
        // 記在他自己身上：後台的 lesson_wrong 只有全站加總，ゆい小考要知道的是「他」錯了哪題
        d.recordMiss({ lessonId: lesson.id, line: c.line, lineZh: c.lineZh, question: c.question, answer: c.options[c.answer]?.text ?? '' });
      }
      setAnswers(a => ({ ...a, [step]: { wrong: [...wrong, i], solved: false, hint: c.options[i].hint ?? '再想想看' } }));
    }
  }

  function prev() {
    if (step > 0) setStep(step - 1);
  }

  function next() {
    if (step + 1 < lesson.steps.length) {
      setStep(step + 1);
    } else {
      earned.current += xp.finish; d.addXp(xp.finish);
      reportResult();
      // 章節完成要拿「上這堂之前」的紀錄比，completeLesson 之後就分不出是不是這一堂跨過去的
      const ch = chapterJustDone(d.profile.goal, lesson.id, d.progress.completed);
      if (ch) { setChapterDone(ch); track('route_chapter_done', { chapter: ch.n, goal: d.profile.goal }); }
      d.completeLesson(lesson.id);
      setFinished(true);
    }
  }

  const after = allLessons[ref.index + 1];
  const nextRef = after && after.topic?.id === ref.topic?.id ? after : undefined;
  const canNext = s?.type === 'learn' || solved;

  if (finished) {
    // 升段：拿進來時的 XP 和現在的比。同一堂課裡可能跨段，所以不能只看最後一次加分
    const before = rankOf(xpAtStart.current);
    const after = rankOf(d.progress.xp);
    const leveledUp = after.n > before.n;
    /**
     * 訪客的綁定卡：第 1、3 堂，之後每 5 堂一次。
     * 第一堂就出現是刻意的——那是他第一次有 XP 可以失去，也是訪客流失最多的關口，
     * 等到第 3 堂才問，大部分人已經不在了。之後放寬是因為每次都掛會被當成背景。
     * 和 IG 邀請互斥，綁定優先：沒綁定的人重裝就歸零，追蹤 IG 可以晚點再說。
     *
     * 升段時**照樣出現**（評價和 IG 才讓位）。第一堂課一定升到 Lv.2（155 XP > 150），
     * 以前寫成升段就讓位，結果第一堂的綁定卡一次都沒出現過——最關鍵的那一次。
     */
    const lessonsDone = d.progress.completed.filter(id => !isReadingLesson(id)).length;
    // 評價（星星）不和綁定搶：星星是常駐的小卡，兩張可以同時在
    const askBind = isGuest
      && (lessonsDone === 1 || lessonsDone === 3 || lessonsDone % 5 === 0);
    /**
     * 跟ゆい演一次（見 lib/practice.ts）放在底部按鈕列，和「下一堂」同一個地方。
     * 原本是捲動區裡的一張卡，上線當天只被點過 1 次——完成頁的人眼睛只看底部那排。
     * 「下一堂」仍是主按鈕（酒紅），它是墨色次按鈕，跟「先到這裡」並排：不多佔一列高度。
     * 不傳 lessonId 給會話：這堂已經完成了，傳了會把會話當成另一堂再記一次完成
     */
    const practiceOk = !!ref.topic && canPractice(lesson, ref.topic.id);
    const startPractice = () => {
      track('practice_open', { lesson: lesson.id });
      navigation.navigate('Chat', {
        scenarioId: `t-${ref.topic!.id}`,
        practice: { lessonId: lesson.id, title: `${ref.topic!.title}・${lesson.title}`, phrases: practicePhrases(lesson) },
      });
    };
    const goNext = () => {
      if (!nextRef) return navigation.goBack();
      if (nextRef.lesson.kind === 'ai') navigation.replace('Chat', { scenarioId: nextRef.lesson.scenarioId!, lessonId: nextRef.lesson.id });
      else navigation.replace('Lesson', { lessonId: nextRef.lesson.id });
    };
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
        {/* 中段捲動、按鈕釘在底部：單元進度＋升段＋兩張卡在 iPhone SE 上疊不下，
            但「下一堂」無論如何都要在第一眼看得到 */}
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.md }}>
          <View style={{ alignItems: 'center', marginBottom: space.sm }}>
            <T variant="display" style={{ fontSize: 30, lineHeight: 38, fontFamily: fonts.serifMedium, letterSpacing: -0.3 }}>お疲れさまでした！</T>
            <T color={t.sub} style={{ marginTop: space.xs }}>完成「{lesson.title}」</T>
            {/* 成績標籤統一酒紅底白字、圓角方形（使用者指定）：和其他畫面的狀態 Pill 區隔開，
                讀起來是一排「獎牌」而不是一排標記 */}
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg, flexWrap: 'wrap', justifyContent: 'center' }}>
              <Pill square icon="star" label={`+${earned.current} XP`} color={t.onPrimary} bg={t.primary} />
              <Pill square icon="flame" label={`連續 ${d.streak()} 天`} color={t.onPrimary} bg={t.primary} />
              {/* 難度加成只在真的有加成時出現，不然每堂課都掛一個就沒有訊息量 */}
              {weightLabel(xp.weight) ? <Pill square icon="trending-up" label={weightLabel(xp.weight)!} color={t.onPrimary} bg={t.primary} /> : null}
              {/* 分享做成 Pill 擺在成績旁邊，不另起一顆大按鈕：和成績放一起就是「炫耀這個」的意思 */}
              <Pressable accessibilityRole="button" accessibilityLabel="分享到 Threads" hitSlop={6}
                // 帶主題名：只寫「基本說法」的話，看到貼文的人不知道是哪一課
                onPress={() => shareToThreads(`今天在皓學日語完成了「${ref.topic ? `${ref.topic.title}・` : ''}${lesson.title}」，連續學日文第 ${d.streak()} 天🔥\n\n#日文 #日語學習`, 'share-lesson')}
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                <Pill square icon="share-outline" label="分享" color={t.onPrimary} bg={t.primary} />
              </Pressable>
              {/* 升段又要綁定（新手第一堂一定是這樣）：升段縮成一顆 Pill，大卡讓給綁定卡 */}
              {leveledUp && askBind ? <Pill square icon="ribbon" label={`升到 Lv.${after.n} ${after.name}`} color={t.onPrimary} bg={t.primary} /> : null}
            </View>
          </View>

          {/* 取代原本那顆大打勾：打勾改在進度條上「蓋」在剛完成那格，看得到自己走到哪 */}
          <LessonPath current={ref} completed={d.progress.completed}
            practice={practiceOk ? { done: !!d.progress.practice[ref.topic!.id], onPress: startPractice } : undefined} />

          {/* 走完路線的一章：講「這章學會了什麼」和「下一章去哪」，循序漸進的感覺從這裡來（路線見 content/routes.ts） */}
          {chapterDone ? <ChapterDoneCard ch={chapterDone} next={routeProgress(d.profile.goal, d.progress.completed)?.[chapterDone.n] ?? null}
            onReview={() => navigation.navigate('ChapterReview', { chapter: chapterDone.n, from: 'done' })} /> : null}

          {/* 沒升段的那幾堂也要看到 XP 往哪裡去：只有「+86 XP」看不出意義，
             接著一條「還差 115 XP 升 Lv.3」才有下一個目標。升段那堂由下面的大卡講 */}
          {!leveledUp ? <Card><RankRow xp={d.progress.xp} /></Card> : null}

          {leveledUp && !askBind ? (
            <View style={{ alignItems: 'center', backgroundColor: t.shell,
              borderRadius: radius.xl, paddingVertical: space.xl, paddingHorizontal: space.section, gap: space.sm }}>
              <RankSeal n={after.n} kanji={after.kanji} size={54} />
              <T variant="caption" color={t.gold} style={{ fontWeight: '700', letterSpacing: 1, marginTop: 4 }}>LEVEL UP</T>
              <T style={{ fontSize: 22, fontFamily: fonts.serif }} color="#FFFFFF">Lv.{after.n} {after.name}</T>
              {/* 升段時講「現在搞得定什麼」，比氣氛句更有實感 */}
              <T style={{ fontSize: 14, fontWeight: '700' }} color="#FFFFFF">現在的你：{after.scene}</T>
            </View>
          ) : null}

          {/* 綁定和 IG 互斥、綁定優先；升段那次 IG 讓位給慶祝。
              星星不讓位：還沒去商店評過的人每一堂都要看得到（理由見 StarReview 檔頭） */}
          {/* 課後回饋排在綁定和星星前面：它一鍵就答完，而且是唯一說得出「哪一堂、哪裡不好」的地方 */}
          {/* 小知識排在回饋前面：它是這一頁唯一的「內容」，其他都是按鈕和卡 */}
          <CultureTip topicId={ref.topic?.id} kind={lesson.genKind} source={lesson.title} />
          {/* 圖鑑排在小知識後面：兩張都是內容。只推打得開的（理由見 TopicWordMap 檔頭） */}
          <TopicWordMap topicId={ref.topic?.id} where="done" />
          {/* 吃遍日本那章的四個主題：剛學完的句子，下一步是找一家真的店用（見 TopicEats 檔頭） */}
          <TopicEats topicId={ref.topic?.id} where="done" />
          <LessonFeedback lessonId={lesson.id} first={firstLesson.current} />
          {askBind ? <BindCard placement="done" /> : null}
          {!leveledUp && !askBind ? <FollowInvite placement="done" /> : null}
          <StarReview />
        </ScrollView>
        {/* 上緣留白＋細線：捲動區的卡片會被切在這條邊上，沒有隔開的話被切掉的那半截字
            緊貼著底下的預告，看起來像亂碼 */}
        <View style={{ paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.md,
          borderTopWidth: 1, borderTopColor: t.line, backgroundColor: t.bg }}>
          {tomorrow ? (
            <T variant="caption" color={t.sub} style={{ textAlign: 'center', marginBottom: space.sm }}>
              {tomorrow.hour !== null
                ? `明天 ${tomorrow.hour} 點提醒你接著上「${tomorrow.title}」`
                : `明天接著上「${tomorrow.title}」`}
            </T>
          ) : null}
          {nextRef ? <Button label={`下一堂：${nextRef.lesson.title}`} icon="arrow-forward" variant="accent" onPress={goNext} /> : null}
          {practiceOk ? (
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
              <Button label="跟ゆい演一次" icon="chatbubbles" variant="dark" size="md" tapId="跟ゆい演一次" style={{ flex: 3 }} onPress={startPractice} />
              <Button label={nextRef ? '先到這裡' : '完成'} variant={nextRef ? 'ghost' : 'outline'} size="md" style={{ flex: 2 }} onPress={() => navigation.goBack()} />
            </View>
          ) : (
            <Button label={nextRef ? "先到這裡" : "完成"} variant={nextRef ? "ghost" : "primary"} style={{ marginTop: space.sm }} onPress={() => navigation.goBack()} />
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.md }}>
        <Pressable accessibilityRole="button" accessibilityLabel="離開，進度會保存" onPress={() => navigation.goBack()} hitSlop={12}>
          <Ionicons name="close" size={26} color={t.sub} />
        </Pressable>
        <View style={{ flex: 1 }}><ProgressBar value={(step + (canNext ? 1 : 0)) / lesson.steps.length} color={t.success} height={8} /></View>
        <T variant="caption" color={t.sub}>{step + 1}/{lesson.steps.length}</T>
        <Pressable accessibilityRole="button" accessibilityLabel="看這一課的全部內容" hitSlop={10}
          onPress={() => navigation.navigate('LessonContent', { lessonId: lesson.id })}>
          <Ionicons name="list" size={24} color={t.primary} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: space.xl, paddingTop: space.sm }}>
        <T variant="caption" color={t.primary}>{ref.group} · {lesson.title}</T>
        {s.type === 'learn' ? <LearnCard s={s} source={lesson.title} /> : (
          <View>
            <View style={{ backgroundColor: t.shell, borderRadius: radius.lg, padding: space.lg, marginTop: space.md }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <T variant="caption" color="#FFFFFF" style={{ opacity: 0.75 }}>{s.label}</T>
                {/* 情境題的 speak 常混著中文敘述：喇叭和收藏只認裡面的日文，整句都是中文就不給 */}
                {s.speak && speakableJa(s.speak) ? (
                  <View style={{ flexDirection: 'row', gap: space.lg }}>
                    <SaveButton ja={speakableJa(s.speak)} zh={s.lineZh ?? (lesson.kind === 'kana' ? undefined : s.options[s.answer].text)} source={lesson.title} color="#FFFFFF" compact />
                    <Pressable accessibilityRole="button" accessibilityLabel="再聽一次" onPress={() => speakJa(s.speak!)} hitSlop={10}>
                      <Ionicons name="volume-high" size={20} color="#FFFFFF" />
                    </Pressable>
                  </View>
                ) : null}
              </View>
              <T style={{ fontSize: lesson.kind === 'kana' && s.line.length <= 3 ? 56 : 20, lineHeight: lesson.kind === 'kana' && s.line.length <= 3 ? 72 : 32, marginTop: space.sm, fontFamily: fonts.serifMedium, textAlign: lesson.kind === 'kana' ? 'center' : 'left' }} color="#FFFFFF">
                {s.line}
              </T>
              {solved && s.lineZh ? <T variant="small" color="#FFFFFF" style={{ opacity: 0.8, marginTop: space.sm }}>{s.lineZh}</T> : null}
            </View>

            <T variant="heading" style={{ marginTop: space.xl, marginBottom: space.md }}>{s.question}</T>
            {s.options.map((o, i) => {
              const right = solved && i === s.answer;
              const bad = wrong.includes(i);
              return (
                <Pressable tapId="選項" key={i} accessibilityRole="button" disabled={solved || bad} onPress={() => choose(i)}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, padding: space.lg, marginBottom: space.sm,
                    backgroundColor: right ? t.successSoft : bad ? t.dangerSoft : t.surface2,
                    opacity: pressed ? 0.7 : bad ? 0.55 : 1 })}>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontSize: 18, lineHeight: 26, fontFamily: fonts.serifMedium }} color={t.heading}>{o.text}</T>
                    {/* 中文意思等作答後才顯示：答對後全部顯示，答錯的選項當下顯示 */}
                    {o.sub && (solved || bad) ? <T variant="small" color={t.sub} style={{ marginTop: 2 }}>{o.sub}</T> : null}
                  </View>
                  {right ? <Ionicons name="checkmark-circle" size={24} color={t.success} /> : null}
                  {bad ? <Ionicons name="close-circle" size={24} color={t.danger} /> : null}
                  {solved && o.sub ? <View style={{ marginLeft: space.md }}><SaveButton ja={o.text} zh={o.sub} source={lesson.title} compact /></View> : null}
                </Pressable>
              );
            })}
            {solved ? (
              <View style={{ flexDirection: 'row', gap: space.sm, backgroundColor: t.successSoft, borderRadius: radius.lg, padding: space.md, marginTop: space.sm }}>
                <Ionicons name="bulb-outline" size={18} color={t.success} />
                <T variant="small" color={t.success} style={{ flex: 1, lineHeight: 20 }}>{s.explain}</T>
              </View>
            ) : hint ? (
              <View style={{ flexDirection: 'row', gap: space.sm, backgroundColor: t.dangerSoft, borderRadius: radius.lg, padding: space.md, marginTop: space.sm }}>
                <Ionicons name="information-circle-outline" size={18} color={t.danger} />
                <T variant="small" color={t.danger} style={{ flex: 1 }}>{hint}</T>
              </View>
            ) : null}
            {/* 選錯過就能問ゆい「為什麼不是這個」：答對之後也留著，揭曉時最想知道剛剛那個哪裡不對。
                五十音課不給：「為什麼不是 さ」沒有可以講的道理 */}
            {wrong.length && lesson.kind !== 'kana' ? (
              <AskYuiChoice key={`${step}-${wrong[wrong.length - 1]}`} level={d.profile.startLevel} source={lesson.title} solved={solved}
                input={{ kind: 'choice', line: s.line, lineZh: s.lineZh, question: s.question,
                  answer: s.options[s.answer]?.text ?? '', pick: s.options[wrong[wrong.length - 1]]?.text ?? '', explain: s.explain }} />
            ) : null}
          </View>
        )}
      </ScrollView>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.xl, paddingTop: space.sm }}>
        {step > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="回到上一題" onPress={prev}
            style={({ pressed }) => ({ width: 56, height: 56, borderRadius: radius.pill, backgroundColor: t.surface2,
              alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
            <Ionicons name="arrow-back" size={24} color={t.sub} />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <Button label={step + 1 < lesson.steps.length ? (s.type === 'learn' ? '記住了，下一個' : '下一題') : '完成這一課'}
            variant="primary" disabled={!canNext} onPress={next} />
        </View>
      </View>
    </SafeAreaView>
  );
}

/**
 * 走完一章的卡。墨色底和升段卡同一種「成就」語氣，金色只用在眉標。
 * 總複習的入口放這裡：剛走完一章是最自然的「回頭看一遍」時機（理由見 lib/chapterReview.ts）。
 * 用金色按鈕：墨色底上唯一的按鈕，而「下一堂」的酒紅主按鈕還在底部，兩個不搶
 */
function ChapterDoneCard({ ch, next, onReview }: { ch: ChapterState; next: ChapterState | null; onReview: () => void }) {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: t.shell, borderRadius: radius.xl, padding: space.xl, gap: space.xs }}>
      <T variant="caption" color={t.gold} style={{ fontWeight: '800', letterSpacing: 1 }}>{`第 ${ch.n} 章完成`}</T>
      <T style={{ fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.3 }} color="#FFFFFF">{ch.title}</T>
      <T variant="small" color="rgba(255,255,255,0.8)">{`現在的你：${ch.desc}`}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm }}>
        {ch.topics.map(id => (
          <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: space.md,
            borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.12)' }}>
            <Ionicons name="checkmark" size={14} color={t.gold} />
            <T variant="caption" color="#FFFFFF">{allTopics.find(x => x.id === id)?.title ?? id}</T>
          </View>
        ))}
      </View>
      {next ? (
        <T variant="caption" color="rgba(255,255,255,0.72)" style={{ marginTop: space.sm }}>
          {`下一章：第 ${next.n} 章・${next.title}`}
        </T>
      ) : null}
      <Button label={`做第 ${ch.n} 章總複習・10 題`} icon="refresh" variant="gold" size="md" tapId="章末總複習・完成頁"
        style={{ marginTop: space.md }} onPress={onReview} />
    </View>
  );
}

/**
 * 講解卡的朗讀。**單獨一個詞**（沒有句讀、不超過 4 個字）唸卡上標的讀音，句子照原文唸。
 * 單詞沒有上下文，TTS 只能猜：「空」標から唸成そら、「辛い」標からい唸成つらい，
 * 卡上寫的讀音和耳朵聽到的不一樣。句子有前後文，而且全換成假名會唸得斷斷續續，所以不換。
 */
function speakLearn(s: LearnStep) {
  const word = s.ja.length <= 4 && !/[、。，,！!？?\s]/.test(s.ja);
  return word ? speakWord(s.ja, s.reading) : speakJa(s.ja);
}

function LearnCard({ s, source }: { s: LearnStep; source: string }) {
  const t = useTheme();
  const big = s.ja.length <= 2;
  return (
    <Card style={{ marginTop: space.md, alignItems: 'center', paddingVertical: space.xxl }}>
      <Pill label="新內容" color={t.primary} bg={t.primarySoft} />
      <Pressable tapId="播放句子" accessibilityRole="button" accessibilityLabel={`播放 ${s.ja}`} onPress={() => speakLearn(s)} style={{ marginTop: space.lg }}>
        <T style={{ fontSize: big ? 88 : 30, lineHeight: big ? 112 : 44, fontFamily: fonts.serifMedium, textAlign: 'center' }} color={t.heading}>{s.ja}</T>
      </Pressable>
      {s.reading ? <T style={{ fontSize: big ? 22 : 15, marginTop: space.xs }} color={t.sub}>{s.reading}</T> : null}
      <T variant="heading" style={{ marginTop: space.lg }}>{s.zh}</T>
      {s.table ? <View style={{ alignSelf: 'stretch', marginTop: space.md }}><NoteTable rows={s.table} /></View> : null}
      {s.note ? <View style={{ marginTop: space.sm }}><RichNote text={s.note} center /></View> : null}
      <View style={{ flexDirection: 'row', gap: space.xl, marginTop: space.xl }}>
        <Pressable accessibilityRole="button" onPress={() => speakLearn(s)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} hitSlop={8}>
          <Ionicons name="volume-high-outline" size={18} color={t.primary} />
          <T variant="small" color={t.primary} style={{ fontWeight: '600' }}>再聽一次</T>
        </Pressable>
        {big ? null : <SaveButton ja={s.ja} zh={s.zh} source={source} />}
      </View>
    </Card>
  );
}
