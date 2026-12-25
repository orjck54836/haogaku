import { useEffect, useRef } from 'react';
import { Animated, Image, ImageSourcePropType, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Image as SvgImage, Rect, Text as SvgText } from 'react-native-svg';
import { WordChip } from '../screens/WordMapScreen';
import { fonts, radius } from '../theme';
import type { PhotoMapBody, PhotoWord } from '../content/photoMap';

/**
 * 拍照圖鑑的環狀版面：他的照片在中間，詞圍一圈。
 * 內建圖鑑固定 18 個詞（WordMapScreen 的 layoutRing），這裡一般是 12 個、照片東西少的時候只有 6〜11 個，
 * 所以上下各 3 個固定，剩下的分到左右兩邊；照片也比內建的大——主角是他拍的東西。
 */
const ROW = 3, ROW_H = 66, SIDE_H = 68;

function split(n: number) {
  const top = Math.min(ROW, n), bottom = Math.min(ROW, Math.max(0, n - top));
  const rest = Math.max(0, n - top - bottom);
  return { top, bottom, right: Math.ceil(rest / 2), left: Math.floor(rest / 2) };
}

/** 每個詞的中心位置，順時針從左上開始。box 是照片的範圍，左右兩欄在照片高度裡平均分 */
function spots(n: number, W: number, topY: number, bottomY: number, sideX: number, box: { y: number; h: number }) {
  const c = split(n);
  const row = (k: number, y: number) => Array.from({ length: k }, (_, i) => ({ x: (W / k) * (i + 0.5), y }));
  const col = (k: number, x: number) => Array.from({ length: k }, (_, i) => ({ x, y: box.y + (box.h / k) * (i + 0.5) }));
  return [...row(c.top, topY), ...col(c.right, W - sideX), ...row(c.bottom, bottomY).reverse(), ...col(c.left, sideX).reverse()];
}

export default function PhotoRing({ words, photo, W, sel, onSelect, stateOf, saved, fresh }: {
  words: PhotoWord[]; photo: ImageSourcePropType; W: number; sel: number; onSelect: (i: number) => void;
  stateOf: (ja: string) => 'ok' | 'miss' | null; saved: (ja: string) => boolean;
  /** 剛做好的：詞一個一個跳出來，看得到「從照片裡認出來」的過程 */
  fresh?: boolean;
}) {
  const colW = Math.min(96, Math.round(W * 0.28));
  const box = { y: ROW_H + 8, h: SIDE_H * 3 };
  const H = box.y + box.h + 8 + ROW_H;
  const at = spots(words.length, W, ROW_H / 2, H - ROW_H / 2, colW / 2, box);
  const pw = W - colW * 2 - 8;
  return (
    <View style={{ height: H }}>
      <View style={{ position: 'absolute', left: colW + 4, top: box.y, width: pw, height: box.h, borderRadius: radius.lg, overflow: 'hidden' }}>
        {/* 鋪底的 Image 一定要給寬高（CLAUDE.md 版面陷阱） */}
        <Image source={photo} resizeMode="cover" style={{ width: pw, height: box.h }} />
      </View>
      {words.map((w, i) => {
        const side = at[i].y > box.y && at[i].y < box.y + box.h;
        const cw = side ? colW : W / ROW;
        return (
          <Pop key={w.ja} i={i} on={!!fresh} style={{ position: 'absolute', left: at[i].x - cw / 2, top: at[i].y - 30, width: cw, height: 60, alignItems: 'center', justifyContent: 'center' }}>
            <WordChip w={[w.ja, w.kana, w.zh]} active={i === sel} onPress={() => onSelect(i)} state={stateOf(w.ja)} saved={saved(w.ja)} />
          </Pop>
        );
      })}
    </View>
  );
}

function Pop({ i, on, style, children }: { i: number; on: boolean; style: object; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(on ? 0 : 1)).current;
  useEffect(() => {
    if (on) Animated.spring(v, { toValue: 1, delay: 350 + i * 130, friction: 5, tension: 80, useNativeDriver: true }).start();
  }, []);
  return <Animated.View style={[style, { opacity: v, transform: [{ scale: v }] }]}>{children}</Animated.View>;
}

/**
 * 分享用的圖（4:5，IG 和 Threads 都不會被裁）。整張用 svg 畫，`toDataURL` 就能存成圖片，
 * 不必裝截圖套件——裝了要重新 build，OTA 推不出去。
 * svg 的字不會自己縮小，長的詞照字數把字級壓下來。
 */
export const CARD_W = 1080, CARD_H = 1350;
const fit = (s: string, base: number, max: number) => Math.min(base, Math.floor(max / Math.max(1, [...s].length)));

export function PhotoShareCard({ map, photo, logo, width, svgRef, onReady }: {
  map: PhotoMapBody; photo: ImageSourcePropType; logo: ImageSourcePropType; width: number;
  svgRef?: React.RefObject<any>; onReady?: () => void;
}) {
  const panel = { x: 50, y: 210, w: 980, h: 870 };
  const box = { x: 325, y: 390, w: 430, h: 510 };
  const at = spots(map.words.length, panel.w, 305, 985, 142, { y: box.y, h: box.h });
  return (
    <Svg ref={svgRef} width={width} height={(width * CARD_H) / CARD_W} viewBox={`0 0 ${CARD_W} ${CARD_H}`}>
      <Defs>
        <ClipPath id="photo"><Rect x={box.x} y={box.y} width={box.w} height={box.h} rx={48} /></ClipPath>
        <ClipPath id="logo"><Rect x={330} y={1258} width={56} height={56} rx={28} /></ClipPath>
      </Defs>
      <Rect width={CARD_W} height={CARD_H} fill="#8A2432" />
      <SvgText x={540} y={112} fill="#FFFFFF" fontSize={fit(map.title, 68, 900)} fontWeight="800" textAnchor="middle">{map.title}</SvgText>
      <SvgText x={540} y={168} fill="#EBD3D6" fontSize={fit(map.ja, 34, 900)} fontFamily={fonts.serifMedium} textAnchor="middle">{map.ja}</SvgText>
      <Rect x={panel.x} y={panel.y} width={panel.w} height={panel.h} rx={64} fill="#FFFFFF" />
      <G clipPath="url(#photo)">
        <SvgImage href={photo} x={box.x} y={box.y} width={box.w} height={box.h} preserveAspectRatio="xMidYMid slice" onLoad={onReady} />
      </G>
      {map.words.map((w, i) => {
        const x = panel.x + at[i].x, y = at[i].y;
        const max = y > box.y && y < box.y + box.h ? 250 : 300;
        return (
          <G key={w.ja}>
            <SvgText x={x} y={y - 6} fill="#141012" fontSize={fit(w.ja, 46, max)} fontFamily={fonts.serifMedium} textAnchor="middle">{w.ja}</SvgText>
            {w.kana ? <SvgText x={x} y={y + 26} fill="#8C8285" fontSize={fit(w.kana, 24, max)} fontFamily={fonts.serifRegular} textAnchor="middle">{w.kana}</SvgText> : null}
            <SvgText x={x} y={y + (w.kana ? 62 : 36)} fill="#8A2432" fontSize={fit(w.zh, 29, max)} fontWeight="700" textAnchor="middle">{w.zh}</SvgText>
          </G>
        );
      })}
      <SvgText x={540} y={1150} fill="#FFFFFF" fontSize={fit(map.caption.ja, 42, 980)} fontFamily={fonts.serifMedium} textAnchor="middle">{map.caption.ja}</SvgText>
      <SvgText x={540} y={1202} fill="#EBD3D6" fontSize={fit(map.caption.zh, 30, 980)} textAnchor="middle">{map.caption.zh}</SvgText>
      <Rect x={330} y={1258} width={56} height={56} rx={28} fill="#F8F3EA" />
      <G clipPath="url(#logo)"><SvgImage href={logo} x={330} y={1258} width={56} height={56} preserveAspectRatio="xMidYMid slice" /></G>
      <SvgText x={402} y={1297} fill="#FFFFFF" fontSize={30} fontWeight="700">{'皓學日語・拍照變圖鑑'}</SvgText>
    </Svg>
  );
}
