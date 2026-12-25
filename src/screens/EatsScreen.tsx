import { useEffect, useRef, useState } from 'react';
import { View, ScrollView, Image, ActivityIndicator } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, T, Card, Button, SectionTitle } from '../ui';
import { Chip, ShopTags, HpCredit, OpenLine } from '../ui/EatBits';
import { TwBadge } from '../ui/EatReview';
import AreaPicker from '../ui/AreaPicker';
import { useTheme, space, radius, fonts } from '../theme';
import { EAT_AREAS, EAT_GENRES, EAT_FILTERS, EAT_SPECIALS, EAT_BUDGETS, EatFilter, areaByCode, budgetTwd } from '../content/eats';
import { searchShops, HpShop, twFresh } from '../lib/hotpepper';
import { useJapanArea } from '../lib/japanArea';
import { stationsOf, stationById, EAT_RANGES, EatRange, distanceM, distanceLabel } from '../content/eatStations';
import { useData } from '../state/data';
import { track } from '../lib/analytics';
import type { StackProps } from '../navigation';

// 橫向 ScrollView 的預設樣式帶 flexGrow: 1，外層 Screen 又是 flexGrow 撐滿整頁，
// 結果清單短（載入中、出錯）的時候多出來的高度被分給它，膠囊被拉成直的長條。所以兩條都要 flexGrow: 0

/**
 * 日本美食：選地區 → 列 HOT PEPPER 的店 → 點進去拿這家店的進店小抄。
 *
 * 第一版**不用定位**：要 expo-location（原生模組，要重新 build）。選地區推 OTA 就能上，
 * 而且出發前在台灣就能先找店收藏，定位反而做不到這件事。
 * 地區和「在日本」總入口共用一份（lib/japanArea.ts）：旅行那幾天會一直開，每次都要重選很煩。
 */
export default function EatsScreen({ navigation, route }: StackProps<'Eats'>) {
  const t = useTheme();
  const d = useData();
  // 地區和「在日本」總入口共用（lib/japanArea.ts）：在這裡換了，回總入口也是新的
  const [area, setArea] = useJapanArea();
  const [genre, setGenre] = useState(route.params?.genre ?? '');
  const [filters, setFilters] = useState<EatFilter[]>([]);
  const [special, setSpecial] = useState('');
  const [sort, setSort] = useState<'hp' | 'tw'>('hp');
  const [budget, setBudget] = useState('');
  // 現在營業中（日本時間）。後端一次拿 100 家再篩，所以 total 換成「這批裡有幾家開著」
  const [openNow, setOpenNow] = useState(false);
  const [scanned, setScanned] = useState<number | undefined>();
  // 離哪個車站、多遠。換地區就清掉站（別區的站套在這區沒意義），半徑留著：習慣走多遠不會因為換區改變
  const [station, setStation] = useState('');
  const [range, setRange] = useState<EatRange>(2);
  // 地區也可能在總入口那頁被換掉（堆疊底下那頁換的），站不屬於新地區就清掉，不然會拿別區的站畫圓
  useEffect(() => { if (station && stationById(station)?.area !== area) setStation(''); }, [area]);
  // 從店家頁回來時重畫一次，剛評過的店才吃得到 twFresh
  useIsFocused();
  const [shops, setShops] = useState<HpShop[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  // 回應亂序時只認最後一次：快速連點篩選，先送的那次晚回來會蓋掉新的結果
  const seq = useRef(0);

  useEffect(() => {
    track('eats_open', { from: route.params?.from ?? 'other' });
  }, []);

  const load = async (p: number) => {
    if (!area) return;
    const my = ++seq.current;
    setLoading(true); setErr('');
    try {
      const r = await searchShops(area, genre, filters, special, p, sort, { budget, openNow, station: station || undefined, range: station ? range : undefined });
      if (my !== seq.current) return;
      setShops(prev => (p === 0 ? r.shops : [...prev, ...r.shops]));
      setTotal(r.total); setPage(p); setMore(r.more); setScanned(r.scanned);
      if (p === 0) track('eats_search', { area, genre: genre || 'all', filters: filters.join(',') || 'none', special: special || 'none', sort, budget: budget || 'none', openNow, station: station || 'none', range: station ? range : 0, total: r.total });
    } catch (e: any) {
      if (my === seq.current) setErr(e?.message ?? '店家資料暫時拿不到');
    } finally {
      if (my === seq.current) setLoading(false);
    }
  };

  useEffect(() => { if (area) load(0); }, [area, genre, special, sort, budget, openNow, station, range, filters.join(',')]);

  const pickArea = (code: string) => { setArea(code); setStation(''); };
  const toggle = (f: EatFilter) => setFilters(fs => (fs.includes(f) ? fs.filter(x => x !== f) : [...fs, f]));

  const mine = Object.entries(d.progress.eats);
  const saved = mine.filter(([, e]) => e.saved).length;
  const visited = mine.filter(([, e]) => e.visits > 0).length;
  const a = area ? areaByCode(area) : null;
  const stations = area ? stationsOf(area) : [];
  const st = station ? stationById(station) : undefined;

  return (
    <Screen edges={['bottom']}>
      {/* 地區不是篩選條件之一，是「在哪裡找」：做成頁首大卡，理由見 ui/AreaPicker.tsx */}
      <AreaPicker area={area} onPick={pickArea} />
      {mine.length ? (
        <Card raised tapId="美食・我的美食地圖" accessibilityLabel={`我的美食地圖，想去 ${saved} 家，去過 ${visited} 家`}
          onPress={() => navigation.navigate('EatsMine')} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="map" size={20} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <T variant="heading" style={{ letterSpacing: -0.3 }}>我的美食地圖</T>
            <T variant="caption" color={t.sub}>{`想去 ${saved} 家・去過 ${visited} 家`}</T>
          </View>
          <Ionicons name="chevron-forward" size={18} color={t.faint} />
        </Card>
      ) : null}


      {/* 車站排在菜系前面：它和地區一樣是「在哪裡找」，人在日本時最先想到的是「我在哪站」 */}
      {stations.length ? <>
        <T variant="caption" color={t.sub} style={{ fontWeight: '700', marginTop: space.xl, marginBottom: space.sm }}>離哪個車站近</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, flexGrow: 0 }}
          contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xl, alignItems: 'center' }}>
          <Chip label="不限" on={!station} onPress={() => setStation('')} tapId="美食・車站" />
          {stations.map(x => <Chip key={x.id} label={`${x.zh}站`} on={x.id === station} onPress={() => setStation(x.id)} tapId="美食・車站" />)}
        </ScrollView>
        {station ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, marginTop: space.sm, flexGrow: 0 }}
            contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xl, alignItems: 'center' }}>
            {EAT_RANGES.map(r => <Chip key={r.code} label={`${r.zh}・走 ${Math.ceil(r.m / 80)} 分`} on={r.code === range} onPress={() => setRange(r.code)} tapId="美食・距離" />)}
          </ScrollView>
        ) : null}
      </> : null}

      <T variant="caption" color={t.sub} style={{ fontWeight: '700', marginTop: space.lg, marginBottom: space.sm }}>想吃什麼</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, flexGrow: 0 }}
        contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xl, alignItems: 'center' }}>
        {EAT_GENRES.map(g => <Chip key={g.code || 'all'} label={g.zh} on={g.code === genre} onPress={() => setGenre(g.code)} tapId="美食・菜系" />)}
      </ScrollView>

      <T variant="caption" color={t.sub} style={{ fontWeight: '700', marginTop: space.lg, marginBottom: space.sm }}>主題</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, flexGrow: 0 }}
        contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xl, alignItems: 'center' }}>
        {EAT_SPECIALS.map(x => <Chip key={x.code || 'none'} label={x.zh} on={x.code === special} onPress={() => setSpecial(x.code)} tapId="美食・主題" />)}
      </ScrollView>

      <T variant="caption" color={t.sub} style={{ fontWeight: '700', marginTop: space.lg, marginBottom: space.sm }}>每人預算</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl, flexGrow: 0 }}
        contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xl, alignItems: 'center' }}>
        {EAT_BUDGETS.map(x => <Chip key={x.code || 'any'} label={x.zh} on={x.code === budget} onPress={() => setBudget(x.code)} tapId="美食・預算" />)}
      </ScrollView>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.lg }}>
        {/* 營業中排第一：人在日本找店時最常要的就是「現在走過去有沒有開」 */}
        <Chip label="現在營業中" on={openNow} onPress={() => setOpenNow(v => !v)} tapId="美食・營業中" />
        {EAT_FILTERS.map(f => <Chip key={f.key} label={f.zh} on={filters.includes(f.key)} onPress={() => toggle(f.key)} tapId="美食・篩選" />)}
      </View>

      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.xl }}>
        <Chip label={st ? '離站近的先' : '熱門順'} on={sort === 'hp'} onPress={() => setSort('hp')} tapId="美食・排序" />
        <Chip label="台灣旅客推薦" on={sort === 'tw'} onPress={() => setSort('tw')} tapId="美食・排序" />
      </View>
      {/* 照推薦排的名單是我們自己的評價資料，HOT PEPPER 的篩選套不上去，要講清楚，不然勾了篩選沒變化會以為壞了 */}
      {sort === 'tw' ? <T variant="caption" color={t.faint} style={{ marginTop: space.sm }}>只列台灣旅客評過的店，照推薦數排。地區和菜系照樣有效，車站距離和其他篩選不套用。</T> : null}
      {openNow && sort === 'hp' ? <T variant="caption" color={t.faint} style={{ marginTop: space.sm }}>依店家寫的營業時間推算（日本時間），公休日和臨時休息不一定準，出發前點進去看一下。</T> : null}

      <SectionTitle title={st && sort === 'hp' ? `${st.zh}站附近的店` : (a ? `${a.zh}的店` : '店家')} ja="お店" right={total ? <T variant="caption" color={t.faint}>{openNow && scanned != null && sort === 'hp'
          ? `前 ${Math.min((page + 1) * 100, total).toLocaleString('en-US')} 家裡開著的`
          : `${total.toLocaleString('en-US')} 家`}</T> : undefined} />

      {err ? (
        <Card tone="soft" style={{ alignItems: 'center', gap: space.md }}>
          <T variant="body" color={t.sub}>{err}</T>
          <Button label="再試一次" variant="secondary" size="md" onPress={() => load(0)} tapId="美食・重試" />
        </Card>
      ) : null}

      {loading && page === 0 && !shops.length ? <ActivityIndicator color={t.primary} style={{ marginTop: space.xl }} /> : null}
      {!loading && !err && !shops.length ? (
        <T variant="body" color={t.sub}>{sort === 'tw' ? '這一區還沒有台灣旅客評過的店。去過的話，在店家頁按「我去過了」幫大家評一下。' : (openNow ? '這一批店現在都沒開，按「再多看一點」往後找，或取消「現在營業中」。' : '這個條件找不到店，少勾幾個篩選試試。')}</T>
      ) : null}

      <View style={{ gap: space.md, opacity: loading && page === 0 && shops.length ? 0.5 : 1 }}>
        {shops.map(s => (
          <Card key={s.id} tapId="美食・店家" accessibilityLabel={s.name}
            onPress={() => navigation.navigate('EatShop', { shop: s, area: area ?? '', from: 'search' })}
            style={{ flexDirection: 'row', gap: space.md, padding: space.md }}>
            <View style={{ width: 92, height: 92, borderRadius: radius.md, overflow: 'hidden', backgroundColor: t.surface2 }}>
              {s.photo ? <Image source={{ uri: s.photo }} resizeMode="cover" style={{ width: 92, height: 92 }} /> : null}
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <T style={{ fontFamily: fonts.serifMedium, fontSize: 16, lineHeight: 22 }} color={t.heading} numberOfLines={2}>{s.name}</T>
              <T variant="caption" color={t.sub} numberOfLines={1}>
                {[s.genre, st ? '' : (s.station ? `${s.station}站` : ''), budgetTwd(s.budgetAvg)].filter(Boolean).join('・')}
              </T>
              {/* 選了站才算距離：HOT PEPPER 的 access 欄是店家自己寫的「徒歩3分」，常常是從另一個出口算的 */}
              {st && s.lat ? <T variant="caption" color={t.primary} style={{ fontWeight: '700' }} numberOfLines={1}>
                {`離${st.zh}站 ${distanceLabel(distanceM(st.lat, st.lng, s.lat, s.lng))}`}
              </T> : null}
              <OpenLine shop={s} />
              <TwBadge tw={twFresh.get(s.id) ?? s.tw} />
              {s.shopCatch ? <T variant="caption" color={t.faint} numberOfLines={1}>{s.shopCatch}</T> : null}
              <ShopTags shop={s} max={3} />
            </View>
          </Card>
        ))}
      </View>

      {more ? <Button label="再多看一點" variant="secondary" loading={loading && page > 0} onPress={() => load(page + 1)}
        style={{ marginTop: space.lg }} tapId="美食・載入更多" /> : null}
      <HpCredit />
    </Screen>
  );
}
