import TrialOrPlans from '../ui/TrialOrPlans';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View, TextInput, KeyboardAvoidingView, Platform, ScrollView, Keyboard } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Card, Button, RoundButton, ProgressBar, Rule } from '../ui';
import SaveButton from '../ui/SaveButton';
import { useTheme, space, radius, fonts } from '../theme';
import { useData } from '../state/data';
import { wordMaps, type MapWord } from '../content/wordMaps';
import { anyMapById } from '../lib/photoMaps';
import { pickMapQuiz, isMapAnswer } from '../lib/mapQuiz';
import { startListening, speechInputAvailable } from '../lib/stt';
import { speakWord } from '../lib/speech';
import { track } from '../lib/analytics';
import type { StackProps } from '../navigation';

type Via = 'type' | 'voice' | 'skip';
type Answer = { w: MapWord; ok: boolean; given: string; via: Via };

/**
 * 單字圖鑑的中翻日測驗：出中文，打字或說出日文。規則和理由在 lib/mapQuiz.ts。
 *
 * 兩種作答並列、不分模式：想說的人按麥克風，不方便出聲（捷運上）的人直接打字，
 * 同一題可以先說、辨識錯了再改用打的。
 */
export default function WordMapQuizScreen({ route, navigation }: StackProps<'WordMapQuiz'>) {
  const t = useTheme();
  const d = useData();
  const map = anyMapById(route.params.mapId) ?? wordMaps[0];
  const locked = !d.member && !map.free;
  // 出題在進畫面那一刻決定，不跟著答題重算：答對後 ok 清單會變，重算就換成另一份題目
  const [qs] = useState(() => pickMapQuiz(map, d.progress.mapQuiz[map.id]?.ok ?? []));
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState('');
  const [done, setDone] = useState<{ gain: number } | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  const w = qs[i];
  const cur = answers[i];   // 這一題答過了沒

  useEffect(() => {
    navigation.setOptions({ title: `${map.title}・測驗` });
    track('map_quiz_start', { id: map.id });
    return () => stopRef.current?.();
  }, []);

  function submit(text: string, via: Via) {
    if (!w || cur) return;
    stopRef.current?.();
    Keyboard.dismiss();
    const ok = via !== 'skip' && isMapAnswer(text, w);
    setAnswers(a => [...a, { w, ok, given: text, via }]);
  }

  /** 語音辨識把假名轉成別的漢字時比對不出來（しゃもじ→杓文字），讓他自己判。只開放給說的：打字打錯就是錯 */
  function overrule() {
    setAnswers(a => a.map((x, k) => (k === i ? { ...x, ok: true } : x)));
    track('map_quiz_overrule', { id: map.id });
  }

  async function listen() {
    if (listening) { stopRef.current?.(); return; }
    setMicError('');
    setInput('');
    try {
      setListening(true);
      let heard = '';
      stopRef.current = await startListening({
        onPartial: s => { heard = s; setInput(s); },
        onFinal: s => { heard = s; setInput(s); },
        // 說完就交卷：還要再按一次送出的話，說的流程比打字還慢
        onEnd: () => { setListening(false); stopRef.current = null; if (heard.trim()) submit(heard, 'voice'); },
        onError: m => { setListening(false); setMicError(m); },
      });
    } catch (e: any) {
      setListening(false);
      setMicError(e?.message ?? '沒辦法開麥克風');
    }
  }

  function next() {
    setInput('');
    setMicError('');
    if (i + 1 < qs.length) { setI(i + 1); return; }
    const right = answers.filter(a => a.ok).map(a => a.w[0]);
    // 收藏過的詞順便算一次複習：測驗本來就是在複習，分開記的話單字本的熟練度和這裡對不起來
    answers.forEach(a => { if (d.isSaved(a.w[0])) d.reviewWord(a.w[0], a.ok); });
    const gain = d.finishMapQuiz(map.id, right, answers.filter(a => !a.ok).map(a => a.w[0]), qs.length);
    track('map_quiz_finish', { id: map.id, score: right.length, total: qs.length,
      voice: answers.filter(a => a.via === 'voice').length });
    setDone({ gain });
  }

  if (locked) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bg, padding: space.xl }} edges={['bottom']}>
        <T variant="heading">這張圖鑑的測驗是會員限定</T>
        <TrialOrPlans from="mapquiz" style={{ marginTop: space.lg }} tapId="圖鑑測驗・看方案" onPlans={() => navigation.navigate('Plans')} />
      </SafeAreaView>
    );
  }

  if (done) return <Result map={map.id} title={map.title} answers={answers} gain={done.gain}
    onAgain={() => navigation.replace('WordMapQuiz', { mapId: map.id })} onBack={() => navigation.goBack()} />;

  if (!w) return null;
  const canMic = speechInputAvailable;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 96 : 0}>
        <ScrollView contentContainerStyle={{ padding: space.xl, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ flex: 1 }}><ProgressBar value={(i + (cur ? 1 : 0)) / qs.length} /></View>
            <T variant="caption" color={t.faint}>{`${i + 1} / ${qs.length}`}</T>
          </View>

          <Card raised style={{ marginTop: space.xl, paddingVertical: space.xxl, alignItems: 'center' }}>
            <T variant="small" color={t.faint}>這個日文怎麼說？</T>
            <T style={{ fontSize: 30, lineHeight: 40, fontWeight: '800', letterSpacing: -0.3, marginTop: space.sm, textAlign: 'center' }}
              color={t.heading}>{w[2]}</T>
          </Card>

          {cur ? (
            <Card style={{ marginTop: space.lg }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <Ionicons name={cur.ok ? 'checkmark-circle' : 'close-circle'} size={22} color={cur.ok ? t.success : t.danger} />
                <T variant="heading" color={cur.ok ? t.success : t.danger}>
                  {cur.ok ? '答對了' : cur.via === 'skip' ? '答案是' : '再看一次'}
                </T>
              </View>
              {cur.given && !cur.ok ? (
                <T variant="small" color={t.sub} style={{ marginTop: space.sm }}>{`你的回答：${cur.given}`}</T>
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md }}>
                <View style={{ flex: 1 }}>
                  <T style={{ fontSize: 28, lineHeight: 38, fontFamily: fonts.serifMedium }} color={t.heading}>{w[0]}</T>
                  {w[1] ? <T style={{ fontSize: 14, fontFamily: fonts.serifRegular }} color={t.primary}>{w[1]}</T> : null}
                </View>
                <RoundButton icon="volume-high" size={44} bg={t.primary} fg="#FFFFFF" tapId="圖鑑測驗・播放"
                  accessibilityLabel={`播放 ${w[0]}`} onPress={() => speakWord(w[0], w[1] || undefined)} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.md }}>
                {cur.via === 'voice' && !cur.ok
                  ? <Button label="辨識錯了，算我對" variant="ghost" size="md" tapId="圖鑑測驗・算我對" onPress={overrule} />
                  : <View />}
                <SaveButton ja={w[0]} kana={w[1] || undefined} zh={w[2]} source={`單字圖鑑・${map.title}`} />
              </View>
            </Card>
          ) : (
            <View style={{ marginTop: space.lg }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <TextInput value={input} onChangeText={setInput} editable={!listening}
                  placeholder={canMic ? '打日文，或按麥克風說' : '用日文打出來'} placeholderTextColor={t.faint}
                  returnKeyType="done" onSubmitEditing={() => input.trim() && submit(input, 'type')}
                  autoCorrect={false} autoCapitalize="none" accessibilityLabel="你的日文回答"
                  style={{
                    flex: 1, backgroundColor: t.surface, borderWidth: 1, borderColor: listening ? t.primary : t.line,
                    borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 13,
                    fontSize: 18, color: t.ink, fontFamily: fonts.serifRegular,
                  }} />
                {/* 44pt 圓形：輸入框旁邊放 Pill 會被擠成直排 */}
                {canMic ? (
                  <RoundButton icon={listening ? 'stop' : 'mic'} size={48} bg={listening ? t.danger : t.primary} fg="#FFFFFF"
                    tapId="圖鑑測驗・說" accessibilityLabel={listening ? '停止' : '用說的回答'} onPress={listen} />
                ) : null}
              </View>
              {listening ? <T variant="caption" color={t.primary} style={{ marginTop: space.sm, marginLeft: space.lg }}>正在聽…說完會自動送出</T> : null}
              {micError ? <T variant="caption" color={t.danger} style={{ marginTop: space.sm, marginLeft: space.lg }}>{micError}</T> : null}
              <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg }}>
                <Button label="不知道" variant="secondary" style={{ flex: 1 }} tapId="圖鑑測驗・不知道"
                  onPress={() => submit('', 'skip')} />
                <Button label="送出" style={{ flex: 1 }} disabled={!input.trim() || listening} tapId="圖鑑測驗・送出"
                  onPress={() => submit(input, 'type')} />
              </View>
            </View>
          )}

          <View style={{ flex: 1 }} />
          {cur ? (
            <Button label={i + 1 < qs.length ? '下一題' : '看結果'} style={{ marginTop: space.xl }}
              tapId="圖鑑測驗・下一題" onPress={next} />
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Result({ map, title, answers, gain, onAgain, onBack }: {
  map: string; title: string; answers: Answer[]; gain: number; onAgain: () => void; onBack: () => void;
}) {
  const t = useTheme();
  const d = useData();
  const right = answers.filter(a => a.ok).length;
  const learned = d.progress.mapQuiz[map]?.ok.length ?? 0;
  const total = anyMapById(map)?.words.length ?? 18;
  const wrong = useMemo(() => answers.filter(a => !a.ok), [answers]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: space.xl, paddingBottom: space.section * 2 }}>
        <Card raised style={{ alignItems: 'center', paddingVertical: space.xxl }}>
          <T variant="small" color={t.faint}>{title}</T>
          <T style={{ fontSize: 48, lineHeight: 56, fontWeight: '800', letterSpacing: -1, marginTop: space.sm }} color={t.heading}>
            {`${right} / ${answers.length}`}
          </T>
          {/* 「學會 n/18」才是會一直往上爬的數字：這次幾分會上下跳，累積的不會掉 */}
          <T variant="body" color={t.sub} style={{ marginTop: space.sm }}>{`這張圖鑑已經學會 ${learned} / ${total} 個`}</T>
          {gain ? <T variant="heading" color={t.primary} style={{ marginTop: space.md }}>{`+${gain} XP`}</T> : null}
        </Card>

        {wrong.length ? (
          <Card style={{ marginTop: space.lg, paddingVertical: space.xs }}>
            <T variant="heading" style={{ marginTop: space.md, marginBottom: space.sm }}>再記一下</T>
            {wrong.map((a, k) => (
              <View key={a.w[0]}>
                {k ? <Rule /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, gap: space.md }}>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontSize: 18, lineHeight: 26, fontFamily: fonts.serifMedium }} color={t.heading}>{a.w[0]}</T>
                    <T variant="caption" color={t.sub}>{[a.w[1], a.w[2]].filter(Boolean).join('・')}</T>
                  </View>
                  <SaveButton ja={a.w[0]} kana={a.w[1] || undefined} zh={a.w[2]} source={`單字圖鑑・${title}`} compact />
                </View>
              </View>
            ))}
          </Card>
        ) : null}

        <Button label="再考一次" style={{ marginTop: space.xl }} tapId="圖鑑測驗・再考一次" onPress={onAgain} />
        <Button label="回到圖鑑" variant="ghost" style={{ marginTop: space.sm }} onPress={onBack} />
      </ScrollView>
    </SafeAreaView>
  );
}
