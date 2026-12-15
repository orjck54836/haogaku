import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from './Tap';
import { T, Card } from './index';
import { useTheme, space, radius, fonts } from '../theme';
import { seasonFor, seasonHeadline, sekkiProgress, isHolidayEntry, nameSize, mdLabel, daysBetween } from '../content/season';
import { today } from '../lib/date';

const WEEK = ['日', '月', '火', '水', '木', '金', '土'];


export type FeatureItem = { kanji: string; label: string; onPress: () => void; badge?: string };

/**
 * 首頁的功能一覽，做成一張掛曆：上面是裝訂條和今天的日期、節令，下面八格是日曆格。
 *
 * 今日の日本原本是「今日精選」最底下的一張卡，大部分人捲不到；功能一覽在第一屏、每個人都會看。
 * 兩樣合在一起，日期就不必再佔一個區塊，而功能一覽也從「一排圖示」變成「今天這一頁」——
 * 每天打開長得都不一樣，這正是這八格原本缺的。
 *
 * 格子用細線隔開、漢字當成日期數字：真的日曆是格線撐出來的，八個圓鈕排在一起只是選單。
 * 星期日和祝日的日期是紅字，照日本實體日曆的慣例。
 */
export default function HomeCalendar({ features, onOpenSeason }: { features: FeatureItem[]; onOpenSeason: () => void }) {
  const t = useTheme();
  const day = today();
  const [y, m, d] = day.split('-').map(Number);
  const wd = new Date(y, m - 1, d).getDay();
  const s = seasonFor(day);
  const head = seasonHeadline(s);
  const e = head.entry;
  const special = head.date === day && e.kind !== 'sekki';
  const red = wd === 0 || s.today.some(x => isHolidayEntry(x.entry));
  const prog = sekkiProgress(s, day);
  // 節氣半個月才換，光看它這一頁會連續十幾天長一樣；最近的節日倒數是每天會變的那一行
  const nextEvent = s.upcoming.find(x => x.entry.kind !== 'sekki');
  // 暖灰的線：冷灰的 surface2 畫格線像表單，暖一點才像紙
  const line = t.line;
  const rows = [features.slice(0, 4), features.slice(4, 8)];

  return (
    <Card style={{ padding: 0 }}>
      {/* 裝訂條：卡片不能 overflow hidden（iOS 的陰影會一起被切掉），圓角直接下在這條上 */}
      {/* 深酒紅不用黑：黑不在皓學的品牌色裡（酒紅、米白、金），裝訂環和年份用金 */}
      <View style={{ backgroundColor: t.shell, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
        height: 34, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg }}>
        {/* 裝訂環凸出卡片上緣：只放兩個圓點的話看起來像視窗按鈕，不像掛曆 */}
        {['26%', '74%'].map(x => (
          <View key={x} style={{ position: 'absolute', left: x as `${number}%`, top: -8, marginLeft: -4, width: 8, height: 20,
            borderRadius: radius.pill, backgroundColor: t.gold, borderWidth: 2, borderColor: t.surface }} />
        ))}
        {/* 和暦一起印：日本的掛曆幾乎都這樣印，也是一個每天看得到的詞 */}
        <T style={{ flex: 1, fontSize: 14, lineHeight: 18, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.3 }}>{`${m}月`}</T>
        <T style={{ fontSize: 11, lineHeight: 14, fontWeight: '700', color: t.gold }}>{`${y}・令和${y - 2018}年`}</T>
      </View>

      {/* 今天這一頁：大日期＋今天的節日或現在的節氣。點了進今日の日本 */}
      <Pressable tapId="今日の日本" accessibilityRole="button" accessibilityLabel={`今日の日本：${e.name}`} onPress={onOpenSeason}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: space.md,
          paddingHorizontal: space.lg, opacity: pressed ? 0.6 : 1 })}>
        <View style={{ width: 64, alignItems: 'center' }}>
          {/* 大字一定要一起給 lineHeight，不然會被 variant 的行高切掉 */}
          <T style={{ fontSize: 48, lineHeight: 54, fontWeight: '800', letterSpacing: -1.5, color: red ? t.primary : t.ink }}>{String(d)}</T>
          <T style={{ fontSize: 12, lineHeight: 15, fontWeight: '700', color: red ? t.primary : t.sub }}>{`${WEEK[wd]}曜日`}</T>
        </View>
        <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: line, marginHorizontal: space.md }} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <T variant="caption" color={special ? t.primary : t.sub} style={{ flex: 1, fontWeight: '700' }}>
              {special ? '今天是' : prog ? `節氣・第 ${prog.n} 天` : '節氣'}
            </T>
            <Ionicons name="chevron-forward" size={15} color={t.faint} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
            <T style={{ fontSize: nameSize(e.name, 24), lineHeight: 32, fontFamily: fonts.serifRegular, flexShrink: 1 }}
              color={t.heading} numberOfLines={1}>{e.name}</T>
            {e.kana !== e.name ? <T style={{ fontSize: 12, fontFamily: fonts.serifRegular, flexShrink: 1 }}
              color={t.primary} numberOfLines={1}>{e.kana}</T> : null}
          </View>
          <T variant="caption" color={t.ink} style={{ fontWeight: '600' }} numberOfLines={1}>{e.zh}</T>
          {prog ? (
            // 一格一天：比連續的進度條更像在翻日曆，也看得出還剩幾天
            <View style={{ flexDirection: 'row', gap: 2, marginTop: 6 }}>
              {Array.from({ length: prog.total }, (_, i) => (
                <View key={i} style={{ flex: 1, height: 4, borderRadius: radius.pill,
                  backgroundColor: i < prog.n ? t.primary : t.surface2 }} />
              ))}
            </View>
          ) : null}
        </View>
      </Pressable>

      {/* 日曆格：上、中、下三條橫線，格與格之間一條直線 */}
      {rows.map((row, ri) => (
        <View key={ri} style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: line }}>
          {row.map((f, ci) => <FeatureCell key={f.label} {...f} first={ci === 0} />)}
        </View>
      ))}

      {/* 掛曆底下的小字註記：下一個節氣和最近的節日 */}
      <Pressable tapId="今日の日本・接下來" accessibilityRole="button" accessibilityLabel="看接下來的節令" onPress={onOpenSeason}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm, borderTopWidth: 1, borderColor: line,
          paddingVertical: space.sm + 2, paddingHorizontal: space.lg, opacity: pressed ? 0.6 : 1 })}>
        <Ionicons name="calendar-outline" size={13} color={t.sub} />
        <T variant="caption" color={t.sub} style={{ flex: 1 }} numberOfLines={1}>
          {[
            prog ? `${prog.next.entry.name} ${mdLabel(prog.next.date)}（${daysBetween(day, prog.next.date)} 天後）` : null,
            nextEvent ? `${nextEvent.entry.name} ${mdLabel(nextEvent.date)}` : null,
          ].filter(Boolean).join('・')}
        </T>
      </Pressable>
    </Card>
  );
}

/**
 * 一格照日本掛曆的日期格排：明體大字放在日期數字的位置，底下一行標籤。
 *
 * **八格長得一模一樣**，字一律深酒紅（和裝訂條同色）、不墊色：試過淡色圓底（八色、酒紅金交錯）、有事的格子換字色、
 * 籤沒抽時金環圈字，每一種都讓某幾格跳出來，整張看起來就不齊。
 * 「今天有事」只用右上角的小章講（待複習數、日檢「新」、籤「抽」），章的樣式也八格共用。
 */
function FeatureCell({ kanji, label, onPress, badge, first }: FeatureItem & { first: boolean }) {
  const t = useTheme();
  return (
    <Pressable tapId={`首頁功能｜${label}`} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ flex: 1, alignItems: 'center', paddingTop: space.lg, paddingBottom: space.md,
        borderLeftWidth: first ? 0 : 1, borderColor: t.line, backgroundColor: pressed ? t.surface2 : 'transparent' })}>
      <Text style={{ fontFamily: fonts.serif, fontSize: 28, lineHeight: 38, color: t.shell, includeFontPadding: false }}>{kanji}</Text>
      {badge ? (
        <View style={{ position: 'absolute', top: 7, right: 7, minWidth: 18, height: 18, paddingHorizontal: 4,
          borderRadius: radius.pill, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>{badge}</Text>
        </View>
      ) : null}
      <Text style={{ marginTop: 4, fontSize: 11, fontWeight: '600', color: t.sub, letterSpacing: 0.3 }}
        numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}
