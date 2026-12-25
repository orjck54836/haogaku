import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, T, Card, SectionTitle } from '../ui';
import { HpCredit } from '../ui/EatBits';
import { useTheme, space, fonts } from '../theme';
import { areaByCode, REC_LABEL } from '../content/eats';
import { useData, EatRecord } from '../state/data';
import type { StackProps } from '../navigation';

/**
 * 我的美食地圖：去過的店照城市排、想去的店另一段。
 * 這頁是這個功能「只有在這個 App 裡才有」的那一半：HOT PEPPER 和 Google 地圖都找得到店，
 * 但不會記得你這趟在日本吃了哪幾家、各用了哪幾句日文。
 */
export default function EatsMineScreen({ navigation }: StackProps<'EatsMine'>) {
  const t = useTheme();
  const d = useData();
  const all = Object.entries(d.progress.eats);
  const visited = all.filter(([, e]) => e.visits > 0).sort((a, b) => b[1].firstVisit - a[1].firstVisit);
  const wish = all.filter(([, e]) => e.saved && !e.visits).sort((a, b) => b[1].at - a[1].at);

  // 去過的依城市分組：一趟旅行回顧起來是「大阪吃了這些、京都吃了那些」
  const byCity = new Map<string, [string, EatRecord][]>();
  for (const row of visited) {
    const city = areaByCode(row[1].area)?.city ?? '其他';
    byCity.set(city, [...(byCity.get(city) ?? []), row]);
  }

  const Row = ({ id, e }: { id: string; e: EatRecord }) => (
    <Card tone="soft" tapId="美食地圖・店家" accessibilityLabel={e.name}
      onPress={() => navigation.navigate('EatShop', { id, area: e.area, from: 'mine' })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md }}>
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: fonts.serifMedium, fontSize: 16, lineHeight: 22 }} color={t.heading} numberOfLines={1}>{e.name}</T>
        <T variant="caption" color={t.sub}>
          {[areaByCode(e.area)?.zh, e.genre, e.visits > 1 ? `去過 ${e.visits} 次` : '', e.rec ? `你評：${REC_LABEL[e.rec]}` : (e.visits ? '還沒評' : '')].filter(Boolean).join('・')}
        </T>
      </View>
      <Ionicons name="chevron-forward" size={18} color={t.faint} />
    </Card>
  );

  return (
    <Screen edges={['bottom']}>
      <T variant="title">{`吃過 ${visited.length} 家`}</T>
      <T variant="small" color={t.sub} style={{ marginTop: space.xs }}>{`想去的還有 ${wish.length} 家`}</T>

      {[...byCity.entries()].map(([city, rows]) => (
        <View key={city}>
          <SectionTitle title={city} ja="行ったお店" right={<T variant="caption" color={t.faint}>{`${rows.length} 家`}</T>} />
          <View style={{ gap: space.sm }}>{rows.map(([id, e]) => <Row key={id} id={id} e={e} />)}</View>
        </View>
      ))}

      {wish.length ? (
        <>
          <SectionTitle title="想去的店" ja="行きたいお店" />
          <View style={{ gap: space.sm }}>{wish.map(([id, e]) => <Row key={id} id={id} e={e} />)}</View>
        </>
      ) : null}

      {!all.length ? <T variant="body" color={t.sub} style={{ marginTop: space.xl }}>還沒有收藏或去過的店。</T> : null}
      <HpCredit />
    </Screen>
  );
}
