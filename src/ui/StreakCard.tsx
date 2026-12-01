import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStack } from '../navigation';
import { View, Text } from 'react-native';
import { Pressable } from './Tap';
import { Ionicons } from '@expo/vector-icons';
import { T, Pill } from '.';
import { useTheme, space, radius, shadows } from '../theme';
import { useData } from '../state/data';
import { today, addDays } from '../lib/date';
import { weekCells, nextMilestone, MILESTONES, FREEZE_EVERY } from '../lib/streak';
import { CHECKIN_SEVENTH_XP } from '../lib/rank';

/**
 * 「我的」頁的「連續學習＋簽到」卡（原本在首頁，2026-11-24 搬過來，首頁改放日檢浮動按鈕）。
 *
 * 給的是**明天回來的理由**：週曆上今天那格還空著、再幾天到下一個里程碑、手上有幾張保護卡。
 * 簽到放在同一張卡上而不是另開一塊：兩件事都是「今天的我」，拆開只是多一個區塊要滑過。
 *
 * 底用米色卡，不用飽和色——那塊已經是酒紅大卡的（theme.ts 規則 4）。
 * 但格子和標籤用**酒紅圓角方形**：和課程完成頁的成績標籤、單元進度條同一套語言，
 * 讓「我今天練了」在首頁和完成頁長得一樣。圓角方形是這類「戰績」專用，狀態 Pill 照舊是膠囊。
 */
export default function StreakCard() {
  const t = useTheme();
  const d = useData();
  const p = d.progress;
  const streak = d.streak();
  const td = today();
  const learnedToday = p.lastDay === td;
  const cells = weekCells(p, td);
  const next = nextMilestone(streak);
  const hit = learnedToday && MILESTONES.includes(streak);
  // 保護卡剛補過昨天、今天還沒練：要讓他知道紀錄是被救回來的，不然會以為自己沒斷過
  const savedByFreeze = !learnedToday && p.frozenDays.includes(addDays(-1)) && streak > 0;
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const draw = d.checkedInToday ? p.omikuji : null;

  const status = hit ? `連續 ${streak} 天達成！`
    : savedByFreeze ? '保護卡幫你補上了沒練的那天，今天練一堂就接下去'
    : learnedToday ? (next ? `今天練過了，再 ${next - streak} 天到 ${next} 天` : '今天練過了')
    : streak > 0 ? `今天還沒練，上一堂課或複習單字就接到第 ${streak + 1} 天`
    : '完成一堂課，開始新的連續紀錄';

  // 第 7 次必中大吉，事先寫出來才有「明天再來」的理由
  const sure = !d.checkedInToday && (p.checkins + 1) % 7 === 0;
  const toSeventh = 7 - (p.checkins % 7);

  return (
    <View style={{ backgroundColor: t.surface, ...shadows.md, borderRadius: radius.xl, padding: space.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
          backgroundColor: streak > 0 ? t.primary : t.surface2 }}>
          <Ionicons name="flame" size={22} color={streak > 0 ? '#FFFFFF' : t.faint} />
        </View>
        <View style={{ flex: 1 }}>
          <T variant="eyebrow" color={t.primary} style={{ letterSpacing: 1 }}>連續學習</T>
          <T variant="title" color={t.heading} numberOfLines={1}>{streak} 天</T>
        </View>
        {/* 簽到＝抽籤，抽的動作在籤的頁面：搖籤筒那一下是整件事的樂趣，不能在這裡一按就結束 */}
        {draw
          ? <Pressable tapId="看今天的籤" accessibilityRole="button" accessibilityLabel={`今天抽到${draw.luck}，查看籤帳`}
              onPress={() => nav.navigate('Omikuji')} style={{ alignItems: 'flex-end' }}>
              <Pill square label={`${draw.luck} +${draw.xp}`} color={draw.luck === '大吉' ? '#231A08' : t.onPrimary}
                bg={draw.luck === '大吉' ? t.gold : t.primary} />
              <T variant="caption" color={t.faint} style={{ marginTop: 4 }}>累計第 {p.checkins} 天</T>
            </Pressable>
          : <Pressable tapId="簽到" accessibilityRole="button" accessibilityLabel="簽到抽籤"
              onPress={() => nav.navigate('Omikuji')}
              style={({ pressed }) => ({ backgroundColor: sure ? t.gold : t.primary, borderRadius: radius.sm,
                paddingVertical: 10, paddingHorizontal: 16, opacity: pressed ? 0.8 : 1, alignItems: 'center' })}>
              <Text style={{ color: sure ? '#231A08' : '#FFFFFF', fontWeight: '800', fontSize: 14 }}>
                {sure ? '必中大吉' : '簽到抽籤'}
              </Text>
            </Pressable>}
      </View>

      {/* 本週一到日 */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: space.lg }}>
        {cells.map(c => {
          const look = {
            done: { bg: t.primary, icon: 'flame' as const, fg: '#FFFFFF', border: 'transparent' },
            frozen: { bg: t.primarySoft, icon: 'snow' as const, fg: t.primary, border: 'transparent' },
            today: { bg: t.surface2, icon: null, fg: t.primary, border: t.primary },
            missed: { bg: t.surface2, icon: null, fg: t.faint, border: 'transparent' },
            future: { bg: t.surface2, icon: null, fg: t.faint, border: 'transparent' },
          }[c.state];
          return (
            <View key={c.day} style={{ alignItems: 'center', gap: 6 }}>
              <View style={{ width: 36, height: 36, borderRadius: radius.sm, backgroundColor: look.bg,
                borderWidth: look.border === 'transparent' ? 0 : 2, borderColor: look.border,
                alignItems: 'center', justifyContent: 'center' }}>
                {look.icon ? <Ionicons name={look.icon} size={16} color={look.fg} /> : null}
              </View>
              <Text style={{ fontSize: 12, fontWeight: c.day === td ? '800' : '500', color: c.day === td ? t.ink : t.sub }}>
                {c.label}
              </Text>
            </View>
          );
        })}
      </View>

      <T variant="small" color={hit ? t.primary : t.ink} style={{ marginTop: space.lg, fontWeight: hit ? '800' : '600' }}>
        {status}
      </T>

      {/* Pill 要包一層 row，不然會被拉成整行寬 */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md }}>
        <Pill square icon="snow" label={`保護卡 ×${p.freezes}`} color={t.onPrimary} bg={t.primary} />
        <Pill square icon="calendar" label={toSeventh === 7 && d.checkedInToday ? `第 7 次大吉 +${CHECKIN_SEVENTH_XP} 拿到了` : `再簽 ${toSeventh} 次必中大吉`}
          color={t.primary} bg={t.primarySoft} />
      </View>
      <T variant="caption" color={t.faint} style={{ marginTop: space.sm }}>
        {`每連續 ${FREEZE_EVERY} 天送一張保護卡，漏掉一天會自動用掉，紀錄不會斷。`}
      </T>
    </View>
  );
}
