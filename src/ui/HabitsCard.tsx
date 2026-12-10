import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T, Card, Divider } from '.';
import { useTheme, space, radius, fonts } from '../theme';
import { useData } from '../state/data';
import { habitLog, topHabits, trendOf, HABIT_LABEL } from '../lib/habits';

/**
 * 「你的老毛病」：會話分析累計下來最常卡的三類（見 lib/habits.ts）。
 *
 * 每一類講三件事：叫什麼、幾次、最近一次的正確說法。
 * 最後那句是重點——「助詞 6 次」只是個數字，「上次是『駅で待ちます』」才叫得回那一場。
 * 還不到 2 次的類別不列；整個沒有的話這張卡不出現（空的「老毛病」看起來像壞掉）。
 */
export default function HabitsCard({ style }: { style?: object }) {
  const t = useTheme();
  const d = useData();
  const habits = topHabits(habitLog(d.progress.habitLog, d.reports));
  if (!habits.length) return null;

  return (
    <Card style={style}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name="pulse-outline" size={16} color={t.primary} />
        <T variant="heading">你的老毛病</T>
      </View>
      <T variant="caption" color={t.sub} style={{ marginTop: 2, lineHeight: 18 }}>
        {'從你每一場會話分析累計的。ゆい聊天時也會特別幫你盯這幾個。'}
      </T>
      {habits.map((h, i) => {
        const trend = trendOf(h);
        const label = HABIT_LABEL[h.cat];
        return (
          <View key={h.cat}>
            <View style={{ marginVertical: space.md }}><Divider /></View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <View style={{ width: 26, height: 26, borderRadius: radius.pill, backgroundColor: i === 0 ? t.primary : t.surface2,
                alignItems: 'center', justifyContent: 'center' }}>
                <T style={{ fontWeight: '800', fontSize: 13 }} color={i === 0 ? '#FFFFFF' : t.sub}>{i + 1}</T>
              </View>
              <T variant="heading" style={{ flex: 1 }}>{label.name}</T>
              <T style={{ fontWeight: '800', fontSize: 16 }} color={t.primary}>{`${h.total} 次`}</T>
            </View>
            {label.tip ? <T variant="caption" color={t.sub} style={{ marginTop: 4, marginLeft: 34 }}>{label.tip}</T> : null}
            {h.ex ? (
              <View style={{ marginTop: 6, marginLeft: 34, flexDirection: 'row', gap: 4 }}>
                <T variant="caption" color={t.faint}>最近一次：</T>
                <T style={{ flex: 1, fontSize: 14, lineHeight: 20, fontFamily: fonts.serifMedium }} color={t.heading}>{h.ex}</T>
              </View>
            ) : null}
            {trend ? (
              <View style={{ marginTop: 6, marginLeft: 34, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name={trend.good ? 'trending-down' : 'alert-circle-outline'} size={14} color={trend.good ? t.success : t.warning} />
                <T variant="caption" color={trend.good ? t.success : t.warning}>{trend.text}</T>
              </View>
            ) : null}
          </View>
        );
      })}
    </Card>
  );
}
