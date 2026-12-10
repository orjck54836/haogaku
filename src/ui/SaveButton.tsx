import { Text } from 'react-native';
import { Pressable } from './Tap';
import { Ionicons } from '@expo/vector-icons';
import { useData } from '../state/data';
import { useTheme } from '../theme';

export default function SaveButton({ ja, kana, zh, source, ctx, color, compact }: {
  ja: string; kana?: string; zh?: string; source: string; color?: string; compact?: boolean;
  /** 收藏當下的那一句，複習時還給他（見 data.tsx 的 Word.ctx） */
  ctx?: { ja: string; zh?: string };
}) {
  const t = useTheme();
  const { isSaved, toggleWord } = useData();
  const saved = isSaved(ja);
  const c = saved ? t.accent : color ?? t.sub;
  return (
    <Pressable tapId="收藏單字" accessibilityRole="button" accessibilityLabel={saved ? `取消收藏 ${ja}` : `收藏 ${ja}`} accessibilityState={{ selected: saved }}
      onPress={() => toggleWord({ ja, kana, zh, source, ...(ctx ? { ctx } : {}) })} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={18} color={c} />
      {compact ? null : <Text style={{ fontSize: 13, color: c, fontWeight: '600' }}>{saved ? '已收藏' : '收藏'}</Text>}
    </Pressable>
  );
}
