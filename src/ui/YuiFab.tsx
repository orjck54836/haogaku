import { useEffect, useRef, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path } from 'react-native-svg';
import { Pressable } from './Tap';
import { useTheme, space, radius } from '../theme';
import { InboxMsg } from '../lib/inbox';
import { track } from '../lib/analytics';
import { useYuiInbox } from './YuiMessage';
import { useJlptFabShown, FAB_CENTER_RIGHT, JLPT_SEAL } from './JlptFab';
import { useData, goalLabel } from '../state/data';
import { quizMaterial, toServerKind } from '../lib/learner';
import { prefetchQuiz } from '../lib/quizPrefetch';
import { AskYuiSheet } from './AskYui';
import { ChatAvatar } from './ChatAvatar';
import { T, Button } from './index';

/**
 * ゆい的浮標：她的頭像，有未讀就在右上角掛紅色數字——跟手機桌面上 LINE 的圖示一樣。
 *
 * 首頁的訊息卡、AI 分頁的紅點都要「剛好在那一頁」才看得到，橫幅也只在送達那一刻滑一次；
 * 這顆在底部六個分頁都掛著，「有人傳訊息來、你還沒回」一直看得到。
 * 頭像是自己用 svg 畫的日式可愛風（齊瀏海、櫻花髮夾、和服領）：原本是酒紅對話框，看得出是聊天但沒有個性，
 * 換成一個人的臉，「有人傳訊息給你」才成立。「點了做什麼」交給下方那行字講，紅色數字照樣講未讀。
 * 不用網路上的插圖：授權要逐張確認（見 assets/topics/CREDITS.md），自己畫的沒有這個問題，也能跟著主題色。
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
const TABS = new Set(['Home', 'Course', 'Readings', 'Members', 'Words', 'Me']);
const TAB_BAR_H = 86;
const SIZE = 58;
/** 首頁右下角已經有日檢那顆（66＋上方留給 ✕ 的 14），疊在它上面、隔一小段 */
const ABOVE_JLPT = JLPT_SEAL + 14 + space.sm;
/**
 * 外框固定寬度、以日檢那顆的中心線為中心。原本是 right 固定、寬度跟著下方那行字走，
 * 頭像置中在「字的寬度」上——字越長頭像越往左歪，有未讀時（「開啟今天的對話」比「跟ゆい聊天」長兩個字）歪得最明顯。
 * 寬度要放得下最長那行字（7 個字約 93pt），兩倍中心距剛好貼齊螢幕右緣
 */
const COL_W = FAB_CENTER_RIGHT * 2;

const HAIR = '#2B2024';
const SKIN = '#FFE8D9';
const SAKURA = '#FFB7C5';

/** ゆい的臉（viewBox 64×64）。底色用主題的酒紅，和首頁訊息卡、橫幅是同一個人 */
function YuiFace({ bg }: { bg: string }) {
  return (
    <Svg width={SIZE} height={SIZE} viewBox="0 0 64 64">
      <Defs>
        <ClipPath id="yuiClip"><Circle cx={32} cy={32} r={30} /></ClipPath>
      </Defs>
      <Circle cx={32} cy={32} r={30} fill={bg} />
      <G clipPath="url(#yuiClip)">
        {/* 後面的頭髮：妹妹頭，兩側垂到下巴 */}
        <Path d="M12 33 C12 17 21 10 32 10 C43 10 52 17 52 33 L52 49 C52 52 49 53 46 52 L18 52 C15 53 12 52 12 49 Z" fill={HAIR} />
        {/* 和服：白底、交疊的衣領 */}
        <Path d="M12 64 C14 55 22 51 32 51 C42 51 50 55 52 64 Z" fill="#FFFFFF" />
        <Path d="M25 52.5 L32 60 L39 52.5" stroke={bg} strokeWidth={2.2} fill="none" strokeLinejoin="round" />
        <Ellipse cx={32} cy={36} rx={14.5} ry={14} fill={SKIN} />
        {/* 齊瀏海（姫カット），中間兩道細縫讓它不像一塊帽子 */}
        <Path d="M17 31 L17 25 C17 19 24 15.5 32 15.5 C40 15.5 47 19 47 25 L47 31 C44 30 41 29.6 38 29.6 L37 26.5 L35.5 29.6 L28.5 29.6 L27 26.5 L26 29.6 C23 29.6 20 30 17 31 Z" fill={HAIR} />
        {/* 瞇眼笑 */}
        <Path d="M23.5 38 Q26 35.2 28.5 38" stroke={HAIR} strokeWidth={1.9} fill="none" strokeLinecap="round" />
        <Path d="M35.5 38 Q38 35.2 40.5 38" stroke={HAIR} strokeWidth={1.9} fill="none" strokeLinecap="round" />
        <Ellipse cx={22.5} cy={42} rx={3.2} ry={1.9} fill="#FF97A8" opacity={0.75} />
        <Ellipse cx={41.5} cy={42} rx={3.2} ry={1.9} fill="#FF97A8" opacity={0.75} />
        <Path d="M30.2 43.6 Q32 45.4 33.8 43.6" stroke="#C0505F" strokeWidth={1.5} fill="none" strokeLinecap="round" />
        {/* 櫻花髮夾 */}
        <G transform="translate(45 20)">
          {[0, 72, 144, 216, 288].map(a => (
            <Ellipse key={a} cx={0} cy={-2.6} rx={2} ry={2.6} fill={SAKURA} transform={`rotate(${a})`} />
          ))}
          <Circle cx={0} cy={0} r={1.2} fill="#F6C945" />
        </G>
      </G>
      {/* 白邊：首頁上半是深色殼、下半是白面板，兩種底上都要收得住輪廓 */}
      <Circle cx={32} cy={32} r={30} fill="none" stroke="#FFFFFF" strokeWidth={2.5} />
    </Svg>
  );
}

/**
 * 點下去先開「問ゆい」面板（ui/AskYui 的 AskYuiSheet），不直接進對話：ゆい是隨時可以問的小幫手，不只是聊天對象。
 * 還沒讀的訊息排在面板最上面，「回覆她」一下就進去——多一下換來的是每天都碰得到問答。
 */
export default function YuiFab({ route, onOpen, navigate }: {
  route: string | null; onOpen: (m: InboxMsg | null) => void; navigate: (name: string, params?: object) => void;
}) {
  const t = useTheme();
  const { msg } = useYuiInbox();
  const d = useData();
  const jlpt = useJlptFabShown();
  const pop = useRef(new Animated.Value(1)).current;
  const [sheet, setSheet] = useState(false);
  const visible = !!route && TABS.has(route);

  // 新訊息到的那一刻彈一下：數字從 0 變 1 不會動的話，常駐在角落的東西很快就被當成背景
  useEffect(() => {
    if (!msg || !visible) return;
    pop.setValue(0.6);
    Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 12, bounciness: 14 }).start();
  }, [msg?.id, visible]);

  // 浮標掛上「打開ゆい的小考」時先在背景出題，點下去題目已經好了（理由見 lib/quizPrefetch.ts）。
  // 素材在這裡算，跟小考頁用同一個 quizMaterial：後端要兩邊的素材一字不差才認得出是同一份
  useEffect(() => {
    if (msg?.kind !== 'quiz') return;
    const m = quizMaterial({ words: d.words, misses: d.progress.misses, jlpt: d.progress.jlpt, reports: d.reports, mapQuiz: d.progress.mapQuiz });
    prefetchQuiz(d.profile.startLevel, goalLabel[d.profile.goal], m.map(x => ({ kind: toServerKind(x.kind), text: x.text })));
  }, [msg?.id]);

  if (!visible) return null;
  const bottom = TAB_BAR_H + space.lg + (route === 'Home' && jlpt ? ABOVE_JLPT : 0);

  const press = () => { track('yui_sheet_open', { unread: !!msg }); setSheet(true); };
  const openMsg = () => {
    if (msg) track('inbox_open', { via: 'fab', kind: msg.kind });
    setSheet(false);
    onOpen(msg);
  };
  const top = msg ? (
    <View style={{ backgroundColor: t.primarySoft, borderRadius: radius.lg, padding: space.md, marginBottom: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <ChatAvatar who="yui" mood="idle" cheer={0} size={32} />
        <View style={{ flex: 1 }}>
          <T variant="caption" color={t.primary} style={{ fontWeight: '700' }}>{msg.kind === 'quiz' ? 'ゆい幫你出了小考' : 'ゆい傳來一則訊息'}</T>
          <T variant="small" numberOfLines={2} style={{ marginTop: 2 }}>{msg.zh || msg.ja}</T>
        </View>
      </View>
      <Button tapId="問ゆい面板・開訊息" size="md" label={msg.kind === 'quiz' ? '打開小考' : '回覆她'}
        icon={msg.kind === 'quiz' ? 'school' : 'chatbubble'} style={{ marginTop: space.sm }} onPress={openMsg} />
    </View>
  ) : undefined;

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', right: FAB_CENTER_RIGHT - COL_W / 2, width: COL_W, bottom, alignItems: 'center' }}>
      <Pressable tapId={msg ? 'ゆい浮標（未讀）' : 'ゆい浮標'} accessibilityRole="button"
        accessibilityLabel={msg ? `ゆい傳來 1 則訊息：${msg.zh || msg.ja}。點一下打開` : '問ゆい或跟她聊天'}
        onPress={press} hitSlop={6}
        style={({ pressed }) => ({ alignItems: 'center', gap: 4, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
        {/* 陰影下在外層：svg 本身沒有陰影，iOS 會沿著畫出來的形狀描 */}
        <View style={{ width: SIZE, height: SIZE, borderRadius: SIZE / 2, shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 8 }}>
          <YuiFace bg={t.primary} />
          {msg ? <Animated.View style={{
            position: 'absolute', top: -4, right: -4, minWidth: 22, height: 22, paddingHorizontal: 5,
            borderRadius: radius.pill, backgroundColor: t.danger, borderWidth: 2, borderColor: '#FFFFFF',
            alignItems: 'center', justifyContent: 'center', transform: [{ scale: pop }],
          }}>
            {/* 一次只留一則（見 inbox.ts），數字永遠是 1；寫成數字而不是一個點，才是「未讀訊息」的樣子 */}
            <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800', includeFontPadding: false }}>1</Text>
          </Animated.View> : null}
        </View>
        {/* 頭像下方常駐一行字：只有頭像的話，沒人猜得出點下去是「跟ゆい聊天」（日檢那顆也是同一個教訓）。
            放在下面不放旁邊：放旁邊會往左伸進內容區，擋到卡片和列表的右半邊。
            只寫動作、不寫訊息內容——內容攤開會一直擋畫面，而且首頁卡和橫幅已經講過了 */}
        <View style={{
          height: 22, paddingHorizontal: 8, borderRadius: radius.pill, backgroundColor: t.surface, justifyContent: 'center',
          shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4,
        }}>
          <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: -0.3, color: msg ? t.primary : t.ink }}>
            {msg?.kind === 'quiz' ? 'ゆい的小考' : msg ? 'ゆい的訊息' : '問ゆい・聊天'}
          </Text>
        </View>

      </Pressable>
      <AskYuiSheet visible={sheet} onClose={() => setSheet(false)} navigate={navigate} top={top}
        onChat={() => onOpen(null)} />
    </View>
  );
}
