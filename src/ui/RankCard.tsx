import { View, useWindowDimensions } from 'react-native';
import { Pressable } from './Tap';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { T, ProgressBar, Card } from './index';
import type { RootStack } from '../navigation';
import { RankSeal } from './RankSeal';
import { useTheme, space, fonts, radius } from '../theme';
import Glow from './Glow';
import { rankState, ranks } from '../lib/rank';

/**
 * 段位卡。
 *
 * 總 XP 本來只是「我的」分頁裡四格小數字之一，看不出來有什麼用。
 * 換成段位之後，同一個數字變成「還差 120 XP 升 Lv.4」——
 * 有下一個目標，才會想再上一堂。
 *
 * 段位名用明體（它是日文），Lv. 數字用系統字重字重，和全 app 的規則一致。
 */

/**
 * 一行式：首頁白面板裡那條。深色背景上用 onDark。
 *
 * 整條可以點，進去看全部十段——「Lv.1 癸」會讓人想知道後面還有什麼，
 * 但這條只講得出下一段差幾 XP。右邊補一個 chevron，不然看不出來能點。
 */
export function RankRow({ xp, onDark }: { xp: number; onDark?: boolean }) {
  const t = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const r = rankState(xp);
  const fg = onDark ? '#FFFFFF' : t.ink;
  const sub = onDark ? 'rgba(255,255,255,0.7)' : t.sub;
  return (
    <Pressable tapId="段位卡" accessibilityRole="button" accessibilityLabel={`段位 Lv.${r.rank.n} ${r.rank.name}，查看所有段位`}
      onPress={() => nav.navigate('Ranks')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, opacity: pressed ? 0.7 : 1 })}>
      <RankSeal n={r.rank.n} kanji={r.rank.kanji} size={44} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <T style={{ fontSize: 15, fontWeight: '800', letterSpacing: -0.3 }} color={fg}>Lv.{r.rank.n}</T>
          <T style={{ fontSize: 16, fontFamily: fonts.serifMedium }} color={fg}>{r.rank.name}</T>
        </View>
        {/* 只有段位名的話「Lv.3 辛」說不出是什麼程度；補一句搞得定的場面當量尺 */}
        <T variant="caption" color={sub} numberOfLines={1} style={{ marginTop: 1 }}>{r.rank.scene}</T>
        <View style={{ marginTop: 6 }}>
          <ProgressBar value={r.pct} height={6}
            color={onDark ? '#FFFFFF' : t.primary} track={onDark ? 'rgba(255,255,255,0.25)' : t.surface2} />
        </View>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <T variant="caption" color={sub}>{xp} XP</T>
        <T variant="caption" color={sub} style={{ marginTop: 1 }}>
          {r.next ? `還差 ${r.toNext} XP` : '已滿級'}
        </T>
      </View>
      <Ionicons name="chevron-forward" size={16} color={sub} />
    </Pressable>
  );
}

/** 「我的」分頁上面那張大的：段位、說明、下一段是什麼 */
export function RankCard({ xp }: { xp: number }) {
  const t = useTheme();
  const r = rankState(xp);
  return (
    <Card tone="soft">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
        <RankSeal n={r.rank.n} kanji={r.rank.kanji} size={58} />
        <View style={{ flex: 1 }}>
          <T variant="caption" color={t.faint}>LV.{r.rank.n} / {ranks.length}</T>
          <T style={{ fontSize: 22, fontFamily: fonts.serif, marginTop: 1 }} color={t.heading}>{r.rank.name}</T>
          <T variant="caption" color={t.sub} style={{ marginTop: 2 }} numberOfLines={1}>{r.rank.scene}</T>
        </View>
      </View>

      <View style={{ marginTop: space.lg }}>
        <ProgressBar value={r.pct} height={8} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
          <T variant="caption" color={t.sub}>{xp} XP</T>
          {r.next
            ? <T variant="caption" color={t.sub}>
                還差 {r.toNext} XP → Lv.{r.next.n} {r.next.name}
              </T>
            : <T variant="caption" color={t.gold} style={{ fontWeight: '700' }}>最高段位</T>}
        </View>
      </View>
    </Card>
  );
}

/**
 * 首頁頂列下方那一小條：左半段位（章、段位、進度、還差多少），右半日語程度（CEFR）。
 *
 * 段位原本只在「我的」看得到，而 XP 是每堂課都在漲的東西——
 * 看不到它在哪，升段就只是課程完成頁閃一下的事。頂列正下方是每次開 App 第一眼的位置。
 *
 * 不塞進 TopBar：頂列已經有字標和方案鈕，SE 寬度下只放得進一顆章，
 * 段位名和「還差多少」都得砍掉，剩一顆章看不出是什麼。拉出來單獨一條才寫得下一整句。
 * 刻意做薄（章 28pt、一行字）：它是狀態列不是卡片，不該和下面的ゆい訊息、
 * 酒紅大卡搶第一屏。只給深色殼用，所以底是半透明白、字是白的。
 *
 * **程度測驗併在右半**（2026-12-20 使用者要求）：原本首頁有一張淡金提示卡＋一張墨色測驗卡，
 * 兩張都在白面板裡和功能一覽搶位置。XP 是「練了多久」、CEFR 是「實力多少」，排行榜上兩個本來就掛在一起，
 * 放同一條才對得上；也讓首頁少一整塊。左右各自一個點擊區，去的地方不一樣（段位表／測驗）。
 * 沒測的人右半是金色「測程度」加呼吸金光——提示卡拿掉之後，這是首頁唯一提醒他去測的地方。
 */
export function RankStrip({ xp, cefr, onPlacement }: {
  xp: number;
  /** 程度測驗的結果，沒測過是 undefined */
  cefr?: string;
  onPlacement: () => void;
}) {
  const t = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const { width } = useWindowDimensions();
  const r = rankState(xp);
  // SE（320pt）扣掉左右邊距只剩 272，右半再佔掉一段，「還差 120 XP」整句放進去進度條會被擠到看不見
  const narrow = width < 360;
  const toNext = r.next ? (narrow ? `差 ${r.toNext}` : `還差 ${r.toNext} XP`) : '已滿級';
  return (
    <View style={{
      flexDirection: 'row', alignItems: 'center', borderRadius: 999,
      backgroundColor: 'rgba(255,255,255,0.08)',
    }}>
      <Pressable tapId="段位條" accessibilityRole="button"
        accessibilityLabel={`段位 Lv.${r.rank.n} ${r.rank.name}，${r.next ? `還差 ${r.toNext} XP 升級` : '已滿級'}，查看所有段位`}
        onPress={() => nav.navigate('Ranks')}
        style={({ pressed }) => ({
          flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm,
          paddingVertical: 6, paddingLeft: 6, paddingRight: space.sm, opacity: pressed ? 0.7 : 1,
        })}>
        <RankSeal n={r.rank.n} kanji={r.rank.kanji} size={28} />
        <T style={{ fontSize: 13, fontWeight: '800', letterSpacing: -0.3 }} color="#FFFFFF">Lv.{r.rank.n}</T>
        <T style={{ fontSize: 14, fontFamily: fonts.serifMedium }} color="#FFFFFF">{r.rank.name}</T>
        <View style={{ flex: 1, marginHorizontal: 4 }}>
          <ProgressBar value={r.pct} height={5} color="#FFFFFF" track="rgba(255,255,255,0.2)" />
        </View>
        <T style={{ fontSize: 12, fontWeight: '600' }} color="rgba(255,255,255,0.72)" numberOfLines={1}>{toNext}</T>
      </Pressable>
      {/* 分隔線：兩半是兩顆按鈕，看起來要像兩格，不然會以為整條都去段位表 */}
      <View style={{ width: 1, height: 20, backgroundColor: 'rgba(255,255,255,0.18)' }} />
      <Pressable tapId="段位條｜程度" accessibilityRole="button"
        accessibilityLabel={cefr ? `日語程度 ${cefr}，查看程度測驗` : '日語程度未測，開始程度測驗'}
        onPress={onPlacement}
        style={({ pressed }) => ({ paddingVertical: 6, paddingLeft: space.sm, paddingRight: 6, opacity: pressed ? 0.7 : 1 })}>
        {cefr ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, paddingLeft: 2, paddingRight: 4 }}>
            <T style={{ fontSize: 11, fontWeight: '600' }} color="rgba(255,255,255,0.6)">程度</T>
            <View style={{ paddingHorizontal: 8, height: 22, borderRadius: radius.pill, justifyContent: 'center',
              backgroundColor: 'rgba(217,164,65,0.22)' }}>
              <T style={{ fontSize: 13, fontWeight: '800', letterSpacing: -0.2 }} color={t.gold}>{cefr}</T>
            </View>
          </View>
        ) : (
          <Glow on radius={radius.pill} spread={3}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 28, paddingHorizontal: 10,
              borderRadius: radius.pill, backgroundColor: t.gold }}>
              <Ionicons name="speedometer" size={13} color="#231A08" />
              <T style={{ fontSize: 12, fontWeight: '800', letterSpacing: -0.2 }} color="#231A08">測程度</T>
            </View>
          </Glow>
        )}
      </Pressable>
    </View>
  );
}
