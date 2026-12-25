import { useState } from 'react';
import { View, Text, Modal, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from './Tap';
import { T } from '.';
import PhotoBlock from './PhotoBlock';
import { topicPhotos } from './images';
import { useTheme, space, radius, fonts } from '../theme';
import { EAT_AREAS, areaByCode } from '../content/eats';

/**
 * 日本美食的地區選擇。刻意不做成和菜系、篩選一樣的膠囊（2026-12-20 使用者要求）：
 * 地區不是「篩選條件之一」，是「我現在在哪裡找」，換了整份清單都換掉。
 * 所以做成頁首的大卡（地名大字、日文地名），點了開依城市分組的選單；
 * 23 個地區排成一條橫向膠囊的話，大阪、京都要滑好幾下才看得到，旅客常常以為只有東京。
 */
export default function AreaPicker({ area, onPick }: { area: string | null; onPick: (code: string) => void }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const a = area ? areaByCode(area) : undefined;

  // 依城市分組，順序照 EAT_AREAS 第一次出現（東京在前）
  const groups: { city: string; items: typeof EAT_AREAS }[] = [];
  for (const x of EAT_AREAS) {
    const g = groups.find(y => y.city === x.city);
    if (g) g.items.push(x); else groups.push({ city: x.city, items: [x] });
  }

  return (
    <>
      <Pressable tapId="美食・換地區" accessibilityRole="button" accessibilityLabel={`現在看${a?.zh ?? ''}，換地區`} onPress={() => setOpen(true)}
        style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
        <PhotoBlock photo={topicPhotos.directions!} tint={t.ink} opacity={0.6} radius={radius.lg}
          style={{ padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="location" size={13} color={t.gold} />
              <T variant="caption" color="rgba(255,255,255,0.7)">{a ? `在${a.city}找店` : '選一個地區'}</T>
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit
              style={{ marginTop: 4, fontSize: 28, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.5 }}>{a?.zh ?? '—'}</Text>
            {a ? <Text style={{ marginTop: 2, fontFamily: fonts.serifRegular, fontSize: 14, color: 'rgba(255,255,255,0.75)' }}>{a.ja}</Text> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFFFFF', borderRadius: radius.pill,
            paddingHorizontal: 14, paddingVertical: 9 }}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: t.ink }}>換地區</Text>
            <Ionicons name="chevron-down" size={15} color={t.ink} />
          </View>
        </PhotoBlock>
      </Pressable>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['bottom']}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xl, paddingTop: space.xl, paddingBottom: space.md }}>
            <T variant="title" style={{ flex: 1, letterSpacing: -0.3 }}>想在哪裡吃？</T>
            <Pressable tapId="美食・地區關閉" accessibilityRole="button" accessibilityLabel="關閉" onPress={() => setOpen(false)} hitSlop={10}>
              <Ionicons name="close" size={24} color={t.ink} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: space.xl, gap: space.lg }}>
            {groups.map(g => (
              <View key={g.city} style={{ gap: space.sm }}>
                <T variant="caption" color={t.sub} style={{ fontWeight: '800' }}>{g.city}</T>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                  {g.items.map(x => {
                    const on = x.code === area;
                    return (
                      <Pressable key={x.code} tapId="美食・地區" accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={x.zh}
                        onPress={() => { onPick(x.code); setOpen(false); }}
                        style={({ pressed }) => ({ width: '48.5%', borderRadius: radius.lg, padding: space.md,
                          backgroundColor: on ? t.primary : t.surface2, opacity: pressed ? 0.85 : 1 })}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Text numberOfLines={1} style={{ flex: 1, fontSize: 16, fontWeight: '800', color: on ? '#FFFFFF' : t.ink, letterSpacing: -0.3 }}>{x.zh}</Text>
                          {on ? <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" /> : null}
                        </View>
                        <Text style={{ marginTop: 2, fontFamily: fonts.serifRegular, fontSize: 13, color: on ? 'rgba(255,255,255,0.8)' : t.sub }}>{x.ja}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
