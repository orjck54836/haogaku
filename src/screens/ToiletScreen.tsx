import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../ui/Tap';
import { T, Button, RoundButton } from '../ui';
import ToiletScene from '../ui/ToiletScene';
import { Info, Seen, Spot, Stamps } from '../ui/MachineKit';
import { useTheme, space, radius, fonts, shadows } from '../theme';
import { useData } from '../state/data';
import { speakJa } from '../lib/speech';
import { track } from '../lib/analytics';
import { buttons, btnById, missions, press, isSlip, enterStep, START, type Btn, type BtnId, type Sim } from '../content/toilet';
import type { StackProps } from '../navigation';

/**
 * 「看懂日本」：免治馬桶。內容和反應規則在 content/toilet.ts，畫面在 ui/ToiletScene.tsx。
 *
 * 和券売機同一套：看看按鈕 → 五關 → 金星。差別是沒有「交卷」，按下去馬上有反應，
 * 所以場景一直留在最上面，任務和結果都放在下面的面板，眼睛不用離開馬桶。
 * 看看按鈕的時候也會動：試試看按下去會怎樣，本來就是這台最好玩的部分。
 */
type Phase = 'explore' | 'play' | 'clear' | 'end';
const KIND = { stop: '#E0862B', wash: '#3D7EA6', care: '#7A9A5B', flush: '#8A2432', wall: '#D7473A' } as const;
const PANEL = buttons.filter(b => b.kind !== 'wall');

export default function ToiletScreen({ navigation }: StackProps<'Toilet'>) {
  const t = useTheme();
  const d = useData();
  const { width, height } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>('explore');
  const [sim, setSim] = useState<Sim>(START);
  const [sfx, setSfx] = useState<{ text: string; key: number }>();
  const [picked, setPicked] = useState<BtnId | null>(null);
  const [found, setFound] = useState<BtnId[]>([]);
  const [no, setNo] = useState(0);
  const [step, setStep] = useState(0);
  const [msg, setMsg] = useState<{ text: string; warn: boolean } | null>(null);
  const [hint, setHint] = useState<BtnId | null>(null);
  const [showZh, setShowZh] = useState(false);
  const [slip, setSlip] = useState(false);
  const [stamps, setStamps] = useState<boolean[]>([]);
  const [gain, setGain] = useState(0);
  const key = useRef(0);
  const m = missions[no];
  const st = m.steps[step];

  useEffect(() => { track('machine_open', { id: 'toilet' }); }, []);

  function begin(n: number) {
    setPhase('play'); setNo(n); setStep(0); setSlip(false); setHint(null); setShowZh(false); setMsg(null); setSfx(undefined);
    setSim(enterStep({ ...START, ...missions[n].init }, missions[n], 0));
  }
  function start() {
    track('machine_start', { id: 'toilet', found: found.length });
    setStamps([]); setGain(0); setPicked(null);
    begin(0);
  }

  function tap(id: BtnId) {
    if (phase === 'clear') return;
    const r = press(sim, id);
    setSfx(r.sfx ? { text: r.sfx, key: ++key.current } : undefined);
    if (phase === 'explore') {
      setSim(r.sim); setPicked(id);
      setFound(f => (f.includes(id) ? f : [...f, id]));
      return;
    }
    const bad = isSlip(st, sim, id, r.sim);
    // 牆上的貼紙只是看一眼，不算按錯
    if (bad && id !== 'notice') setSlip(true);
    setHint(null);
    if (!st.done(r.sim)) {
      setSim(r.sim);
      setMsg({ text: id === 'big' || id === 'small' ? (st.good.includes('lid') && r.sim.lidOpen ? '蓋子還開著就沖了。先關蓋子，再沖一次。' : id === 'small' && st.good.includes('big') ? '水量太少，沒沖乾淨。' : r.text) : r.text, warn: bad });
      return;
    }
    if (step + 1 < m.steps.length) {
      setSim(enterStep(r.sim, m, step + 1));
      setStep(step + 1); setShowZh(false);
      setMsg({ text: r.text, warn: false });
      return;
    }
    setSim(r.sim); setMsg(null); setPhase('clear');
    track('machine_mission', { id: 'toilet', n: no + 1, ok: slip || bad ? 0 : 1 });
  }

  function help() {
    setSlip(true);
    // 該調水勢卻把水關掉了：先叫他重新打開，不然照提示按「弱」也沒反應
    const off = st.good.includes('weak') && !sim.spray;
    const flushLeft = st.good.includes('lid') && !sim.lidOpen;
    setHint(off ? 'oshiri' : flushLeft ? 'big' : st.hintBtn);
    setMsg({ text: off ? '水關掉了。先按「おしり」重新打開，再調小。' : st.hint, warn: false });
  }

  function next() {
    const all = [...stamps, !slip];
    setStamps(all);
    if (no + 1 < missions.length) { begin(no + 1); return; }
    const perfect = all.filter(Boolean).length;
    track('machine_finish', { id: 'toilet', perfect });
    setGain(d.finishMachine('toilet', perfect));
    setSim(START); setSfx(undefined); setPhase('end');
  }

  const w = Math.min(width - space.lg * 2, 460);
  const btnW = Math.floor((w - 12 * 2 - 8 * 3) / 4);
  // 最底下那排就是「流す」，被面板蓋住的話第一關就過不了。
  // 扣掉頂列 52、下面的面板 216、間距和四排按鈕，剩多少高度場景就畫多大
  const room = height - inset.top - inset.bottom - 52 - 216 - space.md - space.lg - 48;
  const btnH = Math.max(40, Math.min(54, Math.floor((room - w * (226 / 360)) / 4)));
  const fit = Math.floor((room - btnH * 4) * (360 / 226));
  // 放不下整寬時場景縮小，牆上那兩樣移到右邊一欄：縮在場景裡會蓋住達摩
  const side = fit < w;
  const sceneW = side ? Math.max(200, Math.min(fit, w - 116)) : w;
  const seen = (id: BtnId) => phase === 'explore' && found.includes(id);
  const on = (id: BtnId) => (phase === 'explore' ? picked === id : hint === id);
  const perfect = stamps.filter(Boolean).length;
  const [endJa, endZh] = perfect === missions.length ? ['トイレ名人', '哪一台都難不倒你'] : perfect >= 3 ? ['もう大丈夫', '到了日本可以放心坐下了'] : ['あと一息', '再玩一輪就熟了'];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.shell }} edges={['top', 'bottom']}>
      <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, gap: space.md }}>
        <RoundButton icon="close" size={40} bg="rgba(255,255,255,0.14)" fg="#FFFFFF" tapId="免治馬桶・離開" accessibilityLabel="離開" onPress={() => navigation.goBack()} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800', letterSpacing: -0.3 }}>{'免治馬桶'}</Text>
        </View>
        {phase === 'explore'
          ? <T variant="small" color="rgba(255,255,255,0.75)">{`看過 ${found.length} / ${buttons.length}`}</T>
          : <Stamps stamps={stamps} now={phase === 'end' ? -1 : no} total={missions.length} />}
      </View>

      {phase === 'end' ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: space.lg, justifyContent: 'center', alignItems: 'center' }}>
          <ToiletScene sim={START} happy width={w} />
          <View style={{ alignSelf: 'stretch', backgroundColor: '#FFFFFF', borderRadius: radius.xl, padding: space.xl, marginTop: space.lg, alignItems: 'center' }}>
            <Text style={{ fontSize: 28, lineHeight: 40, fontFamily: fonts.serif, color: t.primary }}>{endJa}</Text>
            <T style={{ textAlign: 'center' }}>{endZh}</T>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: space.md }}>
              {stamps.map((s, i) => <Ionicons key={i} name={s ? 'star' : 'star-outline'} size={26} color={s ? t.gold : t.lineStrong} />)}
            </View>
            <T variant="small" style={{ marginTop: space.sm }}>{`${perfect} 關一次就過${gain ? `・+${gain} XP` : ''}`}</T>
            <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg, alignSelf: 'stretch' }}>
              <Button label="再玩一次" variant="secondary" style={{ flex: 1, paddingHorizontal: 8 }} tapId="免治馬桶・再玩一次" onPress={start} />
              <Button label="完成" style={{ flex: 1, paddingHorizontal: 8 }} tapId="免治馬桶・完成" onPress={() => navigation.goBack()} />
            </View>
          </View>
        </ScrollView>
      ) : (
        <>
          <ScrollView contentContainerStyle={{ alignItems: 'center', paddingBottom: space.lg }} showsVerticalScrollIndicator={false}>
            <View style={{ width: w, flexDirection: 'row', gap: 8 }}>
              <ToiletScene sim={sim} sfx={sfx} happy={phase === 'clear'} width={sceneW} />
              {/* 牆上的兩樣東西：緊急呼叫和貼紙，不在遙控器上 */}
              <View pointerEvents="box-none" style={side ? { flex: 1, alignItems: 'center', justifyContent: 'space-evenly' } : { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
                <Spot on={on('call')} seen={seen('call')} tapId="免治馬桶・呼出" label="呼出" onPress={() => tap('call')}
                  style={[{ width: 54, height: 54, borderRadius: 27, backgroundColor: KIND.wall, alignItems: 'center', justifyContent: 'center' }, side ? null : { position: 'absolute', left: 10, top: 10 }]}>
                  <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>{'呼出'}</Text>
                </Spot>
                <Spot on={on('notice')} seen={seen('notice')} tapId="免治馬桶・貼紙" label="貼紙" onPress={() => tap('notice')}
                  style={[{ backgroundColor: '#FFE27A', alignItems: 'center', paddingVertical: 2, paddingHorizontal: side ? 2 : 5 }, side ? null : { position: 'absolute', right: 8, top: 56 * (w / 360) }]}>
                  <Text style={{ color: '#5B3A12', fontSize: side ? 9 : 10, lineHeight: 14, fontWeight: '800', textAlign: 'center' }}>{btnById.notice.face}</Text>
                </Spot>
              </View>
            </View>

            <View style={[{ width: w, marginTop: space.md, backgroundColor: '#E6E1DC', borderRadius: radius.lg, padding: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, shadows.lg]}>
              {PANEL.map(b => (
                <Key key={b.id} b={b} w={b.kind === 'flush' ? Math.floor((w - 12 * 2 - 8) / 2) : btnW} h={btnH} on={on(b.id)} seen={seen(b.id)} onPress={() => tap(b.id)} />
              ))}
            </View>
          </ScrollView>

          <View style={{ backgroundColor: '#FFFFFF', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.lg, marginBottom: -40, paddingBottom: 40 + space.md }}>
            {phase === 'explore' ? (
              <Info x={picked ? btnById[picked] : undefined} source="看懂日本・免治馬桶" tag="免治馬桶" onStart={start}
                title="坐下去之後，你敢按哪一顆？" intro="每一顆都可以按，按了會真的動。準備好了，就來挑戰五關。" />
            ) : phase === 'clear' ? (
              <View style={{ height: 188 }}>
                <View style={{ flex: 1 }}>
                  <T variant="title">{slip ? '過關了' : '一次就過'}</T>
                  <T style={{ marginTop: 6 }}>{m.tip}</T>
                </View>
                <Button label={no + 1 < missions.length ? '下一關' : '看成績'} tapId="免治馬桶・下一關" onPress={next} />
              </View>
            ) : (
              <View style={{ height: 188 }}>
                <View style={{ flex: 1 }}>
                  <T variant="caption" color={t.primary}>{`第 ${no + 1} 關・${m.who}`}</T>
                  {st.ja ? (
                    <>
                      <Pressable tapId="免治馬桶・聽朋友說" accessibilityRole="button" accessibilityLabel="播放朋友說的話" onPress={() => speakJa(st.ja!.text)}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <View style={{ flexShrink: 1 }}>
                          <Text style={{ fontSize: 18, lineHeight: 26, fontFamily: fonts.serifMedium, color: t.heading }}>{st.ja.text}</Text>
                          <Text style={{ fontSize: 12, lineHeight: 17, fontFamily: fonts.serifRegular, color: t.faint }}>{st.ja.kana}</Text>
                        </View>
                        <Ionicons name="volume-medium-outline" size={20} color={t.primary} />
                      </Pressable>
                      {showZh ? <T variant="small">{st.want}</T>
                        : <Pressable tapId="免治馬桶・看中文" onPress={() => setShowZh(true)} hitSlop={8}><T variant="small" color={t.primary}>看中文</T></Pressable>}
                    </>
                  ) : <T variant="heading" style={{ marginTop: 2 }}>{st.want}</T>}
                  {msg ? <T variant="small" numberOfLines={2} color={msg.warn ? t.danger : t.success} style={{ marginTop: 6, fontWeight: '700' }}>{msg.text}</T> : null}
                </View>
                <Button label="不知道按哪顆" variant="secondary" size="md" tapId="免治馬桶・提示" onPress={help} />
              </View>
            )}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

/** 遙控器上的一顆。和券売機同一種會往下沉的按鈕，顏色分功能 */
function Key({ b, w, h, on, seen, onPress }: { b: Btn; w: number; h: number; on: boolean; seen: boolean; onPress: () => void }) {
  const color = KIND[b.kind];
  const solid = b.kind === 'stop' || b.kind === 'flush';
  // 按鈕矮的時候排不下兩行，第二行會被切掉，「水勢 弱」和「水勢 強」就分不出來
  const face = b.kind === 'flush' ? b.face.replace('\n', ' ') : h < 50 ? b.face.replace('\n', '') : b.face;
  return (
    <Pressable tapId="免治馬桶・按鈕" accessibilityRole="button" accessibilityLabel={b.ja} onPress={onPress} style={{ width: w, height: h }}>
      {({ pressed }) => (
        <View style={{ flex: 1, borderRadius: radius.sm, backgroundColor: '#A9A19A' }}>
          <View style={{ height: h - 4, borderRadius: radius.sm, backgroundColor: solid ? color : '#FFFFFF', borderWidth: 2.5, borderColor: on ? '#FFC83D' : solid ? color : '#FFFFFF',
            transform: [{ translateY: pressed ? 4 : 0 }], alignItems: 'center', justifyContent: 'center' }}>
            <Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}
              style={{ fontSize: b.kind === 'stop' ? 24 : face.includes('\n') ? 13 : face.length > 4 ? 12 : 16, lineHeight: b.kind === 'stop' ? 30 : face.includes('\n') ? 16 : 22, marginBottom: solid ? 0 : 4, fontWeight: '800', textAlign: 'center', color: solid ? '#FFFFFF' : '#1D1416' }}>{face}</Text>
            {solid ? null : <View style={{ position: 'absolute', bottom: 3, width: 22, height: 3, borderRadius: 2, backgroundColor: color }} />}
            {seen ? <Seen /> : null}
          </View>
        </View>
      )}
    </Pressable>
  );
}
