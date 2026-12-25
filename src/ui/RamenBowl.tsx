import { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { ItemId } from '../content/ticketMachine';

/**
 * 「你點的那碗」。買了什麼就畫什麼，所以按錯不用文字講也看得出來：
 * 按成大盛り 會堆成一座麵山，只買味玉 就真的只有一顆蛋。
 *
 * 用 react-native-svg 自己畫：不用照片（授權、商標、拍錯國家都要逐張查），也不必重新 build。
 * viewBox 固定 320×230，碗在中間，配餐擺右下、啤酒擺左邊。
 */
const NOODLE = '#F2CE7A', NOODLE_D = '#DDAF52', SOUP = '#C97B32', SOUP_L = '#DE9849';
const RIM = '#8A2432', RIM_D = '#64161F';

export default function RamenBowl({ got, width }: { got: ItemId[]; width: number }) {
  const n = (id: ItemId) => got.filter(x => x === id).length;
  const main = got.find(x => x === 'ramen' || x === 'tsukemen' || x === 'chashumen');
  const steam = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 70, useNativeDriver: true }).start();
    const loop = Animated.loop(Animated.timing(steam, { toValue: 1, duration: 2200, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, []);
  // 沒買主餐只有一個扁盤子，照碗的高度留的話上面會空一大塊
  const top = main ? 0 : 84;
  const h = Math.round(width * (230 - top) / 320);
  const big = n('oomori') > 0;
  const slices = (main === 'chashumen' ? 5 : main ? 1 : 0) + n('chashu') * 4;

  return (
    <View style={{ width, height: h }}>
      {main ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0,
          // 沾麵只有右邊那碗湯是熱的
          top: main === 'tsukemen' ? h * 0.2 : 0,
          opacity: steam.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.55, 0] }),
          transform: [{ translateY: steam.interpolate({ inputRange: [0, 1], outputRange: [10, -12] }) }] }}>
          <Svg width={width} height={h * 0.3} viewBox="0 0 320 69">
            {(main === 'tsukemen' ? [224, 249, 274] : [125, 160, 195]).map((x, i) => (
              <Path key={x} d={`M${x} 66 q-9 -14 0 -27 q9 -13 0 -${24 + i * 3}`} stroke="#FFFFFF" strokeWidth={5} strokeLinecap="round" fill="none" />
            ))}
          </Svg>
        </Animated.View>
      ) : null}
      <Animated.View style={{ transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }}>
        <Svg width={width} height={h} viewBox={`0 ${top} 320 ${230 - top}`}>
          <Ellipse cx={160} cy={main ? 214 : 203} rx={130} ry={9} fill="rgba(0,0,0,0.22)" />
          {main === 'tsukemen'
            ? <Tsukemen big={big} slices={slices} nori={n('nori')} egg={n('ajitama')} negi={n('negi')} />
            : main
              ? <Bowl big={big} slices={slices} nori={n('nori')} egg={n('ajitama')} negi={n('negi')} />
              : <Plate slices={slices} nori={n('nori')} egg={n('ajitama')} negi={n('negi')} noodle={big} />}
          {n('beer') ? <Beer /> : null}
          {n('rice') ? <Rice /> : null}
          {n('kaedama') ? <Kaedama x={n('rice') ? 200 : 268} /> : null}
        </Svg>
      </Animated.View>
    </View>
  );
}

type Tops = { big: boolean; slices: number; nori: number; egg: number; negi: number };

function Noodles({ cx, cy, rx, ry }: { cx: number; cy: number; rx: number; ry: number }) {
  return (
    <G>
      <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={NOODLE} />
      {[-0.7, -0.4, -0.1, 0.2, 0.5].map((k, i) => (
        <Path key={i} d={`M${cx - rx * 0.86} ${cy + ry * k * 0.75} q${rx * 0.45} ${-ry * 0.6} ${rx * 0.86} 0 t${rx * 0.86} 0`}
          stroke={NOODLE_D} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      ))}
    </G>
  );
}

function Slice({ x, y }: { x: number; y: number }) {
  return (
    <G>
      <Ellipse cx={x} cy={y} rx={23} ry={14} fill="#8E4B32" />
      <Ellipse cx={x} cy={y - 1} rx={20} ry={11.5} fill="#D79A7C" />
      <Path d={`M${x - 13} ${y - 1} q7 -9 14 -2 t12 1`} stroke="#F3D9C6" strokeWidth={3.4} fill="none" strokeLinecap="round" />
    </G>
  );
}

function Egg({ x, y }: { x: number; y: number }) {
  return (
    <G>
      <Ellipse cx={x} cy={y} rx={17} ry={13} fill="#B98556" />
      <Ellipse cx={x} cy={y - 1} rx={15} ry={11} fill="#FFF7E8" />
      <Circle cx={x} cy={y - 1} r={7} fill="#F08A1D" />
      <Circle cx={x - 2} cy={y - 3} r={2} fill="#FFC36B" />
    </G>
  );
}

const NEGI = [[-26, 4], [-14, -6], [-4, 5], [8, -4], [18, 6], [28, -3], [-20, 12], [2, 13], [22, 14], [-34, -4]];
function Negi({ x, y, more }: { x: number; y: number; more: boolean }) {
  return (
    <G>
      {NEGI.slice(0, more ? 10 : 4).map(([dx, dy], i) => (
        <Circle key={i} cx={x + dx * (more ? 1 : 0.6)} cy={y + dy * 0.8} r={4} fill="#DDF0C2" stroke="#5E9C3C" strokeWidth={2.4} />
      ))}
    </G>
  );
}

function NoriSheets({ x, y, k }: { x: number; y: number; k: number }) {
  return (
    <G>
      {[0, 1, 2].slice(0, k).map(i => (
        <Rect key={i} x={x + i * 15} y={y - i * 3} width={34} height={46} rx={2} fill="#1E2B22" stroke="#3B5143" strokeWidth={1.2}
          transform={`rotate(${8 + i * 7} ${x + i * 15 + 17} ${y + 40})`} />
      ))}
    </G>
  );
}

// 叉燒的位置：前面的先畫、後面的疊上去
const SLICE_AT = [[118, 92], [140, 78], [166, 74], [192, 80], [102, 106], [206, 98], [128, 112], [176, 112], [152, 98]];

function Bowl({ big, slices, nori, egg, negi }: Tops) {
  const cy = 98;
  return (
    <G>
      {/* 海苔插在碗的後緣，要最先畫 */}
      <NoriSheets x={196} y={42} k={nori ? 3 : 0} />
      <Path d="M44 100 Q50 196 122 208 L198 208 Q270 196 276 100 Z" fill={RIM} />
      <Path d="M58 140 Q80 196 128 203 L192 203 Q240 196 262 140 Q160 176 58 140 Z" fill={RIM_D} opacity={0.45} />
      <Rect x={124} y={204} width={72} height={10} rx={4} fill={RIM_D} />
      {[78, 119, 160, 201, 242].map(x => (
        <Path key={x} d={`M${x - 9} 152 h18 v14 h-13 v-8 h7`} stroke="#E8C06A" strokeWidth={2.6} fill="none" />
      ))}
      <Ellipse cx={160} cy={cy} rx={117} ry={37} fill="#F4E6D0" />
      <Ellipse cx={160} cy={cy + 1} rx={108} ry={32} fill={SOUP} />
      <Ellipse cx={160} cy={cy + 4} rx={98} ry={26} fill={SOUP_L} />
      {big
        ? <><Noodles cx={160} cy={cy - 2} rx={84} ry={26} /><Noodles cx={160} cy={cy - 20} rx={64} ry={22} /><Noodles cx={160} cy={cy - 38} rx={42} ry={17} /></>
        : <Noodles cx={160} cy={cy} rx={72} ry={18} />}
      {/* 筍乾：每碗都有，讓基本款不要太空 */}
      {[0, 1, 2].map(i => <Rect key={i} x={208 + i * 7} y={100 + i * 3} width={26} height={6} rx={2} fill="#C08A3E" transform={`rotate(-18 ${220 + i * 7} ${103 + i * 3})`} />)}
      {SLICE_AT.slice(0, slices).map(([x, y], i) => <Slice key={i} x={x} y={y + 4} />)}
      {egg ? <><Egg x={186} y={112} /><Egg x={214} y={90} /></> : null}
      <Negi x={150} y={112} more={!!negi} />
    </G>
  );
}

function Tsukemen({ big, slices, nori, egg, negi }: Tops) {
  return (
    <G>
      <Ellipse cx={112} cy={150} rx={92} ry={42} fill="#F4E6D0" />
      <Ellipse cx={112} cy={147} rx={82} ry={34} fill="#FFFFFF" />
      <Noodles cx={112} cy={142} rx={66} ry={24} />
      <Noodles cx={112} cy={126} rx={48} ry={18} />
      {big ? <Noodles cx={112} cy={108} rx={34} ry={14} /> : null}
      <NoriSheets x={150} y={96} k={nori ? 3 : 0} />
      <Path d="M196 128 Q200 196 230 202 L268 202 Q298 196 302 128 Z" fill={RIM} />
      <Ellipse cx={249} cy={128} rx={54} ry={19} fill="#F4E6D0" />
      <Ellipse cx={249} cy={129} rx={48} ry={15} fill="#9C5524" />
      {SLICE_AT.slice(0, Math.max(0, slices)).map(([x, y], i) => <Slice key={i} x={x + 14} y={y + 60} />)}
      {egg ? <Egg x={84} y={158} /> : null}
      <Negi x={249} y={127} more={!!negi} />
    </G>
  );
}

/** 沒買主餐：只有加料，放在小盤子上。盤子空空的就是最清楚的說明 */
function Plate({ slices, nori, egg, negi, noodle }: Omit<Tops, 'big'> & { noodle: boolean }) {
  return (
    <G>
      <Ellipse cx={160} cy={160} rx={104} ry={42} fill="#E9DCC8" />
      <Ellipse cx={160} cy={156} rx={92} ry={34} fill="#FFFFFF" />
      {noodle ? <Noodles cx={160} cy={152} rx={34} ry={14} /> : null}
      <NoriSheets x={196} y={110} k={nori ? 3 : 0} />
      {SLICE_AT.slice(0, slices).map(([x, y], i) => <Slice key={i} x={x - 6} y={y + 62} />)}
      {egg ? <><Egg x={150} y={160} /><Egg x={184} y={166} /></> : null}
      {negi ? <Negi x={150} y={152} more /> : null}
    </G>
  );
}

function Beer() {
  return (
    <G>
      <Path d="M22 212 V132 Q22 116 31 108 V80 H45 V108 Q54 116 54 132 V212 Z" fill="#6B3A17" />
      <Rect x={30} y={72} width={16} height={11} rx={3} fill="#D9A441" />
      <Rect x={22} y={142} width={32} height={38} fill="#F8F3EA" />
      <Circle cx={38} cy={161} r={10} fill="#D9A441" />
      <Path d="M60 172 H90 L87 213 H63 Z" fill="#F0B73E" />
      <Path d="M58 164 H92 V176 H58 Z" fill="#FFFFFF" />
    </G>
  );
}

function Rice() {
  return (
    <G>
      <Ellipse cx={274} cy={180} rx={32} ry={18} fill="#FFFFFF" />
      <Path d="M238 184 Q242 212 262 216 H286 Q306 212 310 184 Z" fill="#33485F" />
    </G>
  );
}

function Kaedama({ x }: { x: number }) {
  return (
    <G>
      <Ellipse cx={x} cy={204} rx={42} ry={14} fill="#E9DCC8" />
      <Noodles cx={x} cy={196} rx={30} ry={13} />
    </G>
  );
}
