import { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { fonts, radius } from '../theme';
import type { Sim } from '../content/toilet';

/**
 * 免治馬桶的場景：側面的馬桶，上面坐一尊達摩。
 *
 * 所有反應都畫在這裡（水柱把達摩頂起來、熱風、流水聲的音符、警鈴紅光），
 * 按錯了看畫面就知道發生什麼事。全部用 react-native-svg 畫，不用照片。
 * 座標以 360×226 為準，再照實際寬度等比放大。
 */
const W = 360, H = 226, SEAT = 142;
const LIFT = { 1: 9, 2: 24, 3: 50 } as const;

export default function ToiletScene({ sim, sfx, happy, width }: {
  sim: Sim;
  /** 擬聲字。key 每按一次就換，同一個字連按兩次也要再跳一次 */
  sfx?: { text: string; key: number }; happy?: boolean; width: number;
}) {
  const k = width / W;
  const lift = useRef(new Animated.Value(0)).current;
  const loop = useLoop(900);
  const quick = useLoop(180);
  const spin = useLoop(700);
  const up = sim.spray ? LIFT[sim.power] : 0;
  useEffect(() => { Animated.spring(lift, { toValue: -up * k, friction: 4, tension: 60, useNativeDriver: true }).start(); }, [up, k]);

  const wild = !!sim.spray && sim.power === 3;
  const mood: Mood = sim.alarm || wild ? 'shock' : sim.cold ? 'cold' : sim.spray === 'bidet' || sim.spray === 'oshiri' ? 'oh' : happy || sim.spray || sim.dry || sim.warm ? 'happy' : 'calm';
  // 很強或很冷才抖；平常靜止，一直動會看得煩
  const shake = wild || sim.cold || sim.alarm
    ? quick.interpolate({ inputRange: [0, 0.25, 0.75, 1], outputRange: ['0deg', wild ? '-6deg' : '-2deg', wild ? '6deg' : '2deg', '0deg'] })
    : sim.spray === 'bidet' ? '9deg' : '0deg';
  const jetX = sim.spray === 'bidet' ? 206 : 182;
  const layer = { position: 'absolute' as const, left: 0, top: 0 };

  return (
    <View style={{ width, height: H * k, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#DCE8EA' }}>
      <Svg width={width} height={H * k} viewBox={`0 0 ${W} ${H}`} style={layer}>
        {/* 磁磚牆和地板 */}
        {[45, 90, 135, 180, 225, 270, 315].map(x => <Path key={x} d={`M${x} 0 V196`} stroke="#C9D9DC" strokeWidth={1.5} />)}
        {[42, 84, 126, 168].map(y => <Path key={y} d={`M0 ${y} H360`} stroke="#C9D9DC" strokeWidth={1.5} />)}
        <Rect x={0} y={196} width={360} height={30} fill="#B98F66" />
        <Path d="M0 196 H360" stroke="#9C7450" strokeWidth={3} />
        {/* 衛生紙 */}
        <Circle cx={312} cy={112} r={17} fill="#FFFFFF" stroke="#C9C2BC" strokeWidth={2} />
        <Circle cx={312} cy={112} r={5} fill="#C9A57A" />
        <Path d="M329 112 V146 H318 V127" fill="#FFFFFF" stroke="#C9C2BC" strokeWidth={2} />
        {/* 馬桶 */}
        <Ellipse cx={182} cy={211} rx={88} ry={7} fill="rgba(0,0,0,0.14)" />
        {sim.lidOpen ? <Rect x={92} y={52} width={13} height={92} rx={6} fill="#FFFFFF" stroke="#CFC8C2" strokeWidth={2} transform="rotate(-6 98 144)" /> : null}
        <Path d="M96 124 H126 V156 H96 Z" fill="#F1EEEA" stroke="#CFC8C2" strokeWidth={2} />
        <Path d="M106 146 H262 Q260 184 218 192 L212 210 H146 L142 192 Q108 184 106 146 Z" fill="#FFFFFF" stroke="#CFC8C2" strokeWidth={2} />
        <Rect x={104} y={SEAT - 2} width={162} height={10} rx={5} fill={sim.warm ? '#F5A65B' : sim.cold ? '#A9CDE6' : '#ECE7E2'} stroke="#CFC8C2" strokeWidth={1.5} />
        {sim.lidOpen ? null : <Rect x={98} y={SEAT - 14} width={170} height={12} rx={6} fill="#FFFFFF" stroke="#CFC8C2" strokeWidth={2} />}
        {/* 側面開一個圓窗看得到水，不然沖水沒有畫面 */}
        <Circle cx={182} cy={172} r={16} fill="#CFE7F3" stroke="#CFC8C2" strokeWidth={2} />
        {sim.flush ? null : <Path d="M167 175 Q174 171 182 175 T197 175 A16 16 0 0 1 167 175 Z" fill="#7CBBDD" />}
        {sim.spray ? <Jet x={jetX} up={up} soft={sim.spray === 'soft'} /> : null}
      </Svg>

      {sim.flush ? (
        <Animated.View style={{ position: 'absolute', left: (182 - 15) * k, top: (172 - 15) * k, width: 30 * k, height: 30 * k,
          transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
          <Svg width={30 * k} height={30 * k} viewBox="0 0 30 30">
            <Circle cx={15} cy={15} r={14} fill="#7CBBDD" />
            <Path d="M15 15 q6 -7 10 0 q-1 10 -11 10 q-11 -2 -10 -12 q3 -10 13 -9" stroke="#FFFFFF" strokeWidth={sim.flush === 'big' ? 3.4 : 1.8} fill="none" strokeLinecap="round" />
          </Svg>
        </Animated.View>
      ) : null}

      {sim.seated ? (
        <Animated.View style={{ position: 'absolute', left: (182 - 46) * k, top: (SEAT - 84) * k, width: 92 * k, height: 86 * k, transform: [{ translateY: lift }, { rotate: shake }] }}>
          <Daruma w={92 * k} mood={mood} />
        </Animated.View>
      ) : (
        <View style={{ position: 'absolute', left: 18 * k, top: 126 * k }}><Daruma w={86 * k} mood={happy ? 'happy' : 'calm'} /></View>
      )}

      {sim.dry ? <Float v={loop} k={k} x={120} y={96} h={46}><Path d="M12 46 q-9 -11 0 -23 t0 -23 M112 46 q9 -11 0 -23 t0 -23" stroke="#F0923C" strokeWidth={5} strokeLinecap="round" fill="none" /></Float> : null}
      {sim.sound ? (
        <Animated.View style={{ position: 'absolute', left: 246 * k, top: 104 * k, opacity: loop.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0.1] }),
          transform: [{ translateY: loop.interpolate({ inputRange: [0, 1], outputRange: [14, -16] }) }] }}>
          <Text style={{ fontSize: 30, lineHeight: 38, color: '#3D7EA6', fontWeight: '800' }}>{'♪♫'}</Text>
        </Animated.View>
      ) : null}
      {sim.alarm ? (
        <Animated.View pointerEvents="none" style={{ ...layer, right: 0, bottom: 0, backgroundColor: '#D7473A',
          opacity: loop.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.05, 0.42, 0.05] }) }} />
      ) : null}
      {sfx ? <Sfx key={sfx.key} text={sfx.text} /> : null}
    </View>
  );
}

function useLoop(ms: number) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, []);
  return v;
}

function Float({ v, k, x, y, h, children }: { v: Animated.Value; k: number; x: number; y: number; h: number; children: React.ReactNode }) {
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: x * k, top: y * k,
      opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.9, 0] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, -12] }) }] }}>
      <Svg width={124 * k} height={h * k} viewBox={`0 0 124 ${h}`}>{children}</Svg>
    </Animated.View>
  );
}

/** 水柱：高度就是達摩被頂起來的高度，柔和的是三道細的 */
function Jet({ x, up, soft }: { x: number; up: number; soft: boolean }) {
  const top = SEAT - up - 2;
  return (
    <G>
      {soft
        ? [-14, 0, 14].map(dx => <Path key={dx} d={`M${x + dx} ${SEAT} V${top}`} stroke="#8CCBEA" strokeWidth={6} strokeLinecap="round" />)
        : <>
          <Path d={`M${x} ${SEAT} V${top}`} stroke="#5FB2DC" strokeWidth={18} strokeLinecap="round" />
          <Path d={`M${x - 3} ${SEAT} V${top}`} stroke="#C4E6F6" strokeWidth={5} strokeLinecap="round" />
        </>}
      {/* 往兩邊濺開的水花，越強濺越遠 */}
      {[-1, 1].map(s => (
        <G key={s}>
          <Path d={`M${x + s * 10} ${top + 4} q${s * (up * 0.7 + 10)} -10 ${s * (up + 22)} 16`} stroke="#7CC3E6" strokeWidth={5} fill="none" strokeLinecap="round" />
          <Circle cx={x + s * (up + 40)} cy={top + 12} r={4} fill="#7CC3E6" />
          <Circle cx={x + s * (up + 30)} cy={top - 6} r={3} fill="#A9D9F0" />
        </G>
      ))}
    </G>
  );
}

/** 漫畫的擬聲字：從右上角彈出來，停一下再淡掉 */
function Sfx({ text }: { text: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.spring(v, { toValue: 1, friction: 4, tension: 90, useNativeDriver: true }),
      Animated.delay(900),
      Animated.timing(v, { toValue: 0, duration: 260, useNativeDriver: true }),
    ]).start();
  }, []);
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', right: 14, top: 12, opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ scale: v }, { rotate: '-8deg' }] }}>
      <Text style={{ fontSize: 30, lineHeight: 42, fontFamily: fonts.serif, color: '#8A2432' }}>{text}</Text>
    </Animated.View>
  );
}

type Mood = 'calm' | 'happy' | 'shock' | 'cold' | 'oh';

export function Daruma({ w, mood }: { w: number; mood: Mood }) {
  const eye = (x: number) => mood === 'happy'
    ? <Path key={x} d={`M${x - 7} 43 q7 -9 14 0`} stroke="#1D1416" strokeWidth={3.6} fill="none" strokeLinecap="round" />
    : (
      <G key={x}>
        <Circle cx={x} cy={41} r={mood === 'shock' ? 9.5 : 7.5} fill="#FFFFFF" stroke="#1D1416" strokeWidth={2} />
        <Circle cx={x} cy={41} r={mood === 'shock' ? 2.6 : 4} fill="#1D1416" />
      </G>
    );
  return (
    <Svg width={w} height={w * 86 / 92} viewBox="0 0 92 86">
      <Path d="M46 3 C70 3 86 24 86 48 C86 70 72 83 46 83 C20 83 6 70 6 48 C6 24 22 3 46 3 Z" fill={mood === 'cold' ? '#A5475A' : '#C23A3A'} />
      <Path d="M46 20 C66 14 76 26 75 42 C74 55 62 60 46 60 C30 60 18 55 17 42 C16 26 26 14 46 20 Z" fill={mood === 'cold' ? '#DCE8F2' : '#FBEBD3'} />
      <Path d="M24 31 q9 -9 18 -2 M50 29 q9 -7 18 2" stroke="#1D1416" strokeWidth={4.2} fill="none" strokeLinecap="round" />
      {[33, 59].map(eye)}
      {mood === 'shock' || mood === 'oh'
        ? <Ellipse cx={46} cy={53} rx={mood === 'shock' ? 5 : 3} ry={mood === 'shock' ? 5 : 3} fill="#8A2432" />
        : mood === 'cold'
          ? <Path d="M38 53 l4 -3 l4 3 l4 -3 l4 3" stroke="#1D1416" strokeWidth={2.4} fill="none" strokeLinejoin="round" />
          : <Path d={mood === 'happy' ? 'M39 50 q7 8 14 0' : 'M40 52 h12'} stroke="#1D1416" strokeWidth={2.8} fill="none" strokeLinecap="round" />}
      <Path d="M26 70 q8 -5 12 3 M54 73 q4 -8 12 -3" stroke="#E8C06A" strokeWidth={3} fill="none" strokeLinecap="round" />
      <Circle cx={46} cy={71} r={4} fill="#E8C06A" />
    </Svg>
  );
}
