import { useEffect } from 'react';
import { View, Text, ScrollView, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, T, Card, SectionTitle } from '../ui';
import { Pressable } from '../ui/Tap';
import PhotoBlock from '../ui/PhotoBlock';
import { topicPhotos, photoFor } from '../ui/images';
import { useTheme, space, radius, fonts } from '../theme';
import { topicById } from '../content/topics';
import { topicProgress } from '../content/curriculum';
import { useData } from '../state/data';
import { track } from '../lib/analytics';
import type { StackProps } from '../navigation';

/**
 * 「在日本」總入口：日本才有的資訊＋看得懂、說得出口。
 *
 * 收進來的服務要過四關（CLAUDE.md「在日本」）：旅客在日本真的會用到、看懂它需要日文、
 * 我們加得上「怎麼讀／怎麼說／怎麼做」那一層、有條款允許的資料來源。只是同一份資料換個畫面的不收——
 * 那樣每一項都會輸給專門的 App。
 *
 * 版面由上到下：
 * **這頁不放地區**（2026-12-20 使用者決定）：要換地區到該工具裡面換。地區照樣存成共用的一份（lib/japanArea.ts），
 * 所以在美食換過大阪，之後的警報、電車打開也是大阪，不必每個工具重選。
 *
 * 1. 工具：只放做好的，不放「即將推出」的空格——放了等於告訴他這頁還沒做完。
 * 2. 開口前先看一下：到了那個地方要開口的現成課程。只有一個工具時這頁靠它撐起來，
 *    也把旅遊接回學日文——專門的旅遊 App 給不了這一段。
 * 3. 我的日本紀錄：去過、收藏的店，之後別的工具的紀錄也收在這裡。
 */

/** 照一趟旅程的順序排：落地 → 移動 → 吃 → 住 → 逛 → 出狀況。id 是 topics.ts 的主題 id */
const SCENES = ['airport', 'subway', 'konbini', 'restaurant', 'izakaya', 'hotel', 'directions', 'drugstore', 'taxfree', 'onsen', 'pharmacy', 'earthquake'];

export default function JapanHubScreen({ navigation, route }: StackProps<'Japan'>) {
  const t = useTheme();
  const d = useData();

  useEffect(() => { track('japan_open', { from: route.params?.from ?? 'other' }); }, []);

  const eats = Object.values(d.progress.eats);
  const visited = eats.filter(e => e.visits > 0).length;
  const saved = eats.filter(e => e.saved).length;
  const scenes = SCENES.map(topicById).filter((x): x is NonNullable<typeof x> => !!x);

  const openTool = (tool: string, go: () => void) => { track('japan_tool_open', { tool }); go(); };

  return (
    <Screen edges={['bottom']}>
      {/* SectionTitle 自帶區塊間距，放在頁面最上面會多出一大段空白，用負邊距抵掉（和首頁新手三步同一招） */}
      <View style={{ marginTop: -space.section }}>
        <SectionTitle title="工具" ja="旅の道具" />
      </View>
      {/* 照片墊在墨色平光下：一片黑太像空白按鈕，看不出點進去是什麼。一個畫面只有一塊飽和色，這頁沒有酒紅大卡 */}
      <Pressable tapId="在日本・美食" accessibilityRole="button" accessibilityLabel="找餐廳"
        onPress={() => openTool('eats', () => navigation.navigate('Eats', { from: 'japan' }))}
        style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
        <PhotoBlock photo={topicPhotos.izakaya!} tint={t.ink} opacity={0.55} radius={radius.lg}
          style={{ padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <T variant="caption" color="rgba(255,255,255,0.65)">美食</T>
            <Text numberOfLines={1} adjustsFontSizeToFit
              style={{ marginTop: 2, fontFamily: fonts.serifMedium, fontSize: 22, color: '#FFFFFF', letterSpacing: -0.3 }}>
              找餐廳
            </Text>
            <T variant="caption" color="rgba(255,255,255,0.85)" numberOfLines={2} style={{ marginTop: 4 }}>
              {'優惠券、能不能抽菸、離車站多遠、台灣旅客推薦，附進店用的日文'}
            </T>
          </View>
          <View style={{ width: 44, height: 44, borderRadius: radius.pill, backgroundColor: t.gold, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="restaurant" size={20} color={t.ink} />
          </View>
        </PhotoBlock>
      </Pressable>

      <SectionTitle title="開口前先看一下" ja="この場面で" />
      <T variant="caption" color={t.sub} style={{ marginTop: -space.sm, marginBottom: space.md }}>到了這些地方要說的話，照旅程的順序排。</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, flexGrow: 0 }}
        // 上下留白給卡片陰影：raised 卡的陰影超出 ScrollView 會被切成一條灰帶
        contentContainerStyle={{ gap: space.md, paddingHorizontal: space.xl, paddingTop: 4, paddingBottom: space.lg }}>
        {scenes.map(x => {
          const p = topicProgress(x.id, d.progress.completed);
          const photo = photoFor(x.id, x.cat);
          return (
            <Card key={x.id} raised tapId="在日本・情境" accessibilityLabel={`${x.title}，${p.done ? `${p.done}/${p.total}` : '未開始'}`}
              onPress={() => { track('japan_scene_open', { topic: x.id }); navigation.navigate('Topic', { topicId: x.id }); }}
              style={{ width: 132, padding: space.sm }}>
              <View style={{ width: 116, height: 88, borderRadius: radius.md, overflow: 'hidden', backgroundColor: t.surface2 }}>
                {/* 鋪底的 Image 一定要給寬高（CLAUDE.md 版面陷阱） */}
                {photo ? <Image source={photo} resizeMode="cover" style={{ width: 116, height: 88 }} /> : null}
              </View>
              <T variant="heading" numberOfLines={1} style={{ marginTop: space.sm, letterSpacing: -0.3 }}>{x.title}</T>
              <T variant="caption" color={p.done >= p.total ? t.success : t.faint}>
                {p.done >= p.total ? '學完了' : p.done ? `${p.done}/${p.total} 堂` : '還沒學'}
              </T>
            </Card>
          );
        })}
      </ScrollView>

      <SectionTitle title="我的日本紀錄" ja="旅の記録" />
      <Card raised tapId="在日本・我的紀錄" accessibilityLabel={`我的美食地圖，想去 ${saved} 家，去過 ${visited} 家`}
        onPress={() => navigation.navigate('EatsMine')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="map" size={20} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <T variant="heading" style={{ letterSpacing: -0.3 }}>我的美食地圖</T>
          <T variant="caption" color={t.sub}>
            {visited || saved ? `想去 ${saved} 家・去過 ${visited} 家` : '在店家頁按「想去」「我去過了」，就會記在這裡'}
          </T>
        </View>
        <Ionicons name="chevron-forward" size={18} color={t.faint} />
      </Card>
    </Screen>
  );
}
