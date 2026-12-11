import { useEffect } from 'react';
import { View, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { T, Card } from '.';
import { useTheme, space, radius, fonts } from '../theme';
import { topicPhotos } from './images';
import { mapsForTopic, PREVIEW_WORDS } from '../content/wordMaps';
import { useMember } from '../lib/member';
import { track } from '../lib/analytics';
import type { RootStack } from '../navigation';

/**
 * 課程 → 同情境的單字圖鑑。會員精選分頁幾乎沒人點，但課程 88% 的人在用，
 * 剛學完便利商店的人最想知道的就是「店裡其他東西怎麼說」。
 *
 * **不能讓免費的人覺得一直被叫去付錢**（2026-12-12 使用者的條件），所以：
 * - 卡上不寫「會員／訂閱／升級」任何一個字，只講內容（詞數、前 3 個詞）。
 * - 完成頁（`where: 'done'`）**只推打得開的**：免費的人只看得到那四張免費圖鑑。
 *   完成頁每堂都會經過，在那裡掛鎖等於每上一堂課就被提醒一次自己沒付錢。
 * - 主題頁（`where: 'topic'`）是目錄，鎖住的也列，但只是一把小鎖，前 3 個詞照樣露出——
 *   那 3 個詞免費的人點進去本來就看得到，不是拿來吊胃口的。
 *   要不要看升級卡是他自己點進去之後的事。
 */
export default function TopicWordMap({ topicId, where }: { topicId?: string; where: 'topic' | 'done' }) {
  const t = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const member = useMember();
  const maps = mapsForTopic(topicId);
  const open = maps.find(m => member || m.free);
  const map = where === 'done' ? open : open ?? maps[0];
  const locked = !!map && !member && !map.free;

  useEffect(() => {
    if (map) track('wordmap_link_shown', { topic: topicId ?? '', map: map.id, where, locked });
  }, [map?.id]);
  if (!map) return null;

  const photo = topicPhotos[map.photo];
  const preview = map.words.slice(0, PREVIEW_WORDS).map(w => w[0]).join('・');
  return (
    <Card raised tapId={`圖鑑連結・${where}`} accessibilityLabel={`單字圖鑑：${map.title}`}
      onPress={() => nav.navigate('WordMap', { mapId: map.id, from: where })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: where === 'topic' ? space.md : 0 }}>
      <View style={{ width: 64, height: 64, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: t.shell }}>
        {/* 鋪底的 Image 一定要給寬高（CLAUDE.md 版面陷阱） */}
        {photo ? <Image source={photo} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, width: 64, height: 64 }} /> : null}
        {locked ? (
          <View style={{ position: 'absolute', right: 4, top: 4, width: 20, height: 20, borderRadius: 10,
            backgroundColor: 'rgba(20,16,18,0.55)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="lock-closed" size={10} color="#FFFFFF" />
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1 }}>
        <T variant="caption" color={t.sub} style={{ fontWeight: '700' }}>{`延伸單字圖鑑・${map.words.length} 個詞`}</T>
        <T variant="heading" style={{ marginTop: 2, letterSpacing: -0.3 }} numberOfLines={1}>{map.title}</T>
        <T style={{ fontFamily: fonts.serifRegular, fontSize: 14, marginTop: 2 }} color={t.sub} numberOfLines={1}>{preview}</T>
      </View>
      <Ionicons name="chevron-forward" size={18} color={t.faint} />
    </Card>
  );
}
