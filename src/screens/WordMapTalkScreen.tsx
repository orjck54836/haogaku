import TrialOrPlans from '../ui/TrialOrPlans';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { View, TextInput, KeyboardAvoidingView, Platform, ScrollView, Keyboard, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../ui/Tap';
import { T, Card, Button, RoundButton, ProgressBar } from '../ui';
import { useTheme, space, radius, fonts } from '../theme';
import { useData } from '../state/data';
import { wordMapById, wordMaps } from '../content/wordMaps';
import { mapDialogue, type DialogueLine } from '../content/mapDialogues';
import { talkHits } from '../lib/mapQuiz';
import { startListening, speechInputAvailable } from '../lib/stt';
import { speakJa } from '../lib/speech';
import { track } from '../lib/analytics';
import type { StackProps } from '../navigation';

type Via = 'type' | 'voice' | 'skip';
type Said = { given: string; via: Via; hits: boolean[] };

/**
 * 單字圖鑑的情境對話：對方說一句（自動唸），換你說（看中文，用說的或打的），三來三往。
 * 內容是固定的（content/mapDialogues.ts），不叫 AI。
 *
 * 對答案只看重點詞（lib/mapQuiz.ts 的 talkHits），沒說到也照樣往下走、給參考說法：
 * 這裡練的是「敢開口、說得出整句」，卡在一句過不去的話，第二句就沒人練了。
 */
export default function WordMapTalkScreen({ route, navigation }: StackProps<'WordMapTalk'>) {
  const t = useTheme();
  const d = useData();
  const map = wordMapById(route.params.mapId) ?? wordMaps[0];
  const dl = mapDialogue(map.id);
  const locked = !d.member && !map.free;
  // cur 是現在輪到的「你」那一句的 index（1、3、5），超過最後一句就是練完了
  const [cur, setCur] = useState(1);
  const [said, setSaid] = useState<Record<number, Said>>({});
  const [hint, setHint] = useState(false);
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState('');
  const [gain, setGain] = useState<number | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    navigation.setOptions({ title: `${map.title}・情境對話` });
    if (dl && !locked) {
      track('map_talk_start', { id: map.id });
      void speakJa(dl.lines[0][1], dl.voice);
    }
    return () => stopRef.current?.();
  }, []);

  if (!dl) return null;
  if (locked) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bg, padding: space.xl }} edges={['bottom']}>
        <T variant="heading">這張圖鑑的情境對話是會員限定</T>
        <TrialOrPlans from="talk" style={{ marginTop: space.lg }} tapId="情境對話・看方案" onPlans={() => navigation.navigate('Plans')} />
      </SafeAreaView>
    );
  }

  const lines = dl.lines;
  const done = cur >= lines.length;
  const mine = lines[cur];
  const answered = said[cur];
  // 畫面上看得到的：到目前這一句（還沒答的「你」那句另外畫成作答區）
  const shown = lines.slice(0, done ? lines.length : answered ? cur + 1 : cur);
  const turns = lines.filter(l => l[0] === 'you').length;
  const turnNo = Math.min(turns, Math.floor(cur / 2) + (answered || done ? 1 : 0));

  function submit(text: string, via: Via) {
    if (!mine || answered) return;
    stopRef.current?.();
    Keyboard.dismiss();
    const hits = via === 'skip' ? (mine[4] ?? []).map(() => false) : talkHits(text, mine[4] ?? []);
    setSaid(s => ({ ...s, [cur]: { given: text, via, hits } }));
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
  }

  function next() {
    const n = cur + 2;
    setInput(''); setHint(false); setMicError('');
    if (n >= lines.length) {
      const g = d.finishMapTalk(map.id);
      const all = Object.values(said);
      track('map_talk_finish', { id: map.id, hit: all.filter(x => x.hits.every(Boolean) && x.via !== 'skip').length,
        voice: all.filter(x => x.via === 'voice').length });
      setGain(g);
      setCur(n);
    } else {
      setCur(n);
      void speakJa(lines[n - 1][1], dl!.voice);
    }
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
  }

  async function listen() {
    if (listening) { stopRef.current?.(); return; }
    setMicError(''); setInput('');
    try {
      setListening(true);
      let heard = '';
      stopRef.current = await startListening({
        onPartial: s => { heard = s; setInput(s); },
        onFinal: s => { heard = s; setInput(s); },
        onEnd: () => { setListening(false); stopRef.current = null; if (heard.trim()) submit(heard, 'voice'); },
        onError: m => { setListening(false); setMicError(m); },
      });
    } catch (e: any) {
      setListening(false);
      setMicError(e?.message ?? '沒辦法開麥克風');
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 96 : 0}>
        <ScrollView ref={scrollRef} contentContainerStyle={{ padding: space.xl, paddingBottom: space.xxl, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ flex: 1 }}><ProgressBar value={turnNo / turns} /></View>
            <T variant="caption" color={t.faint}>{`${turnNo} / ${turns}`}</T>
          </View>
          <View style={{ marginTop: space.lg, backgroundColor: t.surface2, borderRadius: radius.lg, padding: space.lg }}>
            <T variant="caption" color={t.faint}>情境</T>
            <T variant="body" style={{ marginTop: 2, lineHeight: 22 }}>{dl.scene}</T>
            <T variant="caption" color={t.sub} style={{ marginTop: space.sm }}>{`對方：${dl.them}・你要說的話用中文給，說出日文就好`}</T>
          </View>

          {shown.map((l, i) => <Bubble key={i} line={l} them={dl.them} voice={dl.voice} said={said[i]} />)}

          {!done && mine && !answered ? (
            <View style={{ marginTop: space.lg }}>
              <View style={{ alignSelf: 'flex-end', maxWidth: '88%', backgroundColor: t.primarySoft, borderRadius: radius.lg,
                borderBottomRightRadius: 6, padding: space.md }}>
                <T variant="caption" color={t.primary}>換你說</T>
                <T variant="heading" style={{ marginTop: 2 }}>{mine[3]}</T>
                {hint ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.sm }}>
                    {(mine[4] ?? []).map(k => <KeyChip key={k} k={k} state={null} />)}
                  </View>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.lg }}>
                <TextInput value={input} onChangeText={setInput} editable={!listening}
                  placeholder={speechInputAvailable ? '打日文，或按麥克風說' : '用日文打出來'} placeholderTextColor={t.faint}
                  returnKeyType="done" onSubmitEditing={() => input.trim() && submit(input, 'type')}
                  autoCorrect={false} autoCapitalize="none" accessibilityLabel="你的日文"
                  style={{
                    flex: 1, backgroundColor: t.surface, borderWidth: 1, borderColor: listening ? t.primary : t.line,
                    borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: 13,
                    fontSize: 17, color: t.ink, fontFamily: fonts.serifRegular,
                  }} />
                {speechInputAvailable ? (
                  <RoundButton icon={listening ? 'stop' : 'mic'} size={48} bg={listening ? t.danger : t.primary} fg="#FFFFFF"
                    tapId="情境對話・說" accessibilityLabel={listening ? '停止' : '用說的'} onPress={listen} />
                ) : null}
              </View>
              {listening ? <T variant="caption" color={t.primary} style={{ marginTop: space.sm, marginLeft: space.lg }}>正在聽…說完會自動送出</T> : null}
              {micError ? <T variant="caption" color={t.danger} style={{ marginTop: space.sm, marginLeft: space.lg }}>{micError}</T> : null}
              <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg }}>
                {hint
                  ? <Button label="看答案" variant="secondary" style={{ flex: 1 }} tapId="情境對話・看答案" onPress={() => submit('', 'skip')} />
                  : <Button label="提示" variant="secondary" style={{ flex: 1 }} tapId="情境對話・提示" onPress={() => setHint(true)} />}
                <Button label="送出" style={{ flex: 1 }} disabled={!input.trim() || listening} tapId="情境對話・送出"
                  onPress={() => submit(input, 'type')} />
              </View>
            </View>
          ) : null}

          {!done && answered ? (
            <Button label={cur + 2 >= lines.length ? '完成' : '繼續'} style={{ marginTop: space.xl }} tapId="情境對話・繼續" onPress={next} />
          ) : null}

          {done ? (
            <Card raised style={{ marginTop: space.xl, alignItems: 'center', paddingVertical: space.xl }}>
              <Ionicons name="chatbubbles" size={30} color={t.primary} />
              <T variant="heading" style={{ marginTop: space.sm }}>這段對話練完了</T>
              <T variant="small" color={t.sub} style={{ marginTop: 4, textAlign: 'center' }}>
                {`${Object.values(said).filter(x => x.via !== 'skip' && x.hits.every(Boolean)).length} / ${turns} 句說到重點${gain ? `・+${gain} XP` : ''}`}
              </T>
              <T variant="caption" color={t.faint} style={{ marginTop: space.sm, textAlign: 'center' }}>點每一句可以再聽一次。換成自己的話再說一遍，記得更牢。</T>
              <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg, alignSelf: 'stretch' }}>
                <Button label="再練一次" variant="secondary" style={{ flex: 1 }} tapId="情境對話・再練一次"
                  onPress={() => navigation.replace('WordMapTalk', { mapId: map.id })} />
                <Button label="回圖鑑" style={{ flex: 1 }} tapId="情境對話・回圖鑑" onPress={() => navigation.goBack()} />
              </View>
            </Card>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** 一句對話。整個泡泡都能點：再聽一次 */
function Bubble({ line, them, voice, said }: { line: DialogueLine; them: string; voice: 'female' | 'male'; said?: Said }) {
  const t = useTheme();
  const [who, ja, kana, zh, keys] = line;
  const me = who === 'you';
  const ok = said && said.via !== 'skip' && said.hits.every(Boolean);
  return (
    <View style={{ marginTop: space.lg, alignItems: me ? 'flex-end' : 'flex-start' }}>
      <T variant="caption" color={t.faint} style={{ marginBottom: 4, marginHorizontal: 6 }}>{me ? '你' : them}</T>
      <Pressable tapId="情境對話・播放" accessibilityRole="button" accessibilityLabel={`播放：${ja}`}
        onPress={() => speakJa(ja, me ? 'female' : voice)}
        style={({ pressed }) => ({
          maxWidth: '88%', padding: space.md, borderRadius: radius.lg, opacity: pressed ? 0.7 : 1,
          backgroundColor: me ? t.primarySoft : t.surface, borderWidth: me ? 0 : 1, borderColor: t.line,
          ...(me ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 }),
        })}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flexShrink: 1 }}>
            <Text style={{ fontSize: 18, lineHeight: 27, fontFamily: fonts.serifMedium, color: t.heading }}>{ja}</Text>
            {kana !== ja ? <Text style={{ fontSize: 12, lineHeight: 18, fontFamily: fonts.serifRegular, color: t.faint }}>{kana}</Text> : null}
            <T variant="small" color={t.sub} style={{ marginTop: 2 }}>{zh}</T>
          </View>
          <Ionicons name="volume-medium-outline" size={16} color={t.primary} style={{ marginTop: 5 }} />
        </View>
      </Pressable>
      {me && said ? (
        <View style={{ maxWidth: '88%', marginTop: 6, alignItems: 'flex-end' }}>
          {said.via === 'skip'
            ? <T variant="caption" color={t.faint}>看了答案・下次試著自己說</T>
            : <T variant="caption" color={ok ? t.success : t.sub}>{`${ok ? '說到重點了' : '差一點，對照上面的說法'}：「${said.given}」`}</T>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4, justifyContent: 'flex-end' }}>
            {(keys ?? []).map((k, i) => <KeyChip key={k} k={k} state={said.via === 'skip' ? null : said.hits[i]} />)}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** 重點詞。state：true 說到、false 沒說到、null 只是提示 */
function KeyChip({ k, state }: { k: string; state: boolean | null }) {
  const t = useTheme();
  const form = k.split('|')[0];
  const color = state === true ? t.success : state === false ? t.gold : t.primary;
  const bg = state === true ? t.successSoft : state === false ? t.goldSoft : t.surface;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: bg, borderRadius: radius.pill,
      paddingHorizontal: 10, paddingVertical: 3 }}>
      {state !== null ? <Ionicons name={state ? 'checkmark' : 'ellipse-outline'} size={11} color={color} /> : null}
      <Text style={{ fontSize: 13, fontFamily: fonts.serifMedium, color }}>{form}</Text>
    </View>
  );
}
