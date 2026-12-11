import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { Pressable } from '../ui/Tap';
import { Ionicons } from '@expo/vector-icons';
import { Screen, T, Card, Button, Pill, ProgressBar } from '../ui';
import { useTheme, space, radius, fonts } from '../theme';
import { useData, goalLabel } from '../state/data';
import { track } from '../lib/analytics';
import { StackProps } from '../navigation';
import { aiQuiz, QuizQuestion } from '../lib/ai';
import { quotaUpsell } from '../lib/upsell';
import { waitQuizPrefetch } from '../lib/quizPrefetch';
import { quizMaterial, toServerKind, QuizItem, QUIZ_MIN } from '../lib/learner';
import { QUIZ_XP } from '../lib/rank';
import AiCost from '../ui/AiCost';
import { AskYuiChoice } from '../ui/AskYui';

function shuffle<X>(xs: X[]): X[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const KIND_ZH: Record<QuizItem['kind'], string> = { word: '單字本', miss: '答錯的題', jlpt: '日檢錯題', weak: '會話分析', map: '單字圖鑑' };

/** 「單字本 3・答錯的題 1」：開頭就講清楚這份題目是從哪些紀錄來的 */
function sourceSummary(items: QuizItem[]): string {
  const n: Partial<Record<QuizItem['kind'], number>> = {};
  for (const it of items) n[it.kind] = (n[it.kind] ?? 0) + 1;
  return (Object.keys(n) as QuizItem['kind'][]).map(k => `${KIND_ZH[k]} ${n[k]}`).join('・');
}

type Q = QuizQuestion & { item: QuizItem; shown: string[] };
/** 寫回單字本的那幾個字：結算頁要講「做這 30 秒，紀錄真的變了」 */
type Touched = { ja: string; before: number; ok: boolean };

/**
 * ゆい的小考：用他自己的紀錄出的 5 題點選題（素材見 lib/learner.ts，出題見 functions 的 aiQuiz）。
 *
 * 不用開口、30 秒做完，是 AI 會話之外門檻最低的那個 AI 功能。
 * 它跟一般的測驗不一樣的地方要**畫在畫面上**，不寫成說明文字：
 * 開頭講題目從哪些紀錄來、每題標出處、結算頁列出寫回了什麼。
 * 「她記得你存過かため」比任何一句「AI 個人化學習」都有說服力。
 */
export default function YuiQuizScreen({ route, navigation }: StackProps<'YuiQuiz'>) {
  const t = useTheme();
  const d = useData();
  const via = route.params?.via ?? 'direct';

  // 素材進來時決定一次：做題途中寫回熟練度，重算的話題目和出處會對不上
  const material = useMemo(() => quizMaterial({
    words: d.words, misses: d.progress.misses, jlpt: d.progress.jlpt, reports: d.reports, mapQuiz: d.progress.mapQuiz,
  }), []);

  const [qs, setQs] = useState<Q[] | null>(null);
  /** 按了「開始」才出題（扣次數）。打開就扣的話，從浮標點進來的人不知道已經用掉一次 */
  const [started, setStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [xp, setXp] = useState(0);
  const [done, setDone] = useState(false);
  const touched = useRef<Touched[]>([]);
  const resolved = useRef<string[]>([]);
  const wroteBack = useRef(new Set<number>());

  async function load() {
    setStarted(true);
    setError(null);
    setQs(null);
    try {
      // 邀請出現時已經在背景出題（lib/quizPrefetch.ts），還沒跑完就等它，後端才拿得到存好的那份
      await waitQuizPrefetch();
      const r = await aiQuiz(d.profile.startLevel, goalLabel[d.profile.goal], material.map(m => ({ kind: toServerKind(m.kind), text: m.text })));
      d.setAiRemaining(r.remaining);
      setQs(r.questions.map(q => ({ ...q, item: material[q.src], shown: shuffle(q.choices) })));
    } catch (e: any) {
      // 面板關掉後畫面上仍留著原因（YuiSays），不是一片空白
      quotaUpsell(e, 'quiz');
      setError(e?.message ?? '出題失敗，請再試一次');
    }
  }

  useEffect(() => {
    // 從她的訊息點進來的，訊息就算讀了（跟點進對話一樣）
    if (route.params?.fromInbox) d.clearInbox();
    track('quiz_open', { via, n: material.length });
  }, []);

  if (material.length < QUIZ_MIN) {
    return (
      <Screen edges={['bottom']}>
        <YuiSays text={'我還不夠認識你，出不了題目。\n收藏幾個單字、或上一兩堂課，我就能用你的紀錄出題了！'} />
        <Button tapId="小考・去上課" label="去上一堂課" style={{ marginTop: space.xl }} onPress={() => navigation.navigate('Tabs', { screen: 'Course' } as any)} />
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen edges={['bottom']}>
        <YuiSays text={error} />
        <Button tapId="小考・重試" label="再試一次" style={{ marginTop: space.xl }} onPress={load} />
        <Button tapId="小考・返回" label="返回" variant="ghost" style={{ marginTop: space.sm }} onPress={() => navigation.goBack()} />
      </Screen>
    );
  }

  // 開始前先講清楚：用他的紀錄出 5 題、要用 1 次 AI。預先出好的那份（lib/quizPrefetch）不受影響，按下去照樣秒開
  if (!started) {
    return (
      <Screen edges={['bottom']}>
        <YuiSays text={`我用你的紀錄出了 5 題，要來試試嗎？\n${sourceSummary(material)}`} />
        <Button tapId="小考・開始" label="開始小考" icon="play" style={{ marginTop: space.xl }} onPress={load} />
        <View style={{ marginTop: space.xs }}><AiCost center /></View>
        <Button tapId="小考・先不要" label="先不要" variant="ghost" style={{ marginTop: space.sm }} onPress={() => navigation.goBack()} />
      </Screen>
    );
  }

  if (!qs) {
    return (
      <Screen edges={['bottom']}>
        <YuiSays text={`我用你的紀錄出題中…\n${sourceSummary(material)}`} />
        <ActivityIndicator color={t.primary} style={{ marginTop: space.xl }} />
      </Screen>
    );
  }

  if (done) {
    const words = touched.current;
    return (
      <Screen edges={['bottom']}>
        <T variant="caption" color={t.faint}>けっか</T>
        <T variant="display" style={{ marginTop: 2 }}>{score} / {qs.length}</T>
        <T variant="heading" color={t.sub} style={{ marginTop: space.sm }}>
          {score === qs.length ? '全對！這些都記住了' : score >= qs.length / 2 ? '不錯，錯的那幾個我會再考你' : '沒關係，錯的我都記下來了'}
        </T>
        {xp ? <View style={{ flexDirection: 'row', marginTop: space.lg }}>
          <Pill icon="flash" label={`+${xp} XP`} color="#231A08" bg={t.gold} />
        </View> : null}

        {/* 寫回了什麼。這一段是整個小考的重點：做完紀錄真的變了，不是做完就算了 */}
        {words.length || resolved.current.length ? (
          <Card tone="soft" style={{ marginTop: space.xl }}>
            <T variant="heading">已經寫回你的紀錄</T>
            {words.map(w => {
              const now = d.words.find(x => x.ja === w.ja);
              return (
                <View key={w.ja} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.md }}>
                  <Ionicons name={w.ok ? 'arrow-up-circle' : 'refresh-circle'} size={20} color={w.ok ? t.success : t.primary} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ fontFamily: fonts.serifMedium, fontSize: 16, color: t.ink }}>{w.ja}</Text>
                    <T variant="caption" color={t.sub}>
                      {`熟練度 ${w.before} → ${now?.box ?? w.before}${now ? `・下次 ${now.due.slice(5).replace('-', '/')} 複習` : ''}`}
                    </T>
                  </View>
                </View>
              );
            })}
            {resolved.current.length ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.md }}>
                <Ionicons name="checkmark-circle" size={20} color={t.success} />
                <T variant="small" color={t.ink} style={{ flex: 1 }}>{`${resolved.current.length} 題以前答錯的，這次答對了，從錯題裡移掉`}</T>
              </View>
            ) : null}
          </Card>
        ) : null}

        <Button tapId="小考・完成" label="完成" style={{ marginTop: space.xl }} onPress={() => navigation.goBack()} />
      </Screen>
    );
  }

  const q = qs[i];
  const answer = q.choices[0];
  const answeredNow = picked !== null;
  const long = q.shown.some(c => c.length > 12);

  function pick(c: string) {
    if (answeredNow) return;
    const ok = c === answer;
    setPicked(c);
    if (ok) setScore(s => s + 1);
    const gain = ok ? QUIZ_XP.right : QUIZ_XP.wrong;
    setXp(x => x + gain);
    d.addXp(gain);
    // 同一筆素材出了兩題時只寫回第一題：一次小考把同一個字的熟練度連升兩級，間隔複習就失準了
    if (wroteBack.current.has(q.src)) return;
    wroteBack.current.add(q.src);
    if (q.item.kind === 'word') {
      const w = d.words.find(x => x.ja === q.item.ref);
      if (w) { touched.current.push({ ja: w.ja, before: w.box, ok }); d.reviewWord(w.ja, ok); }
    } else if ((q.item.kind === 'miss' || q.item.kind === 'map') && ok) {
      resolved.current.push(q.item.ref);
    }
  }

  function next() {
    if (i + 1 >= qs!.length) {
      d.finishQuiz(resolved.current);
      track('quiz_done', { via, total: qs!.length, score });
      setDone(true);
      return;
    }
    setI(i + 1);
    setPicked(null);
  }

  return (
    <Screen edges={['bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1 }}><ProgressBar value={(i + (answeredNow ? 1 : 0)) / qs.length} /></View>
        <T variant="caption" color={t.faint}>{i + 1} / {qs.length}</T>
      </View>

      {/* 出處：這題是從他哪一筆紀錄來的。整個功能的賣點，所以每一題都標 */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.xl }}>
        <Ionicons name="bookmark" size={13} color={t.primary} />
        <T variant="caption" color={t.primary} style={{ fontWeight: '700' }}>{q.item.from}</T>
      </View>
      <T variant="heading" style={{ marginTop: space.sm }}>{q.q}</T>
      {q.line ? (
        <Text style={{ fontFamily: fonts.serifMedium, fontSize: 21, lineHeight: 33, color: t.ink, marginTop: space.md }}>{q.line}</Text>
      ) : null}
      {/* 填空題的翻譯作答前就給：只看日文的話常常好幾個選項都填得進去（「駅で（　）を買いました」填「財布」也通），
          有了「在車站買了車票」才只剩一個答案。選擇題的翻譯答完才給，因為「意思」題的翻譯就是答案 */}
      {q.lineZh && (answeredNow || /[（(][\s　]*[）)]/.test(q.line))
        ? <T variant="small" color={t.sub} style={{ marginTop: 2 }}>{q.lineZh}</T> : null}

      <View style={{ gap: space.sm, marginTop: space.xl }}>
        {q.shown.map(c => {
          const isAns = c === answer;
          const isPicked = c === picked;
          const bg = !answeredNow ? t.surface2 : isAns ? t.successSoft : isPicked ? t.dangerSoft : t.surface2;
          const fg = !answeredNow ? t.ink : isAns ? t.success : isPicked ? t.danger : t.faint;
          return (
            <Pressable key={c} tapId="小考選項" accessibilityRole="button" accessibilityLabel={c}
              onPress={() => pick(c)} disabled={answeredNow}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm,
                backgroundColor: bg, borderRadius: radius.lg, paddingVertical: long ? space.md : space.lg, paddingHorizontal: space.xl,
                opacity: pressed ? 0.75 : 1 })}>
              <T style={{ flex: 1, fontSize: long ? 15 : 18, lineHeight: long ? 23 : 26, fontFamily: fonts.serifRegular }} color={fg}>{c}</T>
              {answeredNow && isAns ? <Ionicons name="checkmark-circle" size={22} color={t.success} /> : null}
              {answeredNow && isPicked && !isAns ? <Ionicons name="close-circle" size={22} color={t.danger} /> : null}
            </Pressable>
          );
        })}
      </View>

      {answeredNow ? <>
        <Card tone="soft" style={{ marginTop: space.lg }}>
          <T variant="heading" color={picked === answer ? t.success : t.danger}>{picked === answer ? '答對了' : `正解：${answer}`}</T>
          {q.explain ? <T variant="small" color={t.ink} style={{ marginTop: space.sm, lineHeight: 21 }}>{q.explain}</T> : null}
        </Card>
        {picked !== answer && picked ? (
          <AskYuiChoice key={i} level={d.profile.startLevel} source="ゆい的小考" solved={false}
            input={{ kind: 'choice', line: q.line, lineZh: q.lineZh, question: q.q, answer, pick: picked, explain: q.explain }} />
        ) : null}
        <Button tapId={i + 1 >= qs.length ? '小考・看結果' : '小考・下一題'} label={i + 1 >= qs.length ? '看結果' : '下一題'}
          style={{ marginTop: space.lg }} onPress={next} />
      </> : null}
    </Screen>
  );
}

/** ゆい說一句話：和首頁訊息卡同一個「ゆ」頭像，讓人知道這份題目是她出的 */
function YuiSays({ text }: { text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
      <View style={{ width: 40, height: 40, borderRadius: radius.pill, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: fonts.serifMedium, fontSize: 18, color: t.primary }}>ゆ</Text>
      </View>
      <View style={{ flex: 1, backgroundColor: t.surface2, borderRadius: radius.lg, borderTopLeftRadius: 6, padding: space.md }}>
        <T variant="body" color={t.ink} style={{ lineHeight: 23 }}>{text}</T>
      </View>
    </View>
  );
}
