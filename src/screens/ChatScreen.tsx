import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { habitLog, topHabits, habitMemo } from '../lib/habits';
import { View, TextInput, FlatList, KeyboardAvoidingView, Platform, Alert, ScrollView, ActivityIndicator, Keyboard } from 'react-native';
import { Pressable } from '../ui/Tap';
import AiCost from '../ui/AiCost';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Pill } from '../ui';
import SaveButton from '../ui/SaveButton';
import { useTheme, space, radius, shadows, fonts } from '../theme';
import { useData, goalLabel } from '../state/data';
import { scenarioById } from '../content/scenarios';
import { aiChatReply, aiCoach, aiReport, warmChat, ChatMsg, ChatReply } from '../lib/ai';
import { track } from '../lib/analytics';
import { speakJa, stopSpeech, cacheAudio, onSpeakingChange } from '../lib/speech';
import { ChatStage, avatarFor, AvatarMood } from '../ui/ChatAvatar';
import { startListening, speechInputAvailable } from '../lib/stt';
import { StackProps } from '../navigation';
import { CHAT_XP, rankOf } from '../lib/rank';
import { chatMemory } from '../lib/reports';
import { isReadingLesson } from '../content/readings';
import { openingHints } from '../content/openingHints';
import { eventHints } from '../lib/inbox';
import { PRACTICE_TURNS } from '../lib/practice';
import { quotaUpsell } from '../lib/upsell';
import { addDoc, collection } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

type Bubble =
  | { id: string; from: 'ai'; ja: string; reading?: string; zh: string }
  | { id: string; from: 'me'; text: string; correction?: ChatReply['correction']; praise?: string; first?: boolean };

const MAX_TURNS = 12;
/**
 * 一般會話聊到這裡就主動問要不要看分析。後台 12/11：「返回」被按 99 次、「結束並分析」只有 34 次——
 * 大部分人聊到一半直接走掉，從沒看過分析，而「她記得你的老毛病」是在分析頁才看得到。
 * 不知道要聊多久的人也撐不下去；看得到「再 2 句」比較會說完。上限仍是 MAX_TURNS，想聊的人照聊
 */
const SOFT_TURNS = 6;

/**
 * 沒有假名就當成他用中文說的。
 * 用中文回答是被允許的（不會的就先講中文），但畫面要換一種說法：
 * 那不是「說錯了要改」，是「這句日文可以這樣說」——對初學者這兩句話的重量差很多。
 */
const hasKana = (x: string) => /[\u3040-\u30ff]/.test(x);

/**
 * 卡住多久才輕推一下。
 * 太短像在催；太長的話人已經放棄、滑掉 App 了。15 秒約是看完回覆、想一下還是想不出來的時間
 */
const NUDGE_MS = 15_000;
/** 一場最多推兩次：每句都推就變成在監視他 */
const MAX_NUDGES = 2;

export default function ChatScreen({ route, navigation }: StackProps<'Chat'>) {
  const t = useTheme();
  const d = useData();
  const scenario = scenarioById(route.params.scenarioId)!;
  const level = d.profile.startLevel;
  /**
   * 課後跟ゆい演一次（見 lib/practice.ts）：ゆい扮演這個情境的對方，帶著剛上完那堂的句子。
   * 用這個主題自己的情境（任務、角色、分析都對得上），只把臉和聲音換成ゆい——
   * 邀請是她發的，進來卻換成陌生店員的臉，就不是「跟ゆい練」了。
   */
  const practice = route.params.practice;
  /** 這一場的 id：後端認它，整場只扣一次額度（functions 的 usePracticeTurn）。每次進來都是新的一場 */
  const practiceId = useRef(practice ? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}` : undefined).current;
  /** 課後練習只演幾句就收：知道快結束了才撐得完，一般會話 12 句對剛上完課的人太長 */
  const maxTurns = practice ? PRACTICE_TURNS : MAX_TURNS;

  /**
   * 送給 AI 的「我是誰」。每次呼叫都要帶——後端是無狀態的，不帶就等於每場都重新認識。
   * 用 useMemo 不是為了效能，是為了讓同一場會話從頭到尾看到同一份記憶：
   * 中途存了新分析的話，重算會讓 AI 在對話進行到一半時突然「想起」還沒發生的事。
   */
  const memory = useMemo(() => {
    const rank = rankOf(d.progress.xp);
    return chatMemory({
      scenarioId: scenario.id,
      reports: d.reports,
      notes: d.progress.chatNotes,
      words: d.words,
      rank: `Lv.${rank.n} ${rank.name}`,
      streak: d.progress.streak,
      // 讀物也記在 completed 裡，不排掉的話課程數會灌水（見 content/readings）
      lessons: d.progress.completed.filter(x => !isReadingLesson(x)).length,
      habit: habitMemo(topHabits(habitLog(d.progress.habitLog, d.reports))),
    });
  }, []);
  const learner = useMemo(() => ({
    jaName: d.profile.jaName || d.profile.nickname || undefined,
    intro: d.profile.intro || undefined,
    goal: goalLabel[d.profile.goal],
    ...memory,
    // 舊版後端不認得這一格，會直接忽略：句子條和提示照樣在畫面上，只是角色不會刻意製造用上的時機
    ...(practice ? { lesson: { title: practice.title, phrases: practice.phrases } } : {}),
  }), []);
  /**
   * 寫死的開場白（`scenario.opening`）**只給第一次**。
   *
   * 那幾句是「はじめまして！ゆいです。台湾から来たんですか？」這種初次見面的台詞，
   * 第二次之後再出現就是整場最明顯的「它根本不記得我」——而且它是手機端自己塞的，
   * 後端的記憶再完整也蓋不掉它。練過就改走 AI 開場，讓它從記憶接上一次的話題。
   */
  /**
   * 從ゆい的訊息點進來的（首頁那張、通知），她傳的那句就是開場：
   * 使用者看到的是「回她的訊息」，進來卻換成另一句開場白就接不上了。
   * 也順便省掉一次 AI 開場的呼叫。
   */
  const opener = route.params.opener;
  const via = route.params.via;
  /** 是不是從ゆい的訊息點進來的：籤頁「跟ゆい聊這句」也走 opener，但不是她傳的那則 */
  const fromInbox = !!opener && !via;
  // 課後練習一律從這個情境的開場白開始：要演的就是剛學的那一幕，接上次聊的反而離題
  const opening = opener?.ja ?? (memory.times && !practice ? undefined : scenario.opening);
  const openingZh = opener ? opener.zh : scenario.openingZh ?? '';

  const [bubbles, setBubbles] = useState<Bubble[]>(opening ? [{ id: 'open', from: 'ai', ja: opening, zh: openingZh }] : []);
  const [history, setHistory] = useState<ChatMsg[]>(opening ? [{ role: 'assistant', content: opening }] : []);
  // 第一句的提示是手寫的：固定開場白見 content/openingHints，ゆい因上課／讀物傳來的訊息見 lib/inbox 的 eventHints。
  // followUp 那種 AI 寫的訊息認不出來，沒有提示
  // ゆい的 welcome 就是「交朋友」的固定開場白，走 opener 這條路但 eventHints 不認得它，
  // 新人第一次跟她聊天就一個提示都沒有。所以 opener 認不出來時，只要那句正好是這個情境的開場白，就用開場白的提示；
  // 不是同一句的話不能借（提示是對著那一句寫的，答非所問比沒有更糟）
  const firstHints = (opener ? eventHints(opener.ja) : undefined)
    ?? (opening && opening === scenario.opening ? openingHints[scenario.id.replace(/^t-/, '')] : undefined);
  const [hints, setHints] = useState<{ ja: string; zh: string }[]>(firstHints?.hints ?? []);
  const [frame, setFrame] = useState<ChatReply['frame'] | null>(firstHints?.frame ?? null);
  const [frameOpen, setFrameOpen] = useState(false);
  const [nudge, setNudge] = useState(false);
  /** 第二段（稱讚、糾正、提示）還在產。回覆已經出來了，這段不擋輸入 */
  const [coaching, setCoaching] = useState(false);
  /** 每送一句加一。第二段回來時對不上就是使用者已經送了下一句，那份提示是舊的 */
  const turnSeq = useRef(0);
  const nudges = useRef(0);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [missionDone, setMissionDone] = useState(false);
  const [showZh, setShowZh] = useState<Record<string, boolean>>({});
  /**
   * 初級預設攤開翻譯。會話頁點最多的按鈕是「看翻譯」（12/11 後台 210 次，比送出還多）：
   * 初學者每句都要點一次，等於每句都被提醒「你看不懂」，而看不懂是不敢回的主因。
   * 進階照舊收著——看得懂的人不需要中文擋在日文下面
   */
  const zhByDefault = level === 'L2';
  /** 主動收尾卡按了「繼續聊」就不再出現 */
  const [wrapDismissed, setWrapDismissed] = useState(false);
  const list = useRef<FlatList<Bubble>>(null);
  const [listening, setListening] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const [loadingVoice, setLoadingVoice] = useState<string | null>(null);
  const voice = practice ? 'female' : scenario.voice ?? 'female';
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => onSpeakingChange(setSpeaking), []);
  /** 稱讚／第一句說出口時加一，讓頭像跳一下（見 ui/ChatAvatar 的 cheer） */
  const [cheer, setCheer] = useState(0);
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    // iOS 用 will：等鍵盤完全出來才縮，畫面會先被擠一下再彈回來
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  /** 自己要跳走（結束並分析）時不要再攔截 */
  const leaving = useRef(false);
  /** 最後一則回覆帶的「下次ゆい要傳的訊息」，離開時才存（見 lib/inbox.ts） */
  const followUp = useRef<{ ja: string; zh: string } | null>(null);
  /** 離開的每一條路都要留。輪數不夠的不留：一兩句就走的通常是點錯，接著問只會很突兀 */
  function queueFollowUp(turns: number) {
    if (turns >= 2 && followUp.current) d.queueYui({ ...followUp.current, from: scenario.id });
  }

  /** 播放並在語音準備好之前，於喇叭圖示顯示轉圈 */
  async function play(id: string, ja: string, audio?: string) {
    setLoadingVoice(id);
    try {
      if (audio) await cacheAudio(ja, voice, audio);
      await speakJa(ja, voice);
    } finally {
      setLoadingVoice(v => (v === id ? null : v));
    }
  }
  const userTurns = history.filter(m => m.role === 'user').length;
  /** 課後練習演滿了：輸入收起來，換成「看分析」那張收尾卡 */
  const practiceDone = !!practice && userTurns >= PRACTICE_TURNS;
  const wrapOffer = !practice && userTurns >= SOFT_TURNS && !wrapDismissed;
  useEffect(() => { if (wrapOffer) track('chat_wrap_shown', { scenario: scenario.id }); }, [wrapOffer]);
  /**
   * 演滿就記進度（單元進度條的「實戰」那格打勾），不等按分析：訪客沒有分析額度，
   * 而且「演完」是他自己做到的，跟有沒有看分析無關。結束並分析時說了兩句以上也算（見 finish）
   */
  const practiceMarked = useRef(false);
  function markPractice() {
    if (!practice || practiceMarked.current) return;
    practiceMarked.current = true;
    d.finishPractice(scenario.id.replace(/^t-/, ''));
    track('practice_done', { scenario: scenario.id, turns: userTurns });
  }
  useEffect(() => { if (practiceDone) markPractice(); }, [practiceDone]);

  /**
   * 離開前先問一聲。
   * 原因：AI 的回覆是非同步的，直接退出時那一句（和它的語音）會在使用者
   * 已經切到別的畫面之後才回來，變成「人走了 AI 才開口」。
   * 攔在這裡，既能提醒進度不會留著，也有時間把播放和收音收乾淨。
   *
   * 用自己的返回鍵，不用 beforeRemove + preventDefault：native-stack 的
   * 原生返回鍵和滑動手勢是在原生層先把畫面移掉才通知 JS，攔不住——
   * 實測會先跳回上一頁，提示才疊在上面出現（還會噴 removed natively 警告）。
   * 所以關掉原生返回鍵和手勢，出口只留這一個。
   */
  function leave() {
    leaving.current = true;
    /**
     * 沒做分析就離開也要留下「聊到哪」。
     * 記憶原本只從分析報告來，而分析要主動按「結束並分析」才有——
     * 中途返回的那幾場在程式眼裡等於沒發生過，所以下次進來 AI 只能當他是第一次。
     */
    const tail = [...history].reverse().find(m => m.role === 'user')?.content ?? '';
    d.saveChatNote(scenario.id, userTurns, tail);
    queueFollowUp(userTurns);
    stopSpeech();
    stopRef.current?.();
    navigation.goBack();
  }

  /**
   * 說過話才按返回：講清楚「結束並分析」換得到什麼，再讓他選。
   *
   * 12/15 後台：會話頁「返回」75 下、「結束並分析」25 下、6 句收尾卡的「看分析」3 下。
   * 原本的文案只說「不會保留」，沒說按分析能拿到什麼（這場的 XP、ゆい指出哪裡說得好），
   * 看起來像兩個都是損失、選離開比較快。選項是系統 Alert，點擊不會進 tapStats，
   * 所以另外送 `chat_leave_prompt` → `chat_leave_choice {choice}`，才看得到改了有沒有用。
   */
  function confirmLeave() {
    if (userTurns === 0 && !busy) return leave();
    stopSpeech();
    if (userTurns === 0) {
      Alert.alert('對方還在回覆', '這場對話不會保留。', [
        { text: '繼續對話', style: 'cancel' },
        { text: '離開', style: 'destructive', onPress: leave },
      ]);
      return;
    }
    const base = { scenario: scenario.id, turns: userTurns, practice: !!practice };
    track('chat_leave_prompt', base);
    const pick = (choice: string, then: () => void) => () => { track('chat_leave_choice', { ...base, choice }); then(); };
    Alert.alert(
      `你說了 ${userTurns} 句，先收下這場？`,
      `按「結束並分析」就算練完這場（+${CHAT_XP} XP），ゆい會告訴你哪裡說得好、哪一句可以更自然（用今天 1 次分析）。\n\n直接離開的話 XP 不會保留，只有「聊到哪」會留給下一場。`,
      [
        { text: `結束並分析（+${CHAT_XP} XP）`, onPress: pick('report', () => { void finish(); }) },
        { text: '繼續對話', style: 'cancel', onPress: pick('stay', () => {}) },
        { text: '直接離開', style: 'destructive', onPress: pick('leave', leave) },
      ],
    );
  }

  useEffect(() => {
    // 補上會話漏斗的入口：以前只有 chat_finish，分不出是沒人進來還是進來就走
    track('chat_open', { scenario: scenario.id, inbox: fromInbox, practice: !!practice, ...(via ? { via } : {}) });
    // 打開了就算讀過。放在這裡不放在點擊處：通知點進來的那條路不經過首頁
    // 籤頁進來的不清：她傳的那則（可能是小考邀請）還沒讀
    if (fromInbox) d.clearInbox();
    // 有預設開場白時第一次打後端是使用者的第一句，趁他在聽、在想的時候先預熱，冷啟動就不會算在他頭上。
    // 沒有開場白的話 openWithAI 本身就會叫醒後端，不必多打一次
    if (opening) { warmChat(); play('open', opening); }
    else openWithAI();
    return () => { stopSpeech(); stopRef.current?.(); };
  }, []);

  /**
   * 第二段：在背景要稱讚、糾正和提示。
   *
   * 不 await 在送出流程裡：回覆一出來就讓他讀、讓他聽，這段大約在他讀完時補上。
   * 失敗就算了——對話照常進行，只是這句沒有提示；跳錯誤框會把一段順暢的對話打斷。
   */
  function coach(msgs: ChatMsg[], myId?: string) {
    const seq = ++turnSeq.current;
    setCoaching(true);
    aiCoach(scenario, level, msgs, learner)
      .then(c => {
        if (myId) {
          setBubbles(b => b.map(x => (x.id === myId && x.from === 'me'
            ? { ...x, correction: c.correction, praise: c.praise || undefined } : x)));
          // 和畫面上「這裡很棒」那張卡同一個條件：沒有假名不稱讚（見 renderItem）
          const mine = msgs.filter(m => m.role === 'user').pop()?.content ?? '';
          if (c.praise && hasKana(mine)) setCheer(n => n + 1);
        }
        if (c.followUp) followUp.current = c.followUp;
        // 他已經送出下一句的話，這份提示回應的是上一句，放上去只會對不上
        if (seq !== turnSeq.current) return;
        setHints(c.hints ?? []);
        setFrame(c.frame ?? null);
      })
      .catch(e => console.warn('aiCoach failed', e))
      .finally(() => { if (seq === turnSeq.current) setCoaching(false); });
  }

  /** 沒有預設開場白的情境，由 AI 依角色先開口 */
  async function openWithAI() {
    setBusy(true);
    try {
      const t0 = Date.now();
      const r = await aiChatReply(scenario, level, [], learner, practiceId);
      trackWait(0, t0);
      d.setAiRemaining(r.remaining);
      const msgs: ChatMsg[] = [{ role: 'assistant', content: r.reply }];
      setHistory(msgs);
      setBubbles([{ id: 'open', from: 'ai', ja: r.reply, reading: r.reading || undefined, zh: r.replyZh }]);
      play('open', r.reply);
      coach(msgs);
    } catch (e: any) {
      // 免費版額度用完：給升級面板，關掉一樣回上一頁（沒有開場白，這頁留著也沒事做）
      if (quotaUpsell(e, 'chat', () => navigation.goBack())) return;
      Alert.alert('無法開始會話', e.message, [{ text: '返回', onPress: () => navigation.goBack() }]);
    } finally { setBusy(false); }
  }

  /**
   * 卡住時輕推一下。
   *
   * 初學者不說話，多半不是不想說，是不知道第一個字怎麼起頭；就這樣盯著畫面，下一步就是滑掉 App。
   * 推的是固定的一段字，不叫 AI：要花錢、要等的東西不能拿來救「已經在猶豫」的人。
   * 不放進 history：那是給他看的，不是對話的一部分，送給 AI 只會讓角色接不上。
   */
  const waitingForMe = !busy && !coaching && !listening && !input && history.length > 0
    && history[history.length - 1].role === 'assistant' && !leaving.current;
  useEffect(() => {
    if (!waitingForMe || nudges.current >= MAX_NUDGES || userTurns >= maxTurns) return;
    const id = setTimeout(() => {
      nudges.current += 1;
      setNudge(true);
      track('chat_nudge', { scenario: scenario.id, turn: userTurns });
    }, NUDGE_MS);
    return () => clearTimeout(id);
  }, [waitingForMe, history.length]);
  // 開始打字或收音就收起來：他已經動起來了，提示留著只是擋畫面
  useEffect(() => { if (input || listening) setNudge(false); }, [input, listening]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: scenario.title,
      headerBackVisible: false,
      gestureEnabled: false,
      headerLeft: () => (
        <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={confirmLeave} hitSlop={10}
          style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="chevron-back" size={26} color={t.ink} />
          <T color={t.ink} style={{ fontSize: 17 }}>返回</T>
        </Pressable>
      ),
      headerRight: () => (
        <Pressable tapId="結束並分析" accessibilityRole="button" onPress={finish} disabled={reporting || userTurns === 0} hitSlop={10}>
          {reporting ? <ActivityIndicator color={t.primary} />
            : <T variant="small" color={userTurns ? t.primary : t.faint} style={{ fontWeight: '800' }}>結束並分析</T>}
        </Pressable>
      ),
    });
  });

  /**
   * 回覆等了多久（只記成功的）。不知道「慢」是不是讓人不想講下去的原因：
   * 中位數超過 3 秒的話，下一步該處理速度而不是介面。第 0 句是開場（常是冷啟動），分開看
   */
  function trackWait(turn: number, t0: number) {
    track('chat_reply_wait', { scenario: scenario.id, turn, ms: Date.now() - t0, practice: !!practice });
  }

  async function send(text: string) {
    const msg = text.trim();
    if (!msg || busy || history.length === 0) return;
    if (msg.length > 200) return Alert.alert('句子太長了', '一次請輸入 200 字以內');
    if (userTurns >= maxTurns) return Alert.alert('這場會話已經很充實了', '按右上角「結束並分析」看看你的表現吧');
    const myId = `me-${Date.now()}`;
    const nextHistory: ChatMsg[] = [...history, { role: 'user', content: msg }];
    // 第一句說出口的慶祝在送出當下就出現，不等 AI：那一刻是他自己做到的，跟回覆快慢無關。
    // 沒有假名（打中文、英文）不算，見 hasKana
    setBubbles(b => [...b, { id: myId, from: 'me', text: msg, first: userTurns === 0 && hasKana(msg) }]);
    setHistory(nextHistory);
    setInput(''); setHints([]); setFrame(null); setFrameOpen(false); setNudge(false); setBusy(true);
    // 上一句的第二段可能還沒回來：作廢它，不然它會在等回覆的時候把舊提示放回畫面
    turnSeq.current++; setCoaching(false);
    if (userTurns === 0) track('chat_first_send', { scenario: scenario.id, inbox: fromInbox, practice: !!practice, ...(via ? { via } : {}) });
    if (userTurns === 0 && hasKana(msg)) setCheer(n => n + 1);
    try {
      const t0 = Date.now();
      const r = await aiChatReply(scenario, level, nextHistory, learner, practiceId);
      trackWait(userTurns + 1, t0);
      d.setAiRemaining(r.remaining);
      const aiId = `ai-${Date.now()}`;
      const withReply: ChatMsg[] = [...nextHistory, { role: 'assistant', content: r.reply }];
      setHistory(withReply);
      setBubbles(b => [...b, { id: aiId, from: 'ai', ja: r.reply, reading: r.reading || undefined, zh: r.replyZh }]);
      play(aiId, r.reply);
      if (r.missionComplete && !missionDone) setMissionDone(true);
      coach(withReply, myId);
    } catch (e: any) {
      // 失敗時把這句退回輸入框
      setBubbles(b => b.filter(x => x.id !== myId));
      setHistory(history);
      setInput(msg);
      if (quotaUpsell(e, 'chat')) return;
      Alert.alert('沒有送出', e.message);
    } finally {
      setBusy(false);
    }
  }

  /** 這場已經算過完成了（額度不夠產分析的那條路），再按一次不能再拿一次 XP */
  const credited = useRef(false);

  async function finish() {
    if (reporting || userTurns === 0 || credited.current) return;
    if (userTurns >= 2) markPractice();
    setReporting(true);
    try {
      leaving.current = true;
      const report = await aiReport(scenario, level, history);
      d.setAiRemaining(report.remaining);
      d.recordChat();
      d.saveReport(scenario.id, report, route.params.lessonId);
      queueFollowUp(userTurns);
      track('chat_finish', { scenario: scenario.id, turns: userTurns, overall: report.overall, mission: report.missionComplete, practice: !!practice });
      d.addXp(CHAT_XP);
      if (route.params.lessonId) d.completeLesson(route.params.lessonId);
      navigation.replace('Report', { report, scenarioId: scenario.id, lessonId: route.params.lessonId });
    } catch (e: any) {
      /**
       * 額度不夠產分析，**不等於這場沒練**。
       *
       * 原本 XP 和完成紀錄全部排在分析成功之後，於是訪客（分析上限是 0）永遠完成不了
       * AI 會話這一堂；免費版把當天的次數聊完再按結束，整場也是白練。
       * 分析是加值，完成是他自己練出來的——照算，只說清楚這次沒有分析。
       */
      if (e?.quota) {
        credited.current = true;
        d.recordChat();
        d.addXp(CHAT_XP);
        if (route.params.lessonId) d.completeLesson(route.params.lessonId);
        // 沒有分析可以當記憶，至少留下「聊到哪」給下一場
        const tail = [...history].reverse().find(m => m.role === 'user')?.content ?? '';
        d.saveChatNote(scenario.id, userTurns, tail);
        queueFollowUp(userTurns);
        track('chat_finish', { scenario: scenario.id, turns: userTurns, report: false, practice: !!practice });
        stopSpeech();
        stopRef.current?.();
        if (quotaUpsell(e, 'report', () => navigation.goBack())) return;
        Alert.alert('這場會話已經記下來了', `XP 和完成紀錄照算，只是這次沒有分析。\n\n${e.message}`,
          [{ text: '好', onPress: () => navigation.goBack() }]);
        return;
      }
      leaving.current = false;
      Alert.alert('分析失敗', e.message);
    } finally {
      setReporting(false);
    }
  }

  async function toggleMic() {
    if (listening) { stopRef.current?.(); return; }
    if (busy) return;
    try {
      setInput('');
      setListening(true);
      stopRef.current = await startListening({
        onPartial: text => setInput(text),
        /**
         * 辨識完**只填進輸入框，不自動送出**。
         *
         * 原本說完就直接送，於是辨識聽錯一個字（日文的同音字特別常錯）、
         * 或是自己講到一半改口，都只能把錯的那句送給教練，再被糾正一次
         * 「你這句不自然」——錯的不是他的日文，是辨識結果。
         * 口說練習本來就會重講，所以收音結束後把游標留在輸入框，
         * 要改就改、要重錄就再按一次麥克風，確定了才按送出。
         */
        onFinal: text => setInput(text),
        onEnd: () => { setListening(false); stopRef.current = null; },
        onError: message => { setListening(false); Alert.alert('語音輸入', message); },
      });
    } catch (e: any) {
      setListening(false);
      Alert.alert('語音輸入', e?.message ?? '無法使用麥克風');
    }
  }

  /**
   * 檢舉一則 AI 回覆。
   *
   * 只寫得進去、誰都讀不回來（見 firestore.rules 的 contentReports）——
   * 檢舉內容裡有對話片段，開讀取權限等於把別人的會話攤開。
   * 送不出去也不要擋住使用者：他要的是「我說了」，不是一個錯誤對話框。
   */
  function reportMessage(text: string) {
    const send = (reason: string) => {
      addDoc(collection(db, 'contentReports'), {
        uid: auth.currentUser?.uid ?? '', scenario: scenario.id, reason, text: text.slice(0, 1000), createdAt: Date.now(),
      }).catch(() => {});
      track('content_report', { scenario: scenario.id, reason });
      Alert.alert('已送出', '謝謝你的回報，我們會檢查這段內容。你可以直接關掉這場會話重新開始。');
    };
    Alert.alert('檢舉這則回覆', '這則 AI 回覆有什麼問題？', [
      { text: '取消', style: 'cancel' },
      { text: '不當或冒犯', onPress: () => send('offensive') },
      { text: '日文有錯', onPress: () => send('incorrect') },
    ]);
  }

  const renderItem = ({ item }: { item: Bubble }) => {
    if (item.from === 'ai') {
      const open = showZh[item.id] ?? zhByDefault;
      return (
        <View style={{ alignSelf: 'flex-start', maxWidth: '86%', marginBottom: space.md }}>
          <View style={{ backgroundColor: t.surface, borderWidth: 1, borderColor: t.line, borderRadius: radius.lg, borderTopLeftRadius: 6, padding: space.md }}>
            {item.reading ? <T variant="caption" color={t.faint} style={{ marginBottom: 2 }}>{item.reading}</T> : null}
            <T style={{ fontSize: 17, lineHeight: 26 }}>{item.ja}</T>
            {open ? <T variant="small" color={t.sub} style={{ marginTop: 6 }}>{item.zh}</T> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: space.lg, marginTop: 6, paddingLeft: 4 }}>
            <Pressable tapId="播放回覆" accessibilityRole="button" accessibilityLabel="播放" onPress={() => play(item.id, item.ja)} hitSlop={8}
              style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
              {loadingVoice === item.id ? <ActivityIndicator size="small" color={t.sub} />
                : <Ionicons name="volume-high-outline" size={18} color={t.sub} />}
            </Pressable>
            <Pressable tapId={open ? '隱藏翻譯' : '看翻譯'} accessibilityRole="button" onPress={() => setShowZh(s => ({ ...s, [item.id]: !open }))} hitSlop={8}>
              <T variant="caption" color={t.sub}>{open ? '隱藏翻譯' : '看翻譯'}</T>
            </Pressable>
            <SaveButton ja={item.ja} zh={item.zh} source={`AI：${scenario.title}`} compact />
            {/* 檢舉。AI 的句子是即時生成的，不可能事前審完，
                審查要看的是「遇到不當內容時使用者有沒有辦法回報」。
                放在每一則 AI 回覆下面，而不是藏在設定裡——出事的當下才找得到的入口才有用。 */}
            <Pressable accessibilityRole="button" accessibilityLabel="檢舉這則回覆"
              onPress={() => reportMessage(item.ja)} hitSlop={8}>
              <T variant="caption" color={t.faint}>檢舉</T>
            </Pressable>
          </View>
        </View>
      );
    }
    const zh = !hasKana(item.text);
    const fixId = `${item.id}-fix`;
    return (
      <View style={{ alignSelf: 'flex-end', maxWidth: '86%', marginBottom: space.md }}>
        <View style={{ backgroundColor: t.primary, borderRadius: radius.lg, borderTopRightRadius: 6, padding: space.md }}>
          <T style={{ fontSize: 16, lineHeight: 24 }} color={t.onPrimary}>{item.text}</T>
        </View>
        {/* 稱讚排在糾正**上面**：先知道哪裡做對了，再看要改的那一處，被改的感覺會輕很多 */}
        {/* 沒有假名就不顯示稱讚：實測打英文時模型會去稱讚一句「他沒說過的日文」（它自己翻出來的那句），
            那是假的鼓勵。這種情況下面的「日文可以這樣說」就是給他的回應 */}
        {!zh && (item.praise || item.first) ? (
          // ゆい蓋的章：日本老師改作業會蓋「よくできました」的印，比「淺綠框＋獎盃圖示」更像這個 App 自己的東西。
          // 章壓在卡片左上角，卡片本身照設計規則白底、大圓角、靠陰影浮起來
          <View style={{ marginTop: space.md, marginLeft: space.lg }}>
            <View style={{ backgroundColor: t.surface, borderRadius: radius.lg, ...shadows.sm,
              paddingVertical: space.md, paddingRight: space.md, paddingLeft: 40 }}>
              <T color={t.ink} style={{ fontSize: 14, fontWeight: '800', letterSpacing: -0.3 }}>{item.first ? '第一句說出口了' : '這裡說得很好'}</T>
              {item.praise ? <T variant="small" color={t.sub} style={{ marginTop: 3, lineHeight: 19 }}>{item.praise}</T> : null}
            </View>
            <Hanko kanji={item.first ? '初' : '良'} />
          </View>
        ) : null}
        {item.correction ? (
          <View style={{ backgroundColor: t.surface, borderRadius: radius.lg, ...shadows.sm, padding: space.md, marginTop: space.sm, marginLeft: space.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              {/* 不寫「錯誤」「糾正」：初學者看到的是「也可以這樣說」，不是被扣分 */}
              <T variant="caption" color={t.sub} style={{ fontWeight: '700' }}>{zh ? '日文可以這樣說' : '也可以這樣說'}</T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                {/* 讓他聽一次再跟著念：用中文回答的人最需要的就是「這句日文聽起來怎樣」 */}
                <Pressable tapId="聽更自然的說法" accessibilityRole="button" accessibilityLabel="播放這句"
                  onPress={() => play(fixId, item.correction!.corrected)} hitSlop={8}
                  style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
                  {loadingVoice === fixId ? <ActivityIndicator size="small" color={t.primary} />
                    : <Ionicons name="volume-high-outline" size={18} color={t.primary} />}
                </Pressable>
                <SaveButton ja={item.correction.corrected} zh={item.correction.explanation} source={`AI 糾正：${scenario.title}`} compact />
              </View>
            </View>
            <T color={t.ink} style={{ fontFamily: fonts.serifMedium, fontSize: 17, lineHeight: 26, marginTop: 4 }}>{item.correction.corrected}</T>
            <T variant="small" color={t.sub} style={{ marginTop: 4, lineHeight: 19 }}>{item.correction.explanation}</T>
          </View>
        ) : null}
      </View>
    );
  };

  /**
   * 「教練記得你」那幾行。
   *
   * 記憶做在 prompt 裡是看不見的：AI 接得上一次的話題時，使用者只會覺得
   * 「這次運氣好」，接不上就是「它又忘了」。把實際送出去的那幾項寫在任務卡上，
   * 記憶才變成一個講得出來的功能，而不是碰運氣。
   * 用實際組出來的 memory，不要另外算一份——顯示的和送出去的必須是同一件事。
   */
  const memoryLines = useMemo(() => {
    const lines: string[] = [];
    if (practice) lines.push(`會找機會讓你用上剛學的「${practice.title}」`);
    if (memory.times && !practice) lines.push(`這個情境練過 ${memory.times} 次，開場會接上次聊的`);
    if (memory.weak?.length) lines.push(`會特別盯你常錯的：${memory.weak.slice(0, 2).join('、')}`);
    if (memory.words?.length) lines.push(`會用上你單字本裡的：${memory.words.map(w => w.ja).join('、')}`);
    return lines;
  }, [memory]);

  /**
   * 頭像現在在做什麼。說話優先：回覆一出來就開始唸，那時 busy 已經結束了；
   * 但重聽舊的那句時她也在說話，所以不看 busy 看 speaking
   */
  const mood: AvatarMood = speaking ? 'talking' : busy ? 'thinking' : listening ? 'listening' : 'idle';
  const status = mood === 'talking' ? '正在說話…'
    : mood === 'thinking' ? '正在想怎麼回你…'
    : mood === 'listening' ? '在聽你說'
    : history.length && history[history.length - 1].role === 'assistant' ? '換你說了' : '';

  // 任務卡放在對話列表最上方，跟著捲動，不會蓋住訊息
  const missionCard = (
    <View style={{ padding: space.md, borderRadius: radius.md, marginBottom: space.lg, borderWidth: 1,
      borderColor: missionDone ? t.success : t.line, backgroundColor: missionDone ? t.successSoft : t.primarySoft }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name={missionDone ? 'checkmark-circle' : 'flag'} size={16} color={missionDone ? t.success : t.primary} />
        <T variant="caption" color={missionDone ? t.success : t.primary}>{missionDone ? '任務完成！可以結束並看分析' : '你的任務'}</T>
      </View>
      <T variant="small" style={{ marginTop: 4, fontWeight: '600', lineHeight: 20 }}>{scenario.goal}</T>
      <T variant="caption" color={t.sub} style={{ marginTop: 2, lineHeight: 18 }}>{scenario.setting}</T>
      {memoryLines.length ? (
        <View style={{ marginTop: space.md, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: t.line }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="sparkles" size={13} color={t.sub} />
            <T variant="caption" color={t.sub} style={{ fontWeight: '700' }}>教練記得你</T>
          </View>
          {memoryLines.map(line => (
            <T key={line} variant="caption" color={t.sub} style={{ marginTop: 2, lineHeight: 18 }}>{`・${line}`}</T>
          ))}
        </View>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 96 : 0}>
        <ChatStage who={practice ? 'yui' : avatarFor(scenario.role, scenario.voice)}
          role={practice && !scenario.role.includes('ゆい') ? `ゆい（演${scenario.role}）` : scenario.role} mood={mood} cheer={cheer}
          compact={keyboard} status={status} />
        <FlatList ref={list} data={bubbles} keyExtractor={b => b.id} renderItem={renderItem}
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: space.lg }}
          ListHeaderComponent={missionCard}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          // 提示列晚一步才出現、把清單往上壓：內容沒變所以上面那行不會觸發，收尾卡會被擋在提示列後面
          onLayout={() => list.current?.scrollToEnd({ animated: true })}
          // 「對方正在回覆」改由上方的頭像歪頭＋「…」講，這裡不再放一份
          ListFooterComponent={practiceDone && !busy ? (
            <View style={{ backgroundColor: t.surface, borderWidth: 1, borderColor: t.line, borderRadius: radius.xl, padding: space.lg, gap: space.sm, alignItems: 'center' }}>
              <T style={{ fontSize: 18, fontWeight: '800', letterSpacing: -0.3 }}>{'演完了！你把剛學的說出口了'}</T>
              <T variant="small" color={t.sub} style={{ textAlign: 'center', lineHeight: 20 }}>{'看看ゆい怎麼說：哪裡很自然、哪裡可以更好'}</T>
              <Pressable tapId="練習・看分析" accessibilityRole="button" onPress={finish} disabled={reporting}
                style={({ pressed }) => ({ marginTop: space.xs, backgroundColor: t.shell, borderRadius: radius.pill, paddingHorizontal: space.xl, paddingVertical: 12, opacity: pressed || reporting ? 0.7 : 1 })}>
                {reporting ? <ActivityIndicator color="#FFFFFF" /> : <T style={{ fontWeight: '800' }} color="#FFFFFF">{'看ゆい的分析'}</T>}
              </Pressable>
              <AiCost center />
            </View>
          ) : wrapOffer && !busy ? (
            <View style={{ backgroundColor: t.surface, borderWidth: 1, borderColor: t.line, borderRadius: radius.xl, padding: space.lg, gap: space.sm, alignItems: 'center' }}>
              <T style={{ fontSize: 18, fontWeight: '800', letterSpacing: -0.3 }}>{`聊了 ${userTurns} 句，很棒！`}</T>
              <T variant="small" color={t.sub} style={{ textAlign: 'center', lineHeight: 20 }}>{'看看這場哪裡很自然、哪裡可以更好，還會記下你常卡的地方，下次的對話會用上'}</T>
              <Pressable tapId="會話・看分析" accessibilityRole="button" onPress={finish} disabled={reporting}
                style={({ pressed }) => ({ marginTop: space.xs, backgroundColor: t.shell, borderRadius: radius.pill, paddingHorizontal: space.xl, paddingVertical: 12, opacity: pressed || reporting ? 0.7 : 1 })}>
                {reporting ? <ActivityIndicator color="#FFFFFF" /> : <T style={{ fontWeight: '800' }} color="#FFFFFF">{'看這場的分析'}</T>}
              </Pressable>
              <AiCost center />
              <Pressable tapId="會話・繼續聊" accessibilityRole="button" onPress={() => setWrapDismissed(true)} hitSlop={8}>
                <T variant="small" color={t.sub} style={{ fontWeight: '700' }}>{'再聊一下'}</T>
              </Pressable>
            </View>
          ) : nudge && !busy ? (
            // 不包框、不掛圖示：一句輕聲的話，置中放在對話裡，像對方在旁邊小聲說
            <View style={{ alignSelf: 'center', maxWidth: '86%', paddingVertical: space.sm, alignItems: 'center' }}>
              <View>
                <T variant="small" color={t.ink} style={{ fontWeight: '700', textAlign: 'center' }}>{'慢慢來，說錯也沒關係'}</T>
                <T variant="caption" color={t.sub} style={{ marginTop: 2, lineHeight: 18, textAlign: 'center' }}>
                  {/* 只在下面真的有東西時才叫他點：沒提示還說「點下面的句子」，他會以為畫面壞了 */}
                  {frame ? '試試下面的填空句，只要選一個詞就好。打中文也可以喔'
                    : hints.length ? '點下面的句子就能直接用。不會的話打中文也可以喔'
                    : '想到什麼就打什麼，不會的話打中文也可以喔'}
                </T>
              </View>
            </View>
          ) : undefined} />

        {coaching && !hints.length && !frame ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: space.lg, marginBottom: space.sm }}>
            <ActivityIndicator size="small" color={t.faint} />
            <T variant="caption" color={t.faint}>正在幫你想下一句可以怎麼說…</T>
          </View>
        ) : null}

        {/* 填空句型：照念整句（下面那排）和自己造句之間的那一階。
            選一個詞就送得出一句「有自己資訊」的日文，是從照念跨到自己說的最小一步 */}
        {frame && !busy && !practiceDone ? (
          <View style={{ marginHorizontal: space.lg, marginBottom: space.sm }}>
            <Pressable tapId="填空句型" accessibilityRole="button" accessibilityLabel="填空句型"
              onPress={() => { setFrameOpen(o => !o); if (!frameOpen) track('chat_frame_open', { scenario: scenario.id }); }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: t.surface,
                borderRadius: radius.lg, ...shadows.sm, paddingHorizontal: space.md, paddingVertical: space.sm + 2, opacity: pressed ? 0.85 : 1 })}>
              <View style={{ flex: 1 }}>
                {/* 空格畫成一個虛線框：一看就知道「這裡放一個詞」，不用另外掛「填空」的標籤 */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
                  {frame.ja.split('＿＿').map((part, i, arr) => (
                    <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
                      {part ? <T color={t.ink} style={{ fontFamily: fonts.serifMedium, fontSize: 16, lineHeight: 24 }}>{part}</T> : null}
                      {i < arr.length - 1 ? (
                        <View style={{ width: 52, height: 24, marginHorizontal: 4, borderRadius: radius.pill,
                          borderWidth: 1.5, borderStyle: 'dashed', borderColor: t.primary, backgroundColor: t.primarySoft }} />
                      ) : null}
                    </View>
                  ))}
                </View>
                <T variant="caption" color={t.faint} style={{ marginTop: 2, lineHeight: 17 }} numberOfLines={1}>{frame.zh}</T>
              </View>
              <View style={{ backgroundColor: frameOpen ? t.surface2 : t.primary, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6 }}>
                <T variant="caption" color={frameOpen ? t.sub : t.onPrimary} style={{ fontWeight: '800' }}>{frameOpen ? '收起' : '選詞'}</T>
              </View>
            </Pressable>
            {frameOpen ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm }}>
                {frame.options.map(o => (
                  <Pressable tapId="填空選項" key={o} accessibilityRole="button"
                    onPress={() => { setInput(frame.ja.replace('＿＿', o)); setFrameOpen(false); track('chat_frame_use', { scenario: scenario.id }); }}
                    style={{ backgroundColor: t.surface, ...shadows.sm, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 7 }}>
                    <T color={t.ink} style={{ fontFamily: fonts.serifMedium, fontSize: 15 }}>{o}</T>
                  </Pressable>
                ))}
                {/* 選項裡沒有他要的：把句型放進輸入框讓他自己改那一格 */}
                <Pressable tapId="填空自己填" accessibilityRole="button"
                  onPress={() => { setInput(frame.ja.replace('＿＿', '')); setFrameOpen(false); }}
                  style={{ backgroundColor: t.surface2, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 7 }}>
                  <T variant="small" color={t.primary} style={{ fontWeight: '700' }}>自己填</T>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* 剛學的句子條：AI 的提示是對著「這一句」產的，不一定用得上課裡的說法；
            這條一直留著，他想用剛學的那句時不必回頭翻課。鍵盤打開時收起來，畫面不夠高 */}
        {practice && !keyboard && !practiceDone ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
            style={{ flexGrow: 0, flexShrink: 0 }}
            contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.sm, paddingBottom: space.sm, alignItems: 'center' }}>
            {/* 演到第幾句：知道只剩兩句，比不知道還要多久更撐得下去 */}
            <Pill icon="flag-outline" label={`${userTurns}/${PRACTICE_TURNS} 句`} color={t.sub} bg={t.surface2} />
            <Pill icon="school-outline" label="剛學的" color={t.primary} bg={t.primarySoft} />
            {practice.phrases.map(p => (
              <Pressable tapId="剛學的句子" key={p.ja} accessibilityRole="button"
                onPress={() => { setInput(p.ja); track('practice_phrase_use', { scenario: scenario.id }); }}
                style={{ backgroundColor: t.surface, borderWidth: 1, borderColor: t.primary, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 8, maxWidth: 260 }}>
                <T variant="small" style={{ fontWeight: '600', lineHeight: 20 }} numberOfLines={1}>{p.ja}</T>
                <T variant="caption" color={t.faint} style={{ lineHeight: 17, marginTop: 2 }} numberOfLines={1}>{p.zh}</T>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {hints.length && !practiceDone ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
            // 橫向 ScrollView 預設會被壓縮，固定不縮放才不會把兩行字擠在一起
            style={{ flexGrow: 0, flexShrink: 0 }}
            contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.sm, paddingBottom: space.sm, alignItems: 'center' }}>
            {missionDone ? <Pill icon="checkmark-circle" label="任務完成" color={t.success} bg={t.successSoft} /> : null}
            {!practice && userTurns > 0 && userTurns < SOFT_TURNS
              ? <Pill icon="flag-outline" label={`再 ${SOFT_TURNS - userTurns} 句看分析`} color={t.sub} bg={t.surface2} /> : null}
            {/* 每送一句就用 1 次：剩幾次放在送出前看得到的地方，不要等撞到上限才知道。課後練習整場只算 1 次，講那個 */}
            {practice ? <Pill icon="sparkles-outline" label="這場只算 1 次" color={t.sub} bg={t.surface2} />
              : d.progress.aiRemaining !== null ? <Pill icon="sparkles-outline" label={`今天剩 ${d.progress.aiRemaining} 次`} color={t.sub} bg={t.surface2} /> : null}
            <Pill icon="bulb-outline" label="照著說" color={t.sub} bg={t.surface2} />
            {hints.map(h => (
              <Pressable tapId="提示句" key={h.ja} accessibilityRole="button" onPress={() => setInput(h.ja)}
                style={{ backgroundColor: t.surface, borderWidth: 1, borderColor: t.line, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 8, maxWidth: 260 }}>
                <T variant="small" style={{ fontWeight: '600', lineHeight: 20 }} numberOfLines={1}>{h.ja}</T>
                <T variant="caption" color={t.faint} style={{ lineHeight: 17, marginTop: 2 }} numberOfLines={1}>{h.zh}</T>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {listening ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginHorizontal: space.lg, marginBottom: space.sm,
            backgroundColor: t.primarySoft, borderRadius: radius.md, padding: space.md }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.primary }} />
            <T variant="small" color={t.primary} style={{ flex: 1, fontWeight: '700' }}>正在聽…用日文說說看，說完可以先改再送出</T>
          </View>
        ) : null}

        {practiceDone ? null : <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, padding: space.md, borderTopWidth: 1, borderTopColor: t.line, backgroundColor: t.surface }}>
          <Pressable tapId="麥克風" accessibilityRole="button" accessibilityLabel={listening ? '停止收音' : '用說的'} onPress={toggleMic} disabled={busy}
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
              backgroundColor: listening ? t.primary : t.primarySoft, opacity: busy ? 0.4 : 1 }}>
            <Ionicons name={listening ? 'stop' : 'mic'} size={22} color={listening ? t.onPrimary : t.primary} />
          </Pressable>
          <TextInput value={input} onChangeText={setInput} editable={!listening}
            placeholder={speechInputAvailable ? '按麥克風用說的，或輸入日文' : '輸入日文，不會的話用中文也可以'} placeholderTextColor={t.faint}
            multiline maxLength={200} accessibilityLabel="輸入回覆"
            style={{ flex: 1, minHeight: 44, maxHeight: 110, backgroundColor: t.surface2, borderRadius: radius.md, paddingHorizontal: space.md, paddingTop: 12, paddingBottom: 12, fontSize: 16, color: t.ink }} />
          <Pressable tapId="送出訊息" accessibilityRole="button" accessibilityLabel="送出" onPress={() => send(input)} disabled={busy || listening || !input.trim()}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: input.trim() && !busy && !listening ? t.primary : t.surface2, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="arrow-up" size={22} color={input.trim() && !busy && !listening ? t.onPrimary : t.faint} />
          </Pressable>
        </View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/**
 * ゆい蓋的章（稱讚卡左上角）。朱紅圓框、明體一個字、微微歪一點：
 * 蓋得太正看起來像圖示，歪一點才像手蓋上去的。
 */
function Hanko({ kanji }: { kanji: string }) {
  const t = useTheme();
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -12, top: -12, width: 44, height: 44, borderRadius: 22,
      borderWidth: 2.5, borderColor: t.primary, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center',
      transform: [{ rotate: '-12deg' }] }}>
      <View style={{ position: 'absolute', top: 3, left: 3, right: 3, bottom: 3, borderRadius: 19, borderWidth: 1, borderColor: t.primary, opacity: 0.5 }} />
      <T style={{ fontFamily: fonts.serif, fontSize: 21, lineHeight: 26 }} color={t.primary}>{kanji}</T>
    </View>
  );
}
