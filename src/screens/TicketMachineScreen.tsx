import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { Pressable } from '../ui/Tap';
import { T, Button, RoundButton } from '../ui';
import RamenBowl from '../ui/RamenBowl';
import { Info, Seen, Spot, Stamps } from '../ui/MachineKit';
import { useTheme, space, radius, fonts, shadows } from '../theme';
import { useData } from '../state/data';
import { speakJa } from '../lib/speech';
import { track } from '../lib/analytics';
import {
  items, itemById, parts, missions, missionOk, missionDiff, PART_TOTAL,
  type Item, type ItemId, type PartId,
} from '../content/ticketMachine';
import type { StackProps } from '../navigation';

/**
 * 「看懂日本」：拉麵店券売機。內容和寫作規則在 content/ticketMachine.ts。
 *
 * 兩種玩法共用同一台機器：
 * - 看看按鈕（explore）：點哪裡就解釋哪裡，右上角數「看過 n/18」。
 * - 點餐（play）：五位客人，自己投錢、按鈕、拿零錢、把票交給店員，端出來的就是你按的那碗。
 *
 * 照真的機器做的幾件事，每一件都是一個會踩到的坑：先投錢燈才亮、不收萬圓鈔、
 * 按錯了票退不掉、零錢要自己按才會出來。提示也做成機器上的「呼出」，不另外放一顆提示鈕。
 *
 * 點餐時按鈕上**不給中文**，按了才在下面說買了什麼——先給中文就變成在找中文字了。
 */
type Phase = 'explore' | 'play' | 'ask' | 'served' | 'end';
type Msg = { text: string; tone: 'info' | 'warn' | 'good' };

const LED = '#FFB347';
const yen = (n: number) => `¥${n.toLocaleString('en-US')}`;
const KIND_COLOR = { main: '#8A2432', top: '#C08A2B', side: '#4B6478' } as const;

export default function TicketMachineScreen({ navigation }: StackProps<'TicketMachine'>) {
  const t = useTheme();
  const d = useData();
  const { width, height } = useWindowDimensions();
  const [phase, setPhase] = useState<Phase>('explore');
  const [picked, setPicked] = useState<ItemId | PartId | null>(null);
  const [found, setFound] = useState<string[]>([]);
  const [no, setNo] = useState(0);
  const [credit, setCredit] = useState(0);
  const [tickets, setTickets] = useState<ItemId[]>([]);
  const [msg, setMsg] = useState<Msg | null>(null);
  const [hint, setHint] = useState<ItemId | null>(null);
  const [showZh, setShowZh] = useState(false);
  /** 這一關失誤過（送錯、按過呼出、回錯店員）：印章就不是金色 */
  const [slip, setSlip] = useState(false);
  const [askWrong, setAskWrong] = useState<number[]>([]);
  const [stamps, setStamps] = useState<boolean[]>([]);
  const [gain, setGain] = useState(0);
  const notice = useShake(), change = useShake();
  const m = missions[no];

  useEffect(() => { track('machine_open', { id: 'ramen' }); }, []);

  function look(id: ItemId | PartId) {
    setPicked(id);
    setFound(f => (f.includes(id) ? f : [...f, id]));
  }

  function begin(n: number, first = false) {
    setPhase('play'); setNo(n); setCredit(0); setTickets([]); setHint(null); setShowZh(false); setAskWrong([]); setPicked(null);
    if (first) setSlip(false);
    setMsg({ text: '先把錢放進去，買得起的按鈕才會亮。', tone: 'info' });
  }
  function start() {
    track('machine_start', { id: 'ramen', found: found.length });
    setStamps([]); setGain(0);
    begin(0, true);
  }

  function pay(v: number) {
    if (v === 10000) {
      notice.shake();
      setMsg({ text: '鈔票退出來了。看機器上的貼紙：這台不收一萬圓。', tone: 'warn' });
      return;
    }
    if (credit + v > 5000) { setMsg({ text: '夠了，先買再說。', tone: 'info' }); return; }
    setCredit(c => c + v);
    setMsg({ text: '亮綠框的，就是現在買得起的。', tone: 'info' });
  }

  function press(it: Item) {
    if (phase === 'explore') { look(it.id); return; }
    if (it.sold) { setMsg({ text: '亮著「売切」，今天賣完了。', tone: 'warn' }); return; }
    if (credit < it.price) {
      setMsg({ text: credit ? `要 ${yen(it.price)}，還差 ${yen(it.price - credit)}。` : '沒有反應。要先放錢，按鈕才會亮。', tone: 'warn' });
      return;
    }
    // 托盤放得下六張就好；真的有人一直按，也不必讓票疊出畫面
    if (tickets.length >= 6) { setMsg({ text: '票夠多了，先拿給店員看看。', tone: 'info' }); return; }
    setCredit(c => c - it.price);
    setTickets(k => [...k, it.id]);
    setHint(null);
    setMsg({ text: `喀啦，掉出一張「${it.ja}」。`, tone: 'good' });
  }

  function part(id: PartId) {
    if (phase === 'explore') { look(id); return; }
    if (id === 'change') {
      setMsg(credit ? { text: `叮鈴，找回 ${yen(credit)}。`, tone: 'good' } : { text: '沒有零錢可以退。', tone: 'info' });
      setCredit(0);
    } else if (id === 'call') {
      setSlip(true);
      const next = missionDiff(m, tickets).missing[0] ?? null;
      setHint(next);
      setMsg({ text: `店員來了：「${m.hint}」`, tone: 'info' });
    } else if (id === 'notice') {
      setMsg({ text: '這張貼紙說：不收一萬圓鈔。', tone: 'info' });
    } else if (id === 'tray') {
      setMsg({ text: tickets.length ? '票都在這裡，好了就拿給店員。' : '買到的票會從這裡掉出來。', tone: 'info' });
    } else {
      setMsg({ text: '點下面的錢，就會放進去。', tone: 'info' });
    }
  }

  function hand() {
    if (credit > 0) {
      change.shake();
      setMsg({ text: `等一下，還有 ${yen(credit)} 沒拿。按「おつり」。`, tone: 'warn' });
      return;
    }
    const ok = missionOk(m, tickets);
    track('machine_mission', { id: 'ramen', n: no + 1, ok: ok ? 1 : 0, got: tickets.join(',') });
    if (!ok) setSlip(true);
    setPhase(ok && m.ask ? 'ask' : 'served');
  }

  function answer(i: number) {
    if (!m.ask) return;
    if (m.ask.options[i].ok) { setPhase('served'); return; }
    setSlip(true);
    setAskWrong(w => (w.includes(i) ? w : [...w, i]));
  }

  function next() {
    const all = [...stamps, !slip];
    setStamps(all);
    if (no + 1 < missions.length) { begin(no + 1, true); return; }
    const perfect = all.filter(Boolean).length;
    track('machine_finish', { id: 'ramen', perfect });
    setGain(d.finishMachine('ramen', perfect));
    setPhase('end');
  }

  const machineW = Math.min(width - space.lg * 2, 460);
  // 任務卡、整台機器和錢包要同時看得到：出票口被面板蓋住的話，按了會以為沒反應。小手機再壓矮一點
  const btnH = height < 800 ? 44 : 48;
  const btnW = Math.floor((machineW - 12 * 2 - 8 * 2) / 3);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.shell }} edges={['top', 'bottom']}>
      <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, gap: space.md }}>
        <RoundButton icon="close" size={40} bg="rgba(255,255,255,0.14)" fg="#FFFFFF" tapId="券売機・離開" accessibilityLabel="離開" onPress={() => navigation.goBack()} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800', letterSpacing: -0.3 }}>{'拉麵店券売機'}</Text>
        </View>
        {phase === 'explore'
          ? <T variant="small" color="rgba(255,255,255,0.75)">{`看過 ${found.length} / ${PART_TOTAL}`}</T>
          : <Stamps stamps={stamps} now={phase === 'end' ? -1 : no} total={missions.length} />}
      </View>

      {phase === 'served' || phase === 'end' || phase === 'ask' ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: space.xl, justifyContent: 'center' }}>
          {phase === 'ask' ? <AskView no={no} wrong={askWrong} onPick={answer} /> : null}
          {phase === 'served' ? (
            <Served no={no} got={tickets} w={Math.min(width - space.xl * 2, 380)} clean={!slip}
              onRetry={() => begin(no)} onNext={next} />
          ) : null}
          {phase === 'end' ? (
            <End stamps={stamps} gain={gain} w={Math.min(width - space.xl * 2, 340)} onAgain={start} onBack={() => navigation.goBack()} />
          ) : null}
        </ScrollView>
      ) : (
        <>
          <ScrollView contentContainerStyle={{ paddingBottom: space.lg, alignItems: 'center' }} showsVerticalScrollIndicator={false}>
            {phase === 'play' ? (
              <View style={{ width: machineW, backgroundColor: '#FFFFFF', borderRadius: radius.lg, padding: space.md + 2, marginBottom: space.md }}>
                <T variant="caption" color={t.primary}>{`第 ${no + 1} 位・${m.who}`}</T>
                {m.ja ? (
                  <>
                    <Pressable tapId="券売機・聽朋友說" accessibilityRole="button" accessibilityLabel="播放朋友說的話" onPress={() => speakJa(m.ja!.text)}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                      <View style={{ flexShrink: 1 }}>
                        <Text style={{ fontSize: 17, lineHeight: 25, fontFamily: fonts.serifMedium, color: t.heading }}>{m.ja.text}</Text>
                        <Text style={{ fontSize: 12, lineHeight: 18, fontFamily: fonts.serifRegular, color: t.faint }}>{m.ja.kana}</Text>
                      </View>
                      <Ionicons name="volume-medium-outline" size={20} color={t.primary} />
                    </Pressable>
                    {showZh
                      ? <T variant="small" color={t.sub} style={{ marginTop: 2 }}>{m.want}</T>
                      : <Pressable tapId="券売機・看中文" onPress={() => setShowZh(true)} hitSlop={8}><T variant="small" color={t.primary} style={{ marginTop: 2 }}>看中文</T></Pressable>}
                  </>
                ) : <T variant="heading" style={{ marginTop: 2 }}>{m.want}</T>}
              </View>
            ) : null}

            <Machine w={machineW} noren={phase === 'explore' || (!m.ja && height >= 800)}>
              <Animated.View style={{ transform: [{ translateX: notice.x }] }}>
                <Spot on={picked === 'notice'} seen={phase === 'explore' && found.includes('notice')} tapId="券売機・貼紙" label="貼紙" onPress={() => part('notice')}
                  style={{ backgroundColor: '#FFE27A', paddingVertical: 6, alignItems: 'center' }}>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: '#7A1A12' }}>{'一万円札は使えません'}</Text>
                </Spot>
              </Animated.View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                {items.map(it => (
                  <MenuButton key={it.id} it={it} w={btnW} h={btnH} lit={phase === 'play' && !it.sold && credit >= it.price}
                    on={picked === it.id || hint === it.id} seen={phase === 'explore' && found.includes(it.id)} onPress={() => press(it)} />
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <View style={{ flex: 1.25, backgroundColor: '#1A0A0D', borderRadius: radius.sm, paddingHorizontal: 12, justifyContent: 'center', minHeight: 46 }}>
                  <Text style={{ color: 'rgba(255,179,71,0.6)', fontSize: 10, fontWeight: '700' }}>{'投入金額'}</Text>
                  <Text style={{ color: LED, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{yen(credit)}</Text>
                </View>
                <Slot id="satsu" ja="お札" wide picked={picked} found={phase === 'explore' ? found : []} onPress={part} />
                <Slot id="coin" ja="硬貨" picked={picked} found={phase === 'explore' ? found : []} onPress={part} />
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <Spot on={picked === 'tray'} seen={phase === 'explore' && found.includes('tray')} tapId="券売機・出票口" label="餐券出口" onPress={() => part('tray')}
                  style={{ flex: 1, backgroundColor: '#1A0A0D', height: 68, paddingHorizontal: 8, overflow: 'hidden' }}>
                  <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 11, fontWeight: '700', marginTop: 1 }}>{'食券'}</Text>
                  <View style={{ flexDirection: 'row', marginTop: 2 }}>
                    {tickets.map((id, i) => <Ticket key={i} it={itemById[id]} overlap={i > 0 && tickets.length > 3} />)}
                  </View>
                </Spot>
                <View style={{ width: 74, gap: 8 }}>
                  <Animated.View style={{ transform: [{ translateX: change.x }] }}>
                    <Spot on={picked === 'change'} seen={phase === 'explore' && found.includes('change')} tapId="券売機・找零" label="找零" onPress={() => part('change')}
                      style={{ height: 30, backgroundColor: credit && tickets.length ? t.gold : '#E9DFD6', alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontSize: 14, fontWeight: '800', color: '#2B1017' }}>{'おつり'}</Text>
                    </Spot>
                  </Animated.View>
                  <Spot on={picked === 'call'} seen={phase === 'explore' && found.includes('call')} tapId="券売機・呼出" label="呼叫店員" onPress={() => part('call')}
                    style={{ height: 30, backgroundColor: '#D7473A', alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: '#FFFFFF' }}>{'呼出'}</Text>
                  </Spot>
                </View>
              </View>
            </Machine>
          </ScrollView>

          <View style={{ backgroundColor: '#FFFFFF', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.lg, paddingTop: space.md, marginBottom: -40, paddingBottom: 40 + space.md }}>
            {phase === 'explore'
              ? <Info x={items.find(i => i.id === picked) ?? parts.find(x => x.id === picked)} source="看懂日本・券売機" tag="券売機"
                  title="後面有人在排隊，你會按哪一顆？" intro="機器上每個地方都可以點，先看看是什麼意思。準備好了，就幫五位客人點餐。" onStart={start} />
              : (
                <>
                  <View style={{ minHeight: 38, justifyContent: 'center' }}>
                    <T variant="small" color={msg?.tone === 'warn' ? t.danger : msg?.tone === 'good' ? t.success : t.sub} style={{ fontWeight: '700' }}>{msg?.text ?? ''}</T>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                    <Cash v={10000} onPay={pay} /><Cash v={1000} onPay={pay} /><Cash v={500} onPay={pay} /><Cash v={100} onPay={pay} />
                  </View>
                  <Button label="拿票給店員" icon="restaurant-outline" tapId="券売機・拿票給店員" style={{ marginTop: space.md }} disabled={!tickets.length} onPress={hand} />
                </>
              )}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

function useShake() {
  const x = useRef(new Animated.Value(0)).current;
  const shake = () => {
    x.setValue(0);
    Animated.sequence([8, -8, 6, -6, 0].map(v => Animated.timing(x, { toValue: v, duration: 55, useNativeDriver: true }))).start();
  };
  return { x, shake };
}

/** 機身：暖簾＋酒紅外殼。暖簾下緣用波浪，一眼就知道是拉麵店。任務卡比較高、放不下時收起來 */
function Machine({ w, noren, children }: { w: number; noren: boolean; children: ReactNode }) {
  const seg = w / 4;
  const hem = Array.from({ length: 4 }, (_, i) => `Q${(i + 0.5) * seg} 48 ${(i + 1) * seg} 32`).join(' ');
  return (
    <View style={[{ width: w }, shadows.lg]}>
      <View style={{ backgroundColor: '#A32C3C', borderRadius: radius.lg, overflow: 'hidden' }}>
        {noren ? <><Svg width={w} height={42}>
          <Path d={`M0 0 H${w} V32 H0 Z M0 32 ${hem}`} fill="#F8F3EA" />
          {[1, 2, 3].map(i => <Path key={i} d={`M${i * seg} 8 V34`} stroke="#DCCFBB" strokeWidth={1.5} />)}
        </Svg>
        <View pointerEvents="none" style={{ position: 'absolute', top: 7, left: 0, right: 0, flexDirection: 'row' }}>
          {['ら', 'ー', 'め', 'ん'].map((c, i) => (
            <Text key={i} style={{ width: seg, textAlign: 'center', fontSize: 21, lineHeight: 28, fontFamily: fonts.serif, color: '#A32C3C' }}>{c}</Text>
          ))}
        </View></> : null}
        <View style={{ padding: 12, paddingTop: noren ? 6 : 12 }}>{children}</View>
      </View>
    </View>
  );
}

function MenuButton({ it, w, h, lit, on, seen, onPress }: { it: Item; w: number; h: number; lit: boolean; on: boolean; seen: boolean; onPress: () => void }) {
  const color = KIND_COLOR[it.kind];
  return (
    <Pressable tapId="券売機・餐點" accessibilityRole="button" accessibilityLabel={`${it.ja} ${it.price} 圓${it.sold ? ' 賣完了' : ''}`} onPress={onPress}
      style={{ width: w, height: h }}>
      {({ pressed }) => (
        // 底下墊一層深色、按下去整顆往下沉：要像真的按鈕，不是一張卡片
        <View style={{ flex: 1, borderRadius: radius.sm, backgroundColor: '#4E121B' }}>
          <View style={{ height: h - 4, borderRadius: radius.sm, backgroundColor: it.sold ? '#CFC6C2' : '#FFFFFF', borderWidth: 2, borderColor: on ? '#FFC83D' : lit ? '#46C27C' : '#FFFFFF',
            transform: [{ translateY: pressed ? 4 : 0 }], alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
            <View style={{ position: 'absolute', left: 6, top: 7, bottom: 7, width: 4, borderRadius: 2, backgroundColor: lit ? '#2FB56A' : color }} />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}
              style={{ fontSize: 17, fontWeight: '800', color: it.sold ? '#8C8280' : '#1D1416', maxWidth: w - 26, marginLeft: 6 }}>{it.ja}</Text>
            {it.sold ? (
              <View style={{ marginLeft: 6, backgroundColor: '#D7473A', borderRadius: 6, paddingHorizontal: 6 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 11, lineHeight: 15, fontWeight: '800' }}>{'売切'}</Text>
              </View>
            ) : <Text style={{ fontSize: 12, lineHeight: 15, fontWeight: '700', color, marginLeft: 6 }}>{yen(it.price)}</Text>}
            {seen ? <Seen /> : null}
          </View>
        </View>
      )}
    </Pressable>
  );
}

function Slot({ id, ja, wide, picked, found, onPress }: { id: PartId; ja: string; wide?: boolean; picked: string | null; found: string[]; onPress: (id: PartId) => void }) {
  return (
    <Spot on={picked === id} seen={found.includes(id)} tapId={`券売機・${ja}`} label={ja} onPress={() => onPress(id)}
      style={{ flex: wide ? 1 : 0.7, backgroundColor: '#E9DFD6', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 46 }}>
      <Text style={{ fontSize: 13, fontWeight: '800', color: '#2B1017' }}>{ja}</Text>
      <View style={{ width: wide ? 58 : 6, height: wide ? 6 : 18, borderRadius: 3, backgroundColor: '#2B1017' }} />
    </Spot>
  );
}

/** 掉進托盤的票 */
function Ticket({ it, overlap }: { it: Item; overlap: boolean }) {
  const y = useRef(new Animated.Value(-46)).current;
  useEffect(() => { Animated.timing(y, { toValue: 0, duration: 420, easing: Easing.bounce, useNativeDriver: true }).start(); }, []);
  return (
    <Animated.View style={{ width: 68, height: 40, marginRight: 6, marginLeft: overlap ? -36 : 0, borderRadius: 4, backgroundColor: '#FFF6DF', borderWidth: 1, borderColor: '#D8C79C',
      paddingHorizontal: 4, justifyContent: 'center', transform: [{ translateY: y }] }}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontSize: 12, fontWeight: '800', color: '#2B1017' }}>{it.ja}</Text>
      <Text style={{ fontSize: 10, color: '#7B6A55' }}>{yen(it.price)}</Text>
    </Animated.View>
  );
}

/** 錢包裡的錢。點了往上飛進機器 */
function Cash({ v, onPay }: { v: number; onPay: (v: number) => void }) {
  const y = useRef(new Animated.Value(0)).current;
  const coin = v < 1000;
  const go = () => {
    onPay(v);
    y.setValue(0);
    Animated.timing(y, { toValue: 1, duration: 340, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => y.setValue(0));
  };
  const face = (
    <View style={coin
      ? { width: 46, height: 46, borderRadius: 23, backgroundColor: v === 500 ? '#D9B45A' : '#C9CDD2', borderWidth: 3, borderColor: v === 500 ? '#B48D34' : '#A3A9B0', alignItems: 'center', justifyContent: 'center' }
      : { width: '100%', height: 46, borderRadius: 8, backgroundColor: v === 1000 ? '#D5E3EE' : '#EFE0C2', borderWidth: 1.5, borderColor: v === 1000 ? '#8FAFC8' : '#C9AC74', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: coin ? 14 : 15, fontWeight: '800', color: '#2B1017' }}>{v === 10000 ? '一万円' : v === 1000 ? '千円' : v}</Text>
    </View>
  );
  return (
    <Pressable tapId="券売機・投錢" accessibilityRole="button" accessibilityLabel={`投 ${v} 圓`} onPress={go}
      style={{ flex: coin ? 0.7 : 1, alignItems: 'center' }}>
      {face}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, alignItems: 'center',
        opacity: y.interpolate({ inputRange: [0, 0.01, 0.8, 1], outputRange: [0, 1, 0.9, 0] }),
        transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, -120] }) }, { scale: y.interpolate({ inputRange: [0, 1], outputRange: [1, 0.7] }) }] }}>
        {face}
      </Animated.View>
    </Pressable>
  );
}

/** 店員接過票之後多問的那一句 */
function AskView({ no, wrong, onPick }: { no: number; wrong: number[]; onPick: (i: number) => void }) {
  const t = useTheme();
  const a = missions[no].ask!;
  const last = wrong.length ? a.options[wrong[wrong.length - 1]] : null;
  return (
    <View>
      <T variant="small" color="rgba(255,255,255,0.7)">店員接過票，又問了一句</T>
      <Pressable tapId="券売機・聽店員問" accessibilityRole="button" accessibilityLabel="播放店員的問題" onPress={() => speakJa(a.ja, 'male')}
        style={{ backgroundColor: '#FFFFFF', borderRadius: radius.lg, borderBottomLeftRadius: 6, padding: space.lg, marginTop: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 22, lineHeight: 32, fontFamily: fonts.serif, color: t.heading }}>{a.ja}</Text>
          <Text style={{ fontSize: 12, lineHeight: 18, fontFamily: fonts.serifRegular, color: t.faint }}>{a.kana}</Text>
          <T variant="small" style={{ marginTop: 2 }}>{a.zh}</T>
        </View>
        <Ionicons name="volume-medium" size={24} color={t.primary} />
      </Pressable>
      <T variant="heading" color="#FFFFFF" style={{ marginTop: space.xl }}>{a.want}</T>
      <View style={{ gap: space.sm, marginTop: space.md }}>
        {a.options.map((o, i) => {
          const bad = wrong.includes(i);
          return (
            <Pressable key={o.ja} tapId="券売機・回答店員" accessibilityRole="button" accessibilityLabel={o.ja} disabled={bad} onPress={() => onPick(i)}
              style={({ pressed }) => ({ backgroundColor: bad ? 'rgba(255,255,255,0.12)' : '#FFFFFF', borderRadius: radius.pill, paddingVertical: 12, paddingHorizontal: space.xl, opacity: pressed ? 0.8 : 1 })}>
              <Text style={{ fontSize: 18, lineHeight: 26, fontFamily: fonts.serifMedium, color: bad ? 'rgba(255,255,255,0.55)' : t.heading }}>{o.ja}</Text>
              {o.kana !== o.ja ? <Text style={{ fontSize: 12, lineHeight: 17, fontFamily: fonts.serifRegular, color: bad ? 'rgba(255,255,255,0.45)' : t.faint }}>{o.kana}</Text> : null}
            </Pressable>
          );
        })}
      </View>
      <View style={{ minHeight: 44, marginTop: space.md }}>
        {last ? <T variant="small" color="#FFD9A0">{`那句是「${last.zh}」。再選一次。`}</T> : null}
      </View>
    </View>
  );
}

function Served({ no, got, w, clean, onRetry, onNext }: { no: number; got: ItemId[]; w: number; clean: boolean; onRetry: () => void; onNext: () => void }) {
  const m = missions[no];
  const ok = missionOk(m, got);
  const { missing, extra } = missionDiff(m, got);
  const names = (l: ItemId[]) => l.map(i => `「${itemById[i].ja}」（${itemById[i].zh}）`).join('、');
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ fontSize: 20, lineHeight: 30, fontFamily: fonts.serif, color: '#FFFFFF' }}>{'お待たせしました！'}</Text>
      <T variant="caption" color="rgba(255,255,255,0.65)">おまたせしました・讓你久等了</T>
      <RamenBowl got={got} width={w} />
      <View style={{ alignSelf: 'stretch', backgroundColor: '#FFFFFF', borderRadius: radius.xl, padding: space.xl, marginTop: space.lg }}>
        <T variant="title">{ok ? (clean ? '點對了，一次到位' : '點對了') : '好像不太一樣'}</T>
        {ok ? (
          <T style={{ marginTop: space.sm }}>{m.tip}</T>
        ) : (
          <View style={{ marginTop: space.sm, gap: 4 }}>
            <T>{`客人說：「${m.want}」`}</T>
            {missing.length ? <T>{`少了 ${names(missing)}`}</T> : null}
            {extra.length ? <T>{`多了 ${names(extra)}`}</T> : null}
            {extra[0] ? <T variant="small" style={{ marginTop: 4 }}>{itemById[extra[0]].does}</T> : null}
          </View>
        )}
        <Button label={ok ? (no + 1 < missions.length ? '下一位客人' : '看成績') : '重新點一次'} style={{ marginTop: space.lg }}
          tapId={ok ? '券売機・下一位' : '券売機・重新點'} onPress={ok ? onNext : onRetry} />
      </View>
    </View>
  );
}

function End({ stamps, gain, w, onAgain, onBack }: { stamps: boolean[]; gain: number; w: number; onAgain: () => void; onBack: () => void }) {
  const t = useTheme();
  const perfect = stamps.filter(Boolean).length;
  const [ja, zh] = perfect === missions.length ? ['常連さん', '熟客等級，閉著眼睛也會按'] : perfect >= 3 ? ['もう大丈夫', '自己走進店裡沒問題了'] : ['あと一息', '再點一輪就熟了'];
  return (
    <View style={{ alignItems: 'center' }}>
      <RamenBowl got={['chashumen', 'ajitama', 'nori', 'negi']} width={w} />
      <View style={{ alignSelf: 'stretch', backgroundColor: '#FFFFFF', borderRadius: radius.xl, padding: space.xl, marginTop: space.lg, alignItems: 'center' }}>
        <Text style={{ fontSize: 28, lineHeight: 40, fontFamily: fonts.serif, color: t.primary }}>{ja}</Text>
        <T variant="body" style={{ textAlign: 'center' }}>{zh}</T>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: space.md }}>
          {stamps.map((s, i) => <Ionicons key={i} name={s ? 'star' : 'star-outline'} size={26} color={s ? t.gold : t.lineStrong} />)}
        </View>
        <T variant="small" style={{ marginTop: space.sm }}>{`${perfect} 位一次就點對${gain ? `・+${gain} XP` : ''}`}</T>
        <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg, alignSelf: 'stretch' }}>
          <Button label="再玩一次" variant="secondary" style={{ flex: 1, paddingHorizontal: 8 }} tapId="券売機・再玩一次" onPress={onAgain} />
          <Button label="完成" style={{ flex: 1, paddingHorizontal: 8 }} tapId="券売機・完成" onPress={onBack} />
        </View>
      </View>
    </View>
  );
}
