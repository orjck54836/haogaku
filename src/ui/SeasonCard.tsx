import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T, Card } from './index';
import CalendarLeaf from './CalendarLeaf';
import { useTheme, space, radius, fonts } from '../theme';
import { seasonFor, seasonHeadline, sekkiProgress, isHolidayEntry, nameSize, mdLabel, daysBetween } from '../content/season';
import { today } from '../lib/date';

/**
 * 首頁「今日精選」的第三張：左邊一張今天的日曆頁，右邊是今天的節日，沒有就講現在的節氣，
 * 底下一條「這個節氣走到第幾天」。
 *
 * 版面刻意不跟流行語卡一樣（標籤＋明體大字＋圓形箭頭）：兩張上下疊著，長得一樣就看不出是兩件事。
 * 日曆頁和進度條是「日期」的形狀，一眼就知道這張在講今天是什麼日子。
 * 白卡不上色：首頁的飽和色已經給了「下一站」那張酒紅（theme 原則 4）。
 */
export default function SeasonCard({ onPress }: { onPress: () => void }) {
  const t = useTheme();
  const day = today();
  const s = seasonFor(day);
  const head = seasonHeadline(s);
  const e = head.entry;
  const special = head.date === day && e.kind !== 'sekki';
  const prog = sekkiProgress(s, day);
  // 節氣半個月才換一次，光靠它這張卡會連續十幾天長一樣；最近的節日倒數是每天會變的那一行
  const nextEvent = s.upcoming.find(d => d.entry.kind !== 'sekki');
  return (
    <Card tapId="今日の日本" onPress={onPress} accessibilityLabel={`今日の日本：${e.name}`} style={{ marginTop: space.md }}>
      <View style={{ flexDirection: 'row', gap: space.lg }}>
        <CalendarLeaf date={day} holiday={s.today.some(d => isHolidayEntry(d.entry))} />
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <T variant="caption" color={special ? t.primary : t.sub} style={{ flex: 1, fontWeight: '700' }}>
              {special ? '今天是' : prog ? `節氣・第 ${prog.n} 天` : '節氣'}
            </T>
            <Ionicons name="chevron-forward" size={16} color={t.faint} />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.sm, marginTop: 2 }}>
            <T style={{ fontSize: nameSize(e.name, 28), lineHeight: 38, fontFamily: fonts.serifRegular }} color={t.heading} numberOfLines={1}>{e.name}</T>
            {e.kana !== e.name ? <T style={{ fontSize: 13, fontFamily: fonts.serifRegular }} color={t.primary} numberOfLines={1}>{e.kana}</T> : null}
          </View>
          <T variant="small" color={t.ink} style={{ fontWeight: '600', marginTop: 2 }} numberOfLines={2}>{e.zh}</T>
        </View>
      </View>

      {prog ? (
        <View style={{ marginTop: space.lg }}>
          {/* 一格一天：比一條連續的進度條更像在翻日曆，也看得出還剩幾天 */}
          <View style={{ flexDirection: 'row', gap: 3 }}>
            {Array.from({ length: prog.total }, (_, i) => (
              <View key={i} style={{ flex: 1, height: 6, borderRadius: radius.pill,
                backgroundColor: i < prog.n ? t.primary : t.surface2 }} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
            <T variant="caption" color={t.faint}>{`${mdLabel(s.sekki.date)} ${s.sekki.entry.name}`}</T>
            <T variant="caption" color={t.faint}>{`${prog.next.entry.name} ${mdLabel(prog.next.date)}・還有 ${daysBetween(day, prog.next.date)} 天`}</T>
          </View>
        </View>
      ) : null}

      {nextEvent ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.md,
          backgroundColor: t.surface2, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: space.md }}>
          <Ionicons name="calendar-outline" size={14} color={isHolidayEntry(nextEvent.entry) ? t.primary : t.sub} />
          <T variant="caption" color={t.sub} style={{ flex: 1 }} numberOfLines={1}>
            {`接下來：${nextEvent.entry.name}・${mdLabel(nextEvent.date)}（還有 ${daysBetween(day, nextEvent.date)} 天）`}
          </T>
        </View>
      ) : null}
    </Card>
  );
}
