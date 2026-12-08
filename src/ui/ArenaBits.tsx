import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius } from '../theme';
import { Badge, badgeKind, badgeActive, BADGE_LABEL } from '../content/arenaRules';

/** 排名賽的賽季徽章 */
/**
 * 賽季徽章：金銀銅三種，只在拿到的下一季掛著（badgeActive）。
 * 小的只放獎牌圖示和「金／銀／銅」一個字：排在名字旁邊要擠得下。
 */
export function BadgeChip({ badge, big }: { badge: Badge; big?: boolean }) {
  const kind = badgeKind(badge.place);
  const color = { gold: '#C9952B', silver: '#8E959C', bronze: '#A8693A' }[kind];
  const h = big ? 26 : 18;
  return (
    <View accessibilityLabel={`第 ${badge.season} 季${BADGE_LABEL[kind]}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 2, height: h, paddingHorizontal: big ? 9 : 5,
        borderRadius: radius.pill, backgroundColor: color }}>
      <Ionicons name="medal" size={big ? 14 : 10} color="#FFFFFF" />
      <Text style={{ color: '#FFFFFF', fontSize: big ? 12 : 10, fontWeight: '800' }}>
        {big ? `第 ${badge.season} 季${BADGE_LABEL[kind]}` : BADGE_LABEL[kind].slice(0, 1)}
      </Text>
    </View>
  );
}

/** 現在還有效的那一枚（只會有一枚：效期只有上一季的） */
export function activeBadge(badges: Badge[] | undefined, now = Date.now()): Badge | null {
  return (badges ?? []).find(b => badgeActive(b, now)) ?? null;
}
