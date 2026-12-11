import { View } from 'react-native';
import { T } from './index';
import { useTheme, space, radius, fonts } from '../theme';

/**
 * 教學卡的說明文字和變化表（課程頁、單元內容頁共用）。
 *
 * - `**…**` 畫成粗體。手寫的文法課一直寫著 `**`，但卡片是純文字，畫面上看到的是兩顆星號
 * - `table`：變化規則一列一條。文法課原本把五條規則塞進一段 note，初級的人回饋「看不懂」；
 *   排成「規則 → 例子」的表，一眼就看得出哪個結尾變哪個
 */
export function RichNote({ text, center, color }: { text: string; center?: boolean; color?: string }) {
  const t = useTheme();
  const parts = text.split(/\*\*(.+?)\*\*/);
  return (
    <T variant="small" color={color ?? t.sub} style={{ lineHeight: 21, textAlign: center ? 'center' : 'left' }}>
      {parts.map((p, i) => (i % 2 ? <T key={i} variant="small" color={t.ink} style={{ fontWeight: '800' }}>{p}</T> : p))}
    </T>
  );
}

/** compact：單元內容頁的卡片左右各有一欄，表要讓出寬度給例子 */
export function NoteTable({ rows, compact }: { rows: [string, string][]; compact?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ alignSelf: 'stretch', backgroundColor: t.surface2, borderRadius: radius.lg, paddingHorizontal: space.md, paddingVertical: space.sm }}>
      {rows.map(([rule, ex], i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 7,
          borderTopWidth: i ? 1 : 0, borderTopColor: t.line }}>
          <T style={{ width: compact ? 84 : 136, fontWeight: '800', fontSize: compact ? 13 : 14 }} color={t.primary}>{rule}</T>
          <T style={{ flex: 1, fontFamily: fonts.serifMedium, fontSize: 15, lineHeight: 22 }} color={t.ink}>{ex}</T>
        </View>
      ))}
    </View>
  );
}
