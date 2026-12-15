import { useEffect, useRef, useState } from 'react';
import { View, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../ui/Tap';
import { T, Button, ProgressBar, Card, Pill } from '../ui';
import SaveButton from '../ui/SaveButton';
import { AskYuiChoice } from '../ui/AskYui';
import { useTheme, space, radius, fonts } from '../theme';
import { useData } from '../state/data';
import { StackProps } from '../navigation';
import { routeProgress } from '../content/curriculum';
import { topics } from '../content/topics';
import { buildChapterReview, reviewKey, ReviewItem } from '../lib/chapterReview';
import { CHAPTER_REVIEW_XP } from '../lib/rank';
import { speakJa, stopSpeech } from '../lib/speech';
import { speakableJa } from '../lib/speakable';
import { track } from '../lib/analytics';

/**
 * 章末總複習（出題規則與理由見 lib/chapterReview.ts）。
 *
 * 不沿用 LessonScreen：那一頁綁著「一堂課」的一切（完成紀錄、續上、單元進度、明天的課、跟ゆい演一次），
 * 總複習一樣都不需要，而且**不能**進 completed、不能送 lesson_step（後台漏斗是用「第幾步／總步數」算課的）。
 * 題目卡的長相照抄課程頁，做過的人不用重新學怎麼答。
 */
export default function ChapterReviewScreen({ route, navigation }: StackProps<'ChapterReview'>) {
  const t = useTheme();
  const d = useData();
  const n = route.params.chapter;
  const level = d.profile.startLevel;
  const ch = routeProgress(d.profile.goal, d.progress.completed)?.[n - 1];
  const [items, setItems] = useState<ReviewItem[]>(() => buildChapterReview(d.profile.goal, n, level, d.progress.misses));
  const [step, setStep] = useState(0);
  const [wrong, setWrong] = useState<number[]>([]);
  const [solved, setSolved] = useState(false);
  const [finished, setFinished] = useState(false);
  const [finishXp, setFinishXp] = useState(0);
  /** 每題第一次作答對不對。成績、XP、錯題寫回都只看第一次——可以一直按到對 */
  const firstTry = useRef<Map<number, boolean>>(new Map());
  const earned = useRef(0);

  const it = items[step];
  const s = it?.step;

  useEffect(() => {
    track('chapter_review_open', { chapter: n, goal: d.profile.goal, from: route.params.from ?? '', misses: items.filter(x => x.miss).length });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  useEffect(() => {
    if (finished || !s?.speak) return;
    speakJa(s.speak);
    return () => stopSpeech();
  }, [step, finished, items]);

  if (!ch || items.length === 0) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bg, padding: space.xl }}>
        <Pressable accessibilityRole="button" accessibilityLabel="離開" onPress={() => navigation.goBack()} hitSlop={12}>
          <Ionicons name="close" size={26} color={t.sub} />
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <T color={t.sub} style={{ textAlign: 'center' }}>這一章還沒有可以複習的題目</T>
        </View>
      </SafeAreaView>
    );
  }

  function choose(i: number) {
    if (solved) return;
    if (!firstTry.current.has(step)) {
      const ok = i === s.answer;
      firstTry.current.set(step, ok);
      if (ok) { earned.current += CHAPTER_REVIEW_XP.right; d.addXp(CHAPTER_REVIEW_XP.right); }
      // 答錯照樣記進錯題（記在原本那堂課底下）：下一份總複習和ゆい小考會再拿出來
      else d.recordMiss({ lessonId: it.lessonId, line: s.line, lineZh: s.lineZh, question: s.question, answer: s.options[s.answer]?.text ?? '' });
    }
    if (i === s.answer) setSolved(true);
    else setWrong(w => [...w, i]);
  }

  function next() {
    if (step + 1 < items.length) {
      setStep(step + 1); setWrong([]); setSolved(false);
      return;
    }
    const q = items.length;
    const ok = [...firstTry.current.values()].filter(Boolean).length;
    // 錯題只在這次第一次就答對時才算補回來：按錯兩次才對的，還不算會
    const resolved = items.filter((x, i) => x.miss && firstTry.current.get(i)).map(x => x.miss!.key);
    const gain = d.finishChapterReview(reviewKey(d.profile.goal, ch!), { ok, q }, resolved);
    earned.current += gain;
    setFinishXp(gain);
    track('chapter_review_done', { chapter: n, goal: d.profile.goal, q, ok, misses: items.filter(x => x.miss).length, resolved: resolved.length });
    setFinished(true);
  }

  function again() {
    firstTry.current = new Map(); earned.current = 0;
    setItems(buildChapterReview(d.profile.goal, n, level, d.progress.misses));
    setStep(0); setWrong([]); setSolved(false); setFinished(false); setFinishXp(0);
  }

  if (finished) {
    const q = items.length;
    const ok = [...firstTry.current.values()].filter(Boolean).length;
    const fixed = items.filter((x, i) => x.miss && firstTry.current.get(i));
    const missed = items.filter((_, i) => !firstTry.current.get(i));
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.md }}>
          <View style={{ alignItems: 'center', marginBottom: space.sm }}>
            <T variant="caption" color={t.primary} style={{ fontWeight: '800' }}>{`第 ${n} 章・${ch.title}`}</T>
            <T style={{ fontSize: 56, lineHeight: 68, fontFamily: fonts.serifMedium, marginTop: space.sm }} color={t.ink}>{`${ok}／${q}`}</T>
            <T color={t.sub}>{ok === q ? '全部一次答對，這章是你的了' : ok >= q * 0.7 ? '大部分都記得，剩下的再看一眼' : '隔了幾天果然忘了一些，這正是複習的意義'}</T>
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg, flexWrap: 'wrap', justifyContent: 'center' }}>
              <Pill square icon="star" label={`+${earned.current} XP`} color={t.onPrimary} bg={t.primary} />
              {fixed.length ? <Pill square icon="checkmark-done" label={`補回 ${fixed.length} 題錯題`} color={t.onPrimary} bg={t.primary} /> : null}
            </View>
            {/* 重做時沒有完成分，講清楚：不然第二次少了 30 分看起來像算錯 */}
            {!finishXp ? <T variant="caption" color={t.faint} style={{ marginTop: space.sm }}>重做只算每題的分，完成獎勵第一次才給</T> : null}
          </View>

          {missed.length ? (
            <Card>
              <T style={{ fontSize: 16, fontWeight: '800' }} color={t.ink}>{`還要再看一眼（${missed.length}）`}</T>
              <T variant="caption" color={t.faint} style={{ marginTop: 2 }}>已經記進你的錯題，下次總複習和ゆい的小考會再出</T>
              <View style={{ marginTop: space.md, gap: space.md }}>
                {missed.map((x, i) => (
                  <View key={i}>
                    <T style={{ fontSize: 15, fontFamily: fonts.serifMedium }} color={t.ink}>{x.step.line}</T>
                    <T variant="small" color={t.sub}>{`${x.step.question} → `}<T variant="small" color={t.success} style={{ fontWeight: '700' }}>{x.step.options[x.step.answer]?.text}</T></T>
                  </View>
                ))}
              </View>
            </Card>
          ) : null}
        </ScrollView>
        <View style={{ paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.md, borderTopWidth: 1, borderTopColor: t.line, backgroundColor: t.bg }}>
          <Button label="完成" variant="primary" onPress={() => navigation.goBack()} />
          <Button label="換一批題目再做一次" variant="ghost" tapId="總複習・再做一次" style={{ marginTop: space.sm }} onPress={again} />
        </View>
      </SafeAreaView>
    );
  }

  const topic = topics.find(x => x.id === it.topicId);
  const hint = wrong.length ? s.options[wrong[wrong.length - 1]]?.hint ?? '再想想看' : '';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.md }}>
        <Pressable accessibilityRole="button" accessibilityLabel="離開總複習" onPress={() => navigation.goBack()} hitSlop={12}>
          <Ionicons name="close" size={26} color={t.sub} />
        </Pressable>
        <View style={{ flex: 1 }}><ProgressBar value={(step + (solved ? 1 : 0)) / items.length} color={t.success} height={8} /></View>
        <T variant="caption" color={t.sub}>{`${step + 1}/${items.length}`}</T>
      </View>

      <ScrollView contentContainerStyle={{ padding: space.xl, paddingTop: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
          <T variant="caption" color={t.primary}>{`第 ${n} 章總複習・${topic?.title ?? ''}`}</T>
          {/* 從他自己的錯題來的要一眼看得出來：這是「記得你」的那一半，和ゆい小考的出處小標同一個用意 */}
          {it.miss ? (
            <Pill label={it.miss.chapter < n ? `第 ${it.miss.chapter} 章答錯過` : '你之前答錯的題'} color={t.danger} bg={t.dangerSoft} />
          ) : null}
        </View>

        <View style={{ backgroundColor: t.shell, borderRadius: radius.lg, padding: space.lg, marginTop: space.md }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T variant="caption" color="#FFFFFF" style={{ opacity: 0.75 }}>{s.label}</T>
            {s.speak && speakableJa(s.speak) ? (
              <View style={{ flexDirection: 'row', gap: space.lg }}>
                <SaveButton ja={speakableJa(s.speak)} zh={s.lineZh} source={`第 ${n} 章總複習`} color="#FFFFFF" compact />
                <Pressable accessibilityRole="button" accessibilityLabel="再聽一次" onPress={() => speakJa(s.speak!)} hitSlop={10}>
                  <Ionicons name="volume-high" size={20} color="#FFFFFF" />
                </Pressable>
              </View>
            ) : null}
          </View>
          <T style={{ fontSize: 20, lineHeight: 32, marginTop: space.sm, fontFamily: fonts.serifMedium }} color="#FFFFFF">{s.line}</T>
          {solved && s.lineZh ? <T variant="small" color="#FFFFFF" style={{ opacity: 0.8, marginTop: space.sm }}>{s.lineZh}</T> : null}
        </View>

        <T variant="heading" style={{ marginTop: space.xl, marginBottom: space.md }}>{s.question}</T>
        {s.options.map((o, i) => {
          const right = solved && i === s.answer;
          const bad = wrong.includes(i);
          return (
            <Pressable tapId="總複習・選項" key={i} accessibilityRole="button" disabled={solved || bad} onPress={() => choose(i)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, padding: space.lg, marginBottom: space.sm,
                backgroundColor: right ? t.successSoft : bad ? t.dangerSoft : t.surface2, opacity: pressed ? 0.7 : bad ? 0.55 : 1 })}>
              <View style={{ flex: 1 }}>
                <T style={{ fontSize: 18, lineHeight: 26, fontFamily: fonts.serifMedium }} color={t.heading}>{o.text}</T>
                {o.sub && (solved || bad) ? <T variant="small" color={t.sub} style={{ marginTop: 2 }}>{o.sub}</T> : null}
              </View>
              {right ? <Ionicons name="checkmark-circle" size={24} color={t.success} /> : null}
              {bad ? <Ionicons name="close-circle" size={24} color={t.danger} /> : null}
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
        {wrong.length ? (
          <AskYuiChoice key={`${step}-${wrong[wrong.length - 1]}`} level={level} source={`第 ${n} 章總複習`} solved={solved}
            input={{ kind: 'choice', line: s.line, lineZh: s.lineZh, question: s.question,
              answer: s.options[s.answer]?.text ?? '', pick: s.options[wrong[wrong.length - 1]]?.text ?? '', explain: s.explain }} />
        ) : null}
      </ScrollView>

      <View style={{ padding: space.xl, paddingTop: space.sm }}>
        <Button label={step + 1 < items.length ? '下一題' : '看成績'} variant="primary" disabled={!solved} onPress={next} />
      </View>
    </SafeAreaView>
  );
}
