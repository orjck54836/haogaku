import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, LayoutAnimation, Text, View } from 'react-native';
import { Pressable } from './Tap';
import { useTheme, space, radius, fonts } from '../theme';
import { InboxMsg } from '../lib/inbox';
import { track } from '../lib/analytics';
import { useYuiInbox } from './YuiMessage';
import { useJlptFabShown } from './JlptFab';

/**
 * ゆい的浮動頭像——像通訊軟體的聊天泡泡，底部六個分頁都掛著。
 *
 * 首頁的訊息卡、AI 分頁的紅點都要「剛好在那一頁」才看得到，橫幅也只在送達那一刻滑一次；
 * 滑掉之後，訊息就只剩首頁上那張卡。這顆在哪個分頁都看得到，未讀時掛紅點，
 * 跟手機桌面上 LINE 的未讀數一樣，是「有人在等你回」最直接的提示。
 * 沒有訊息時也留著：點了就是找ゆい聊天，不必先想好要聊什麼情境。
 *
 * 只掛在分頁上，不掛在上課、會話、測驗這些子頁：那些頁底部都有主要按鈕，蓋住就壞事。
 * 放在 NavigationContainer 外面（見 navigation.tsx），位置用分頁列的固定高度推，
 * 分頁列改高度要一起改 TAB_BAR_H。
 *
 * 不給 ✕：它是 AI 會話唯一常駐的入口，關得掉的話最需要被拉回來的人就是第一個關掉的。
 * 為此把它做得比日檢那顆小（52 對 66），只露一顆頭。
 */
const TABS = new Set(['Home', 'Course', 'Readings', 'AI', 'Words', 'Me']);
const TAB_BAR_H = 86;
const SIZE = 52;
/** 首頁右下角已經有日檢那顆（66＋上方留給 ✕ 的 14），疊在它上面、隔一小段 */
const ABOVE_JLPT = 66 + 14 + space.sm;

/** 這次開 App 已經攤開過「跟ゆい聊聊」。每切一次分頁就攤一次的話，就從提示變成干擾 */
let introducedThisSession = false;
/** 同一則未讀只攤開一次：橫幅已經報過，泡泡是補給沒看到橫幅的人 */
const announced = new Set<string>();

const animate = () => LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

export default function YuiFab({ route, onOpen }: { route: string | null; onOpen: (m: InboxMsg | null) => void }) {
  const t = useTheme();
  const { msg } = useYuiInbox();
  const jlpt = useJlptFabShown();
  const [open, setOpen] = useState(false);
  const pulse = useRef(new Animated.Value(0)).current;
  const visible = !!route && TABS.has(route);

  // 攤開一行字，幾秒後收回。有未讀報訊息內容，沒有的話這次開 App 報一次「這顆是什麼」
  useEffect(() => {
    if (!visible) { setOpen(false); return; }
    const fresh = msg && !announced.has(msg.id);
    if (!fresh && introducedThisSession) return;
    if (msg) announced.add(msg.id);
    introducedThisSession = true;
    // 首頁上日檢那顆 0.8 秒攤開、4.8 秒收回；兩條同時攤開會互相搶，等它收完再輪到這顆
    const delay = route === 'Home' && jlpt ? 5200 : 900;
    const a = setTimeout(() => { animate(); setOpen(true); }, delay);
    const b = setTimeout(() => { animate(); setOpen(false); }, delay + 4000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [visible, msg?.id]);

  // 未讀時頭像外圈一直慢慢擴散：紅點太小，捲動中的人眼角餘光抓不到
  useEffect(() => {
    if (!msg) { pulse.stopAnimation(); pulse.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [msg?.id]);

  if (!visible) return null;
  const bottom = TAB_BAR_H + space.lg + (route === 'Home' && jlpt ? ABOVE_JLPT : 0);

  const press = () => {
    if (msg) track('inbox_open', { via: 'fab', kind: msg.kind });
    onOpen(msg);
  };

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', right: space.lg + 7, bottom }}>
      <Pressable tapId={msg ? 'ゆい浮標（未讀）' : 'ゆい浮標'} accessibilityRole="button"
        accessibilityLabel={msg ? `ゆい傳來訊息：${msg.zh || msg.ja}。點一下回覆` : '跟ゆい聊天'}
        onPress={press}
        style={({ pressed }) => ({
          flexDirection: 'row', alignItems: 'center', gap: space.sm,
          backgroundColor: open ? t.surface : 'transparent', borderRadius: radius.pill,
          paddingLeft: open ? space.lg : 0, paddingVertical: open ? 4 : 0, paddingRight: open ? 4 : 0,
          maxWidth: 300,
          transform: [{ scale: pressed ? 0.96 : 1 }],
          // 陰影只在攤開時給整條：收起來時這層透明，iOS 會沿著子元件描一圈，和頭像自己的疊成兩層
          ...(open ? { shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8 } : null),
        })}>
        {open ? <View style={{ flexShrink: 1 }}>
          <Text style={{ fontSize: 12, fontWeight: '800', color: msg ? t.primary : t.sub }}>
            {msg ? 'ゆい傳來訊息' : '日本朋友ゆい'}
          </Text>
          <Text numberOfLines={1} style={{ fontFamily: fonts.serifMedium, fontSize: 15, color: t.ink, marginTop: 1 }}>
            {msg ? msg.ja : '來跟我聊聊吧！'}
          </Text>
        </View> : null}

        <View style={{ width: SIZE, height: SIZE }}>
          {msg ? <Animated.View pointerEvents="none" style={{
            position: 'absolute', top: 0, left: 0, width: SIZE, height: SIZE, borderRadius: radius.pill,
            backgroundColor: t.primary,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }],
          }} /> : null}
          {/* 頭像和首頁訊息卡、通知橫幅同一個「ゆ」：看到就知道是同一個人。
              白邊讓它在深色殼（首頁上半）和白面板上都收得住輪廓 */}
          <View style={{
            width: SIZE, height: SIZE, borderRadius: radius.pill, backgroundColor: t.primarySoft,
            borderWidth: 3, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
            ...(open ? null : { shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8 }),
          }}>
            <Text style={{ fontFamily: fonts.serifMedium, fontSize: 22, color: t.primary }}>ゆ</Text>
          </View>
          {msg ? <View style={{
            position: 'absolute', top: -3, right: -3, minWidth: 20, height: 20, borderRadius: radius.pill,
            backgroundColor: t.danger, borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
          }}>
            <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>1</Text>
          </View> : null}
        </View>
      </Pressable>
    </View>
  );
}
