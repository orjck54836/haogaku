import { useEffect, useRef } from 'react';
import { Animated, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Pressable } from './Tap';
import { useTheme, space, radius, fonts } from '../theme';
import { InboxMsg } from '../lib/inbox';
import { track } from '../lib/analytics';
import { useYuiInbox } from './YuiMessage';
import { useJlptFabShown } from './JlptFab';

/**
 * ゆい的浮標：一個酒紅的對話框，有未讀就在右上角掛紅色數字——跟手機桌面上 LINE 的圖示一樣。
 *
 * 首頁的訊息卡、AI 分頁的紅點都要「剛好在那一頁」才看得到，橫幅也只在送達那一刻滑一次；
 * 這顆在底部六個分頁都掛著，「有人傳訊息來、你還沒回」一直看得到。
 * 做成對話框而不是頭像：一顆圓頭像看不出是聊天，對話框加紅色數字是所有人都認得的「未讀訊息」。
 * 未讀大部分時候都有：沒有別的訊息的日子，她每天會傳一句問候（data.tsx 的 yuiDaily）。
 *
 * 只露一顆，不攤開訊息內容：它常駐在每個分頁上，攤開的長條會一直擋內容。
 * 訊息本身在送達時有橫幅、首頁有訊息卡，這顆只負責「有未讀」和「點了就回她」。
 *
 * 只掛在分頁上，不掛在上課、會話、測驗這些子頁：那些頁底部都有主要按鈕，蓋住就壞事。
 * 放在 NavigationContainer 外面（見 navigation.tsx），位置用分頁列的固定高度推，
 * 分頁列改高度要一起改 TAB_BAR_H。
 *
 * 不給 ✕：它是 AI 會話唯一常駐的入口，關得掉的話最需要被拉回來的人就是第一個關掉的。
 */
const TABS = new Set(['Home', 'Course', 'Readings', 'AI', 'Words', 'Me']);
const TAB_BAR_H = 86;
const W = 58;
const H = 54;
/** 首頁右下角已經有日檢那顆（66＋上方留給 ✕ 的 14），疊在它上面、隔一小段 */
const ABOVE_JLPT = 66 + 14 + space.sm;

/**
 * 對話框的外形：圓角方框，左下拖一個尾巴（對方傳來的訊息，尾巴朝左）。
 * 用 svg 畫：RN 的 View 做不出那個尾巴，疊旋轉方塊的話邊界在實機上會看到接縫。
 */
const BUBBLE = 'M21 2 H37 A19 19 0 0 1 56 21 V25 A19 19 0 0 1 37 44 H23 L11 52 L14 42 A19 19 0 0 1 2 25 V21 A19 19 0 0 1 21 2 Z';

export default function YuiFab({ route, onOpen }: { route: string | null; onOpen: (m: InboxMsg | null) => void }) {
  const t = useTheme();
  const { msg } = useYuiInbox();
  const jlpt = useJlptFabShown();
  const pop = useRef(new Animated.Value(1)).current;
  const visible = !!route && TABS.has(route);

  // 新訊息到的那一刻彈一下：數字從 0 變 1 不會動的話，常駐在角落的東西很快就被當成背景
  useEffect(() => {
    if (!msg || !visible) return;
    pop.setValue(0.6);
    Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 12, bounciness: 14 }).start();
  }, [msg?.id, visible]);

  if (!visible) return null;
  const bottom = TAB_BAR_H + space.lg + (route === 'Home' && jlpt ? ABOVE_JLPT : 0);

  const press = () => {
    if (msg) track('inbox_open', { via: 'fab', kind: msg.kind });
    onOpen(msg);
  };

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', right: space.lg + 4, bottom }}>
      <Pressable tapId={msg ? 'ゆい浮標（未讀）' : 'ゆい浮標'} accessibilityRole="button"
        accessibilityLabel={msg ? `ゆい傳來 1 則訊息：${msg.zh || msg.ja}。點一下回覆` : '跟ゆい聊天'}
        onPress={press} hitSlop={6}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
        {/* 旁邊常駐一行字：只有一個對話框的話，沒人猜得出點下去是「跟ゆい聊天」（日檢那顆也是同一個教訓）。
            只寫動作、不寫訊息內容——內容攤開會一直擋畫面，而且首頁卡和橫幅已經講過了 */}
        <View style={{
          height: 30, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: t.surface, justifyContent: 'center',
          shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 6,
        }}>
          <Text style={{ fontSize: 13, fontWeight: '800', letterSpacing: -0.3, color: msg ? t.primary : t.ink }}>
            {msg?.kind === 'quiz' ? '打開ゆい的小考' : msg ? '開啟今天的對話' : '跟ゆい聊天'}
          </Text>
        </View>
        {/* 陰影下在外層：svg 本身沒有陰影，iOS 會沿著畫出來的形狀描 */}
        <View style={{ width: W, height: H, shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 8 }}>
          <Svg width={W} height={H} viewBox="0 0 58 54" style={{ position: 'absolute' }}>
            {/* 白邊：首頁上半是深色殼、下半是白面板，酒紅框在兩種底上都要收得住輪廓 */}
            <Path d={BUBBLE} fill={t.primary} stroke="#FFFFFF" strokeWidth={2} strokeLinejoin="round" />
          </Svg>
          {/* 框裡寫她名字的第一個假名：和首頁訊息卡、通知橫幅同一個「ゆ」，看到就知道是誰傳的 */}
          <View style={{ position: 'absolute', top: 2, left: 2, width: 54, height: 42, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.serifMedium, fontSize: 22, color: '#FFFFFF', includeFontPadding: false }}>ゆ</Text>
          </View>
        </View>

        {msg ? <Animated.View style={{
          position: 'absolute', top: -6, right: -6, minWidth: 22, height: 22, paddingHorizontal: 5,
          borderRadius: radius.pill, backgroundColor: t.danger, borderWidth: 2, borderColor: '#FFFFFF',
          alignItems: 'center', justifyContent: 'center', transform: [{ scale: pop }],
        }}>
          {/* 一次只留一則（見 inbox.ts），數字永遠是 1；寫成數字而不是一個點，才是「未讀訊息」的樣子 */}
          <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800', includeFontPadding: false }}>1</Text>
        </Animated.View> : null}
      </Pressable>
    </View>
  );
}
