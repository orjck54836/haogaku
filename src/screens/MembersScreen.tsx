import { View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Screen, Sheet, T, Button, SectionTitle } from '../ui';
import { TopBar, WineCard } from '../ui/brand';
import { PlanButton } from '../ui/PlanButton';
import { WordMapTile } from '../ui/WordMapStrip';
import { useTheme, space } from '../theme';
import { useData } from '../state/data';
import { wordMaps, FREE_MAP_COUNT } from '../content/wordMaps';
import { track } from '../lib/analytics';
import type { RootStack } from '../navigation';

/**
 * 「會員精選」分頁。原本這一格是 AI 教練，AI 教練改由首頁功能一覽的「話」那格進去
 * （首頁本來就有那格，分頁和首頁兩個入口是重複的）。
 *
 * 放成分頁而不是首頁的一格：會員專區是付費的理由，要每次打開 App 都看得到，
 * 而且之後會員內容的種類變多時，這裡就是它們的家。
 *
 * 鎖住的圖鑑照樣排出來：付費多了什麼，用看得到的東西講最清楚。
 */
export default function MembersScreen() {
  const t = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const d = useData();
  const member = d.member;
  const { width } = useWindowDimensions();
  // 兩欄：面板左右各 20pt、中間 12pt
  const tileW = Math.floor((width - space.xl * 2 - space.md) / 2);
  // 沒訂閱的人先看到能點的那兩張
  const list = member ? wordMaps : [...wordMaps].sort((a, b) => Number(!!b.free) - Number(!!a.free));

  return (
    <Screen shell padded={false}>
      <View style={{ paddingHorizontal: space.xl, paddingBottom: space.section }}>
        <TopBar right={<PlanButton />} />
        <WineCard style={{ marginTop: space.lg }}>
          <T variant="small" color="rgba(255,255,255,0.72)">メンバー限定</T>
          <T variant="title" color="#FFFFFF" style={{ marginTop: 2 }}>會員精選</T>
          <T variant="small" color="rgba(255,255,255,0.82)" style={{ marginTop: space.sm, lineHeight: 20 }}>
            {member
              ? `全部 ${wordMaps.length} 張單字圖鑑都開放了。點詞看例句和用法，考實戰測驗，再用情境對話開口說。`
              : `生活各領域的單字圖鑑，每張配一段情境對話，免費版可以看 ${FREE_MAP_COUNT} 張。標準版、高級版不管哪個方案，訂閱後會員精選全部開放。課程和讀物照樣全部免費。`}
          </T>
          {member ? null : (
            <Button label="看方案" variant="secondary" style={{ marginTop: space.lg }}
              tapId="會員精選・看方案" onPress={() => { track('members_upgrade', { from: 'tab' }); nav.navigate('Plans'); }} />
          )}
        </WineCard>
      </View>

      <Sheet>
        {/* SectionTitle 自帶區塊間距，放在面板頂端會多出一大段空白，用負邊距抵掉（和首頁同一招） */}
        <View style={{ marginTop: -space.section }}>
          <SectionTitle title="單字圖鑑" ja="ずかん"
            right={<T variant="caption" color={t.faint}>{member ? `${wordMaps.length} 張` : `免費 ${FREE_MAP_COUNT} 張・會員 ${wordMaps.length} 張`}</T>} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: -space.sm }}>
          {list.map(m => (
            <WordMapTile key={m.id} map={m} w={tileW} h={Math.round(tileW * 1.15)}
              locked={!member && !m.free} onPress={() => nav.navigate('WordMap', { mapId: m.id })} />
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}
