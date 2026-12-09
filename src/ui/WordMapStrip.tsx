import { View, Image, ScrollView } from 'react-native';
import { Pressable } from './Tap';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { T } from '.';
import { useTheme, space, radius, shadows } from '../theme';
import { topicPhotos } from './images';
import { wordMaps, isNewMap, type WordMap } from '../content/wordMaps';
import { useMember } from '../lib/member';
import { useData } from '../state/data';
import type { RootStack } from '../navigation';

const W = 116;
const H = 148;

/** 單字圖鑑的橫向照片磚，用在圖鑑頁底部。「會員精選」分頁用同一個 `WordMapTile` 排成兩欄 */
export function WordMapStrip({ exclude }: { exclude?: string }) {
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const member = useMember();
  // 免費的排前面：沒訂閱的人往右滑第一眼看到的是能點的
  const list = [...wordMaps].filter(m => m.id !== exclude)
    .sort((a, b) => (member ? 0 : Number(!!b.free) - Number(!!a.free)));
  return (
    // 左右抵掉面板的 padding，滑到底時照片貼齊螢幕邊緣，看得出還有下一張
    <ScrollView horizontal showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -space.xl }}
      contentContainerStyle={{ paddingHorizontal: space.xl, gap: space.md, paddingBottom: space.md }}>
      {list.map(m => (
        <WordMapTile key={m.id} map={m} w={W} h={H} locked={!member && !m.free}
          // 在圖鑑頁底部點下一張用 replace：一張一張翻下去的話，返回要按十幾次才回得到原本那頁
          onPress={() => exclude ? nav.replace('WordMap', { mapId: m.id }) : nav.push('WordMap', { mapId: m.id })} />
      ))}
    </ScrollView>
  );
}

/**
 * 一張圖鑑的照片磚。鎖住的照樣給看照片、掛一把鎖：
 * 會員專區藏起來的話，免費的人根本不知道有這東西，鎖反而是最便宜的「付費多了什麼」說明。
 */
export function WordMapTile({ map: m, w, h, locked, onPress }: {
  map: WordMap; w: number; h: number; locked: boolean; onPress: () => void;
}) {
  const t = useTheme();
  const learned = useData().progress.mapQuiz[m.id]?.ok.length ?? 0;
  return (
    <Pressable tapId={`單字圖鑑・${m.id}`} accessibilityRole="button"
      accessibilityLabel={`${m.title}${locked ? '（會員限定）' : ''}`} onPress={onPress}
      style={({ pressed }) => ({ ...shadows.sm, borderRadius: radius.lg, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ width: w, height: h, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: t.shell }}>
        {/* 鋪底的 Image 一定要給寬高（CLAUDE.md 版面陷阱） */}
        {topicPhotos[m.photo]
          ? <Image source={topicPhotos[m.photo]!} resizeMode="cover"
              style={{ position: 'absolute', top: 0, left: 0, width: w, height: h }} />
          : null}
        {/* 單層平光遮罩，不疊漸層 */}
        <View style={{ position: 'absolute', top: 0, left: 0, width: w, height: h,
          backgroundColor: locked ? 'rgba(20,16,18,0.58)' : 'rgba(20,16,18,0.38)' }} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: space.sm }}>
          {isNewMap(m)
            ? <View style={{ backgroundColor: t.gold, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
                <T variant="caption" color="#FFFFFF" style={{ fontWeight: '800' }}>新</T>
              </View>
            : <View />}
          {locked
            ? <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.22)',
                alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="lock-closed" size={13} color="#FFFFFF" />
              </View>
            : null}
        </View>
        <View style={{ position: 'absolute', left: space.md, right: space.md, bottom: space.md }}>
          <T variant="kana" color="rgba(255,255,255,0.8)" numberOfLines={1}>{m.ja}</T>
          <T variant="heading" color="#FFFFFF" numberOfLines={1} style={{ fontSize: 16, marginTop: 1 }}>{m.title}</T>
          {/* 學會數掛在磚上：滑過列表就看得到哪張還沒學完，這是截圖帶不走的東西 */}
          <T variant="caption" color="rgba(255,255,255,0.75)" style={{ marginTop: 2 }}>
            {learned ? `學會 ${learned} / ${m.words.length}` : `${m.words.length} 個詞`}
          </T>
          {learned ? (
            <View style={{ height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', marginTop: 5 }}>
              <View style={{ width: `${Math.min(1, learned / m.words.length) * 100}%`, height: 3, borderRadius: 2, backgroundColor: '#FFFFFF' }} />
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
