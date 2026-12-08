import { useEffect, useRef, useState, ReactNode } from 'react';
import { View, Animated, Easing, AccessibilityInfo } from 'react-native';
import { useTheme } from '../theme';

/**
 * 在一塊卡片外圍放一圈慢慢呼吸的金光，用來提醒「這個你還沒做」。
 *
 * 只動透明度，不動大小：放大縮小會推擠旁邊的版面，而且整塊在跳太搶眼——要的是「微弱」。
 * 光暈是一圈單色的框加陰影，不是漸層（專案沒有漸層套件，多層矩形模擬會看到色帶）。
 * 週期 2.4 秒、最亮只到 0.85：快了或亮了會像警告。
 * 系統開了「減少動態效果」就停在中間亮度，不閃。
 *
 * 光暈往外伸 `spread`，所以父層要留出這麼多空間，不然會被裁掉。
 */
export default function Glow({ on, radius, spread = 5, children, style }: {
  on: boolean; radius: number; spread?: number; children: ReactNode; style?: object;
}) {
  const t = useTheme();
  const a = useRef(new Animated.Value(0.3)).current;
  const [still, setStill] = useState(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then(v => { if (alive) setStill(v); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!on) return;
    if (still) { a.setValue(0.6); return; }
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(a, { toValue: 0.85, duration: 1200, easing: ease, useNativeDriver: true }),
      Animated.timing(a, { toValue: 0.25, duration: 1200, easing: ease, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [on, still]);

  if (!on) return <View style={style}>{children}</View>;
  return (
    <View style={style}>
      <Animated.View pointerEvents="none" style={{
        position: 'absolute', top: -spread, left: -spread, right: -spread, bottom: -spread,
        borderRadius: radius + spread, borderWidth: 2, borderColor: t.gold,
        backgroundColor: 'rgba(217,164,65,0.12)',
        shadowColor: t.gold, shadowOpacity: 0.9, shadowRadius: 10, shadowOffset: { width: 0, height: 0 },
        opacity: a,
      }} />
      {children}
    </View>
  );
}
