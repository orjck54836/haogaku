import { memo, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path } from 'react-native-svg';
import { T } from './index';
import { useTheme, space, radius } from '../theme';

/**
 * 會話頁的對話對象：會呼吸、眨眼、說話時對嘴、等回覆時歪頭想、被稱讚時跳一下。
 *
 * 為什麼自己畫 svg、不用 Lottie／Rive 或真人影片頭像：
 * - 影片頭像（HeyGen 之類）每句的成本是一則 AI 回覆的幾十倍，月費撐不住（見 CLAUDE.md「付費」）；
 * - Lottie／Rive 是原生模組，要重新 build、送審，而這個只用已經裝好的 react-native-svg，OTA 推得出去；
 * - 臉和浮標（YuiFab）是同一套畫法，ゆい在哪裡看起來都是同一個人。
 *
 * 動作全部在這個元件裡用自己的 state 跑：對嘴一秒換八次圖，
 * 放在 ChatScreen 的 state 的話整個對話列表會跟著一秒重畫八次。
 */

export type AvatarWho = 'yui' | 'woman' | 'man';
export type AvatarMood = 'idle' | 'thinking' | 'talking' | 'listening';

/**
 * 情境的角色不一定是ゆい：拉麵店老闆、派出所的警察是別人。
 * 每個角色都套ゆい的臉，等於讓她去演警察——使用者會以為ゆい換了工作。
 * 所以只有角色名寫著「ゆい」的情境（交朋友、做菜、流行語）用她，其他照 voice 分男女。
 */
export function avatarFor(role: string, voice?: 'female' | 'male'): AvatarWho {
  if (role.includes('ゆい')) return 'yui';
  return voice === 'male' ? 'man' : 'woman';
}

const INK = '#2B2024';
const SKIN = '#FFE8D9';
const SAKURA = '#FFB7C5';
const LIP = '#8E2F3C';

type Eyes = 'open' | 'closed' | 'happy' | 'up';
type Mouth = 'smile' | 'open' | 'mid' | 'o' | 'grin';

/** 頭髮與衣服：三個人只差在這裡，五官共用，表情才會一致 */
function Body({ who, bg }: { who: AvatarWho; bg: string }) {
  if (who === 'yui') return (
    <>
      {/* 妹妹頭，兩側垂到下巴；白和服、交疊的衣領 */}
      <Path d="M12 33 C12 17 21 10 32 10 C43 10 52 17 52 33 L52 49 C52 52 49 53 46 52 L18 52 C15 53 12 52 12 49 Z" fill={INK} />
      <Path d="M12 64 C14 55 22 51 32 51 C42 51 50 55 52 64 Z" fill="#FFFFFF" />
      <Path d="M25 52.5 L32 60 L39 52.5" stroke={bg} strokeWidth={2.2} fill="none" strokeLinejoin="round" />
    </>
  );
  if (who === 'woman') return (
    <>
      {/* 店員：栗色短髮、白襯衫加領結，跟ゆい的黑髮和服一眼分得開 */}
      <Path d="M14 34 C14 18 22 12 32 12 C42 12 50 18 50 34 L50 45 C50 48 47 49 45 48 L19 48 C17 49 14 48 14 45 Z" fill="#5A3A2E" />
      <Path d="M12 64 C14 55 22 51 32 51 C42 51 50 55 52 64 Z" fill="#FFFFFF" />
      <Path d="M28 54 L32 56.5 L36 54 L36 58 L32 56.5 L28 58 Z" fill={bg} />
    </>
  );
  return (
    <>
      {/* 男性：短髮、深色外套白領 */}
      <Path d="M12 64 C14 55 22 51 32 51 C42 51 50 55 52 64 Z" fill="#3B3540" />
      <Path d="M26.5 51.5 L32 59 L37.5 51.5 Z" fill="#FFFFFF" />
      <Ellipse cx={17.8} cy={37} rx={2.4} ry={3.2} fill={SKIN} />
      <Ellipse cx={46.2} cy={37} rx={2.4} ry={3.2} fill={SKIN} />
    </>
  );
}

function Bangs({ who }: { who: AvatarWho }) {
  if (who === 'yui') return (
    <Path d="M17 31 L17 25 C17 19 24 15.5 32 15.5 C40 15.5 47 19 47 25 L47 31 C44 30 41 29.6 38 29.6 L37 26.5 L35.5 29.6 L28.5 29.6 L27 26.5 L26 29.6 C23 29.6 20 30 17 31 Z" fill={INK} />
  );
  if (who === 'woman') return (
    <Path d="M17 32 C16 21 23 15.5 32 15.5 C41 15.5 48 21 47 31 C43 27.5 37 24.5 30 23.5 C26 26.5 21.5 29.5 17 32 Z" fill="#5A3A2E" />
  );
  return (
    <Path d="M17 31 C16 19 23 13 32 13 C41 13 48 19 47 31 C45.5 27 43.5 24.5 40.5 23.5 C35 25.5 27.5 25.5 22.5 23.8 C19.8 25.5 18 28 17 31 Z" fill={INK} />
  );
}

function EyesOf({ kind }: { kind: Eyes }) {
  if (kind === 'happy') return (
    <>
      <Path d="M23.5 38.5 Q26 35.5 28.5 38.5" stroke={INK} strokeWidth={1.9} fill="none" strokeLinecap="round" />
      <Path d="M35.5 38.5 Q38 35.5 40.5 38.5" stroke={INK} strokeWidth={1.9} fill="none" strokeLinecap="round" />
    </>
  );
  if (kind === 'closed') return (
    <>
      <Path d="M23.8 38.3 Q26 39.3 28.2 38.3" stroke={INK} strokeWidth={1.7} fill="none" strokeLinecap="round" />
      <Path d="M35.8 38.3 Q38 39.3 40.2 38.3" stroke={INK} strokeWidth={1.7} fill="none" strokeLinecap="round" />
    </>
  );
  // 想事情時眼珠往右上飄：人在想的時候眼睛會離開對方
  const dx = kind === 'up' ? 0.9 : 0;
  const dy = kind === 'up' ? -0.9 : 0;
  return (
    <>
      {[26, 38].map(cx => (
        <G key={cx}>
          <Ellipse cx={cx + dx} cy={38 + dy} rx={2.1} ry={2.7} fill={INK} />
          <Circle cx={cx + dx + 0.7} cy={37 + dy} r={0.75} fill="#FFFFFF" />
        </G>
      ))}
    </>
  );
}

function MouthOf({ kind }: { kind: Mouth }) {
  switch (kind) {
    case 'open': return <Ellipse cx={32} cy={45} rx={2.5} ry={2.2} fill={LIP} />;
    case 'mid': return <Ellipse cx={32} cy={44.8} rx={2.2} ry={1.2} fill={LIP} />;
    case 'o': return <Ellipse cx={32.6} cy={45} rx={1.1} ry={1.2} fill={LIP} />;
    case 'grin': return <Path d="M28.8 43.4 Q32 48.4 35.2 43.4 Z" fill={LIP} />;
    default: return <Path d="M30.2 43.8 Q32 45.6 33.8 43.8" stroke={LIP} strokeWidth={1.5} fill="none" strokeLinecap="round" />;
  }
}

const Face = memo(function Face({ who, bg, size, eyes, mouth }: { who: AvatarWho; bg: string; size: number; eyes: Eyes; mouth: Mouth }) {
  const clip = `chatClip-${who}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <ClipPath id={clip}><Circle cx={32} cy={32} r={30} /></ClipPath>
      </Defs>
      <Circle cx={32} cy={32} r={30} fill={bg} />
      <G clipPath={`url(#${clip})`}>
        <Body who={who} bg={bg} />
        <Ellipse cx={32} cy={36} rx={who === 'man' ? 14 : 14.5} ry={14} fill={SKIN} />
        <Bangs who={who} />
        <EyesOf kind={eyes} />
        <Ellipse cx={22.5} cy={42} rx={3.2} ry={1.9} fill="#FF97A8" opacity={who === 'man' ? 0.3 : 0.75} />
        <Ellipse cx={41.5} cy={42} rx={3.2} ry={1.9} fill="#FF97A8" opacity={who === 'man' ? 0.3 : 0.75} />
        <MouthOf kind={mouth} />
        {who === 'yui' ? (
          <G transform="translate(45 20)">
            {[0, 72, 144, 216, 288].map(a => (
              <Ellipse key={a} cx={0} cy={-2.6} rx={2} ry={2.6} fill={SAKURA} transform={`rotate(${a})`} />
            ))}
            <Circle cx={0} cy={0} r={1.2} fill="#F6C945" />
          </G>
        ) : null}
      </G>
      <Circle cx={32} cy={32} r={30} fill="none" stroke="#FFFFFF" strokeWidth={2.5} />
    </Svg>
  );
});

/** 對嘴的嘴型序列。不是真的照音節對，是讓嘴巴「不規律地開合」——規律的一開一關看起來像機器 */
const TALK: Mouth[] = ['open', 'mid', 'smile', 'open', 'open', 'mid', 'o', 'mid', 'smile', 'open', 'mid', 'mid'];

type Props = {
  who: AvatarWho;
  mood: AvatarMood;
  /** 每次加一就開心地跳一下（稱讚、第一句說出口）。用計數不用布林：連續兩次稱讚也要各跳一次 */
  cheer: number;
  size: number;
};

export const ChatAvatar = memo(function ChatAvatar({ who, mood, cheer, size }: Props) {
  const t = useTheme();
  const [blink, setBlink] = useState(false);
  const [talkFrame, setTalkFrame] = useState(0);
  const [happy, setHappy] = useState(false);
  const [still, setStill] = useState(false);
  const breathe = useRef(new Animated.Value(0)).current;
  const tilt = useRef(new Animated.Value(0)).current;
  const hop = useRef(new Animated.Value(0)).current;
  const dots = useRef(new Animated.Value(0)).current;

  // 系統開了「減少動態效果」就不做呼吸這種一直在動的東西；對嘴和表情照做，那是在傳達狀態
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (still) { breathe.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: 1700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(breathe, { toValue: 0, duration: 1700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [still]);

  // 眨眼的間隔打亂：固定節奏的眨眼一下就看得出是程式
  useEffect(() => {
    let alive = true;
    let id: ReturnType<typeof setTimeout>;
    const next = () => {
      id = setTimeout(() => {
        if (!alive) return;
        setBlink(true);
        id = setTimeout(() => { if (alive) { setBlink(false); next(); } }, 130);
      }, 2200 + Math.random() * 2800);
    };
    next();
    return () => { alive = false; clearTimeout(id); };
  }, []);

  useEffect(() => {
    if (mood !== 'talking') { setTalkFrame(0); return; }
    const id = setInterval(() => setTalkFrame(f => (f + 1) % TALK.length), 115);
    return () => clearInterval(id);
  }, [mood]);

  useEffect(() => {
    Animated.spring(tilt, { toValue: mood === 'thinking' ? 1 : mood === 'listening' ? -1 : 0, useNativeDriver: true, speed: 8, bounciness: 6 }).start();
    if (mood !== 'thinking') return;
    dots.setValue(0);
    const loop = Animated.loop(Animated.timing(dots, { toValue: 3, duration: 1200, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [mood]);

  useEffect(() => {
    if (!cheer) return;
    setHappy(true);
    hop.setValue(0);
    Animated.sequence([
      Animated.timing(hop, { toValue: 1, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(hop, { toValue: 0, useNativeDriver: true, speed: 14, bounciness: 14 }),
    ]).start();
    const id = setTimeout(() => setHappy(false), 1800);
    return () => clearTimeout(id);
  }, [cheer]);

  const eyes: Eyes = happy ? 'happy' : blink ? 'closed' : mood === 'thinking' ? 'up' : 'open';
  const mouth: Mouth = mood === 'talking' ? TALK[talkFrame] : happy ? 'grin' : mood === 'thinking' ? 'o' : 'smile';

  const translateY = Animated.add(
    breathe.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.025] }),
    hop.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.14] }),
  );
  const scale = breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.015] });
  // 想的時候往一邊歪頭；在聽他說的時候往另一邊微微傾——「我在聽」
  const rotate = tilt.interpolate({ inputRange: [-1, 0, 1], outputRange: ['4deg', '0deg', '-8deg'] });
  const dotSize = Math.max(4, Math.round(size * 0.06));

  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={{ transform: [{ translateY }, { rotate }, { scale }] }}>
        <View style={{ width: size, height: size, borderRadius: size / 2, shadowColor: t.shadow, shadowOpacity: 1, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 }}>
          <Face who={who} bg={t.primary} size={size} eyes={eyes} mouth={mouth} />
        </View>
      </Animated.View>
      {/* 「…」泡泡：歪頭只有自己看得懂，加上泡泡才確定是「她在想」不是「畫面卡住」 */}
      {mood === 'thinking' ? (
        <View style={{ position: 'absolute', top: -dotSize * 0.5, right: -dotSize * 2.2, flexDirection: 'row', gap: dotSize * 0.6,
          backgroundColor: t.surface, borderRadius: radius.pill, paddingHorizontal: dotSize * 1.3, paddingVertical: dotSize,
          shadowColor: t.shadow, shadowOpacity: 1, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 }}>
          {[0, 1, 2].map(i => (
            <Animated.View key={i} style={{ width: dotSize, height: dotSize, borderRadius: dotSize / 2, backgroundColor: t.sub,
              opacity: dots.interpolate({ inputRange: [0, i, i + 0.5, i + 1, 3], outputRange: [0.3, 0.3, 1, 0.3, 0.3], extrapolate: 'clamp' }) }} />
          ))}
        </View>
      ) : null}
    </View>
  );
});

/**
 * 對話頁最上方的「舞台」：頭像＋角色名＋她現在在做什麼。
 * 固定在列表上方不跟著捲：頭像捲走了，對嘴就沒有意義。
 * 鍵盤打開時縮成一列（compact），不然小螢幕上打字時只剩兩三行對話可看。
 */
export function ChatStage({ who, role, mood, cheer, compact, status }: {
  who: AvatarWho; role: string; mood: AvatarMood; cheer: number; compact: boolean; status: string;
}) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md,
      paddingHorizontal: space.lg, paddingTop: compact ? space.sm : space.lg, paddingBottom: compact ? space.sm : space.lg,
      backgroundColor: t.primarySoft, borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl }}>
      <ChatAvatar who={who} mood={mood} cheer={cheer} size={compact ? 44 : 84} />
      <View style={{ flex: 1 }}>
        <T style={{ fontSize: compact ? 15 : 18, fontWeight: '800', letterSpacing: -0.3 }} numberOfLines={1}>{role}</T>
        <T variant="caption" color={mood === 'idle' ? t.sub : t.primary} style={{ marginTop: 2, fontWeight: mood === 'idle' ? '400' : '700' }} numberOfLines={1}>
          {status}
        </T>
      </View>
    </View>
  );
}
