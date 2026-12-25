import { useEffect, useRef, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import { initialWindowMetrics } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from './Tap';
import { T } from './index';
import { useTheme, space, radius, fonts } from '../theme';
import { InboxMsg } from '../lib/inbox';
import { track } from '../lib/analytics';
import { useYuiInbox } from './YuiMessage';

/**
 * 這幾頁不打斷：正在上課、正在聊、正在考、正在付錢的人，被一條橫幅蓋住題目或按鈕只會煩。
 * 不是丟掉，是等他離開這頁（訊息本身還在，回到別頁就滑下來）。
 */
const QUIET = new Set(['Lesson', 'ChapterReview', 'Chat', 'JlptQuiz', 'YuiQuiz', 'Review', 'Reading', 'Purchase', 'Plans', 'Omikuji', 'TicketMachine', 'Toilet', 'PhotoMaps']);

/** 同一則這次開 App 只滑下來一次。再出現的話就從「有人找你」變成「一直在催」 */
const shown = new Set<string>();

const STAY_MS = 6000;

/**
 * ゆい傳訊息來時，從畫面上方滑下來的那條通知——跟手機上收到 LINE 一樣。
 *
 * 首頁的訊息卡和分頁紅點都要他「剛好在那一頁」才看得到；這條在哪一頁都會出現，
 * 而且是在訊息到達的那一刻出現，那個「剛好有人傳訊息來」的瞬間才是讓人點開的時機。
 *
 * 放在 NavigationContainer 外面（見 navigation.tsx），所以拿不到導覽的 safe area，
 * 用 initialWindowMetrics：只關心直式的上緣，啟動時量到的就夠用。
 */
export default function YuiBanner({ route, onOpen }: { route: string | null; onOpen: (m: InboxMsg) => void }) {
  const t = useTheme();
  const { msg } = useYuiInbox();
  const [current, setCurrent] = useState<InboxMsg | null>(null);
  const y = useRef(new Animated.Value(-200)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quiet = !route || QUIET.has(route);

  const hide = () => {
    if (timer.current) clearTimeout(timer.current);
    Animated.timing(y, { toValue: -200, duration: 220, useNativeDriver: true }).start(() => setCurrent(null));
  };

  useEffect(() => {
    // 每日問候不滑橫幅：每天第一次開 App 都被一條橫幅蓋住頂端太吵，浮標上的未讀數就夠了
    if (!msg || msg.kind === 'daily' || msg.kind === 'quiz' || quiet || shown.has(msg.id)) return;
    shown.add(msg.id);
    setCurrent(msg);
    track('inbox_shown', { kind: msg.kind, where: 'banner' });
    y.setValue(-200);
    Animated.spring(y, { toValue: 0, useNativeDriver: true, speed: 14, bounciness: 6 }).start();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(hide, STAY_MS);
  }, [msg?.id, quiet]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // 橫幅還掛著時他點進了會打斷的頁面（例如開始上課），先收起來
  useEffect(() => { if (quiet && current) hide(); }, [quiet]);

  if (!current) return null;
  const top = (initialWindowMetrics?.insets.top ?? 47) + space.xs;

  return (
    <Animated.View pointerEvents="box-none"
      style={{ position: 'absolute', top, left: space.md, right: space.md, zIndex: 1000, transform: [{ translateY: y }] }}>
      <Pressable tapId="ゆい通知橫幅" accessibilityRole="button" accessibilityLabel={`ゆい傳來訊息：${current.zh || current.ja}。點一下回覆`}
        onPress={() => { track('inbox_open', { via: 'banner', kind: current.kind }); hide(); onOpen(current); }}
        style={({ pressed }) => ({
          flexDirection: 'row', alignItems: 'center', gap: space.md,
          padding: space.md, borderRadius: radius.lg, backgroundColor: t.surface, opacity: pressed ? 0.9 : 1,
          shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 10,
        })}>
        {/* 頭像和首頁那張同一個「ゆ」：看到就知道是同一個人 */}
        <View style={{ width: 40, height: 40, borderRadius: radius.pill, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.serifMedium, fontSize: 18, color: t.primary }}>ゆ</Text>
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
            <T variant="small" style={{ fontWeight: '800' }}>ゆい</T>
            <T variant="caption" color={t.faint}>現在</T>
          </View>
          <Text numberOfLines={1} style={{ fontFamily: fonts.serifMedium, fontSize: 15, color: t.ink, marginTop: 1 }}>{current.ja}</Text>
          {current.zh ? <T variant="caption" color={t.sub} numberOfLines={1}>{current.zh}</T> : null}
        </View>
        <Pressable tapId="ゆい通知橫幅關閉" accessibilityRole="button" accessibilityLabel="關閉通知" hitSlop={10} onPress={hide}
          style={{ width: 28, height: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface2 }}>
          <Ionicons name="close" size={16} color={t.sub} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}
