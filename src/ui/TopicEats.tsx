import { useEffect } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { T, Card } from '.';
import { useTheme, space } from '../theme';
import { TOPIC_GENRE, EAT_GENRES } from '../content/eats';
import { track } from '../lib/analytics';
import type { RootStack } from '../navigation';

/**
 * 課程 → 日本美食。「吃遍日本」那章的四個主題（餐廳、居酒屋、拉麵、咖啡）才出現，
 * 而且直接帶著對應的菜系進去：剛學完拉麵店怎麼點餐的人，下一步就是找一家真的拉麵店。
 * 反過來，店家頁也有「去之前先練一次」連回這堂課（EatShopScreen 的 TOPIC_OF）。
 */
export default function TopicEats({ topicId, where }: { topicId?: string; where: 'topic' | 'done' }) {
  const t = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const genre = topicId ? TOPIC_GENRE[topicId] : undefined;
  useEffect(() => { if (genre !== undefined) track('eats_link_shown', { topic: topicId ?? '', where }); }, [topicId]);
  if (genre === undefined) return null;
  const label = EAT_GENRES.find(g => g.code === genre)?.zh;

  return (
    <Card raised tapId={`美食連結・${where}`} accessibilityLabel="到日本找一家店用用看"
      onPress={() => nav.navigate('Eats', { genre, from: `${where}-${topicId}` })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: where === 'topic' ? space.md : 0 }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: t.gold, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="restaurant" size={24} color="#231A08" />
      </View>
      <View style={{ flex: 1 }}>
        <T variant="caption" color={t.sub} style={{ fontWeight: '700' }}>日本美食</T>
        <T variant="heading" style={{ marginTop: 2, letterSpacing: -0.3 }} numberOfLines={1}>
          {genre ? `找一家真的${label}用用看` : '找一家真的餐廳用用看'}
        </T>
        <T variant="caption" color={t.sub} style={{ marginTop: 2 }} numberOfLines={1}>優惠券、能不能抽菸、刷卡，附這家店的進店小抄</T>
      </View>
      <Ionicons name="chevron-forward" size={18} color={t.faint} />
    </Card>
  );
}
