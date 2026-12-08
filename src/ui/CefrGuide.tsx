import { useState } from 'react';
import { View } from 'react-native';
import { Pressable } from './Tap';
import { Ionicons } from '@expo/vector-icons';
import { T } from '.';
import { useTheme, space, radius } from '../theme';
import { CEFR_FLOOR, cefrRange, Cefr } from '../lib/placement';

/**
 * 六級各差在哪的說明。
 *
 * 只給一個「B1」使用者不知道那代表什麼，也不知道往上一級會變怎樣，
 * 所以每一級都寫：詞彙量區間、日檢對照、做得到的事、和下一級的差別。
 *
 * 手風琴式：六級全攤開太長，結果頁會把「建議切換程度」擠到很下面。
 * 預設打開自己那一級和上一級（「我在哪」和「下一步在哪」），其他點了才開。
 */
export default function CefrGuide({ current }: { current?: Cefr }) {
  const t = useTheme();
  const i = current ? CEFR_FLOOR.findIndex(f => f.cefr === current) : -1;
  const [open, setOpen] = useState<Set<number>>(() => new Set(i >= 0 ? [i, i + 1] : []));
  const toggle = (k: number) => setOpen(s => {
    const n = new Set(s);
    if (n.has(k)) n.delete(k); else n.add(k);
    return n;
  });

  return (
    <View style={{ gap: space.sm }}>
      {CEFR_FLOOR.map((f, k) => {
        const me = k === i;
        const on = open.has(k);
        return (
          <Pressable key={f.cefr} tapId="程度說明｜展開" accessibilityRole="button"
            accessibilityLabel={`${f.cefr} 說明`} onPress={() => toggle(k)}
            style={({ pressed }) => ({
              backgroundColor: me ? t.primarySoft : t.surface, borderRadius: radius.lg, padding: space.lg,
              borderWidth: me ? 1.5 : 1, borderColor: me ? t.primary : t.line, opacity: pressed ? 0.85 : 1,
            })}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View style={{ width: 44, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
                backgroundColor: me ? t.primary : t.surface2 }}>
                <T style={{ fontSize: 15, fontWeight: '800' }} color={me ? '#FFFFFF' : t.ink}>{f.cefr}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T variant="heading" numberOfLines={1}>{me ? `${f.name} · 你在這裡` : f.name}</T>
                <T variant="caption" color={t.sub} style={{ marginTop: 1 }}>{`${cefrRange(k)} · 日檢 ${f.jlpt}`}</T>
              </View>
              <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={16} color={t.faint} />
            </View>
            {on ? (
              <View style={{ marginTop: space.md, gap: 6 }}>
                <T variant="small" color={t.sub} style={{ marginBottom: 2 }}>{f.desc}</T>
                {f.can.map(c => (
                  <View key={c} style={{ flexDirection: 'row', gap: space.sm }}>
                    <Ionicons name="checkmark" size={15} color={t.success} style={{ marginTop: 2 }} />
                    <T variant="small" color={t.ink} style={{ flex: 1 }}>{c}</T>
                  </View>
                ))}
                <View style={{ marginTop: space.xs, padding: space.md, borderRadius: radius.md, backgroundColor: t.surface2 }}>
                  <T variant="caption" color={t.sub}>{f.vsPrev}</T>
                </View>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}
