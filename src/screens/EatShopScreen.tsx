import { useEffect, useState } from 'react';
import { View, Image, Linking, Platform, Modal, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../ui/Tap';
import { Screen, T, Card, Button, Rule, SectionTitle } from '../ui';
import { Chip, ShopTags, HpCredit, OpenLine } from '../ui/EatBits';
import { TwSummary, ReviewSheet } from '../ui/EatReview';
import SaveButton from '../ui/SaveButton';
import { useTheme, space, radius, fonts } from '../theme';
import { cheatSheet, shopNotes, budgetTwd, areaByCode, facilitiesOf, PEOPLE, Phrase } from '../content/eats';
import { fetchShop, HpShop, TwStats } from '../lib/hotpepper';
import { speakJa } from '../lib/speech';
import { useData } from '../state/data';
import { track } from '../lib/analytics';
import type { StackProps } from '../navigation';

/** 菜系 → 先上哪個主題的課。沒對到的一律回「餐廳點餐」：點餐、結帳那幾句哪家都用得到 */
const TOPIC_OF: Record<string, { id: string; zh: string }> = {
  G001: { id: 'izakaya', zh: '居酒屋' }, G002: { id: 'izakaya', zh: '居酒屋' },
  G013: { id: 'ramen', zh: '拉麵店' }, G014: { id: 'cafe', zh: '咖啡廳' },
};
const topicOf = (genre: string) => TOPIC_OF[genre] ?? { id: 'restaurant', zh: '餐廳點餐' };

/**
 * 一家店：HOT PEPPER 的資料翻成台灣人在意的事，加上**這家店專屬的進店小抄**。
 * 這頁是「找店」變成「學日文」的地方——HOT PEPPER 自己的 App 告訴你去哪家，
 * 這裡告訴你進去之後怎麼開口（小抄規則見 content/eats.ts 檔頭）。
 *
 * 從收藏點進來時只有 id，進來再向後端拿最新的（營業時間、優惠券會變）。
 */
export default function EatShopScreen({ navigation, route }: StackProps<'EatShop'>) {
  const t = useTheme();
  const d = useData();
  const { area, from } = route.params;
  const [shop, setShop] = useState<HpShop | null>(route.params.shop ?? null);
  const [gone, setGone] = useState(false);
  const [people, setPeople] = useState(2);
  const [show, setShow] = useState<Phrase | null>(null);
  const [tw, setTw] = useState<TwStats | undefined>(route.params.shop?.tw);
  // 評價面板：gain 有值代表是剛按「我去過了」打開的（標題講拿到幾 XP）
  const [review, setReview] = useState<{ gain?: number } | null>(null);
  const id = route.params.shop?.id ?? route.params.id ?? '';

  useEffect(() => {
    if (shop) { track('eats_shop_open', { genre: shop.genreCode, coupon: shop.coupon, from: from ?? 'other' }); return; }
    fetchShop(id).then(s => {
      if (s) { setShop(s); setTw(s.tw); track('eats_shop_open', { genre: s.genreCode, coupon: s.coupon, from: from ?? 'other' }); }
      else setGone(true);
    }).catch(() => setGone(true));
  }, []);

  const rec = d.progress.eats[id];
  if (!shop) {
    return (
      <Screen edges={['bottom']}>
        {gone ? (
          <Card style={{ gap: space.md }}>
            <T variant="heading">{rec?.name ?? '這家店'}</T>
            <T variant="body" color={t.sub}>店家資料暫時拿不到，可能是網路不穩，或這家店已經下架了。</T>
          </Card>
        ) : <ActivityIndicator color={t.primary} style={{ marginTop: space.section }} />}
      </Screen>
    );
  }

  const phrases = cheatSheet(shop, people);
  const notes = shopNotes(shop);
  const twd = budgetTwd(shop.budgetAvg);
  const topic = topicOf(shop.genreCode);
  const a = areaByCode(area);
  const meta = { id: shop.id, name: shop.name, genre: shop.genre };
  const facs = facilitiesOf(shop);
  // 店家介紹：四個自由文字欄位常常重複貼同一句，去重後照原文放
  const intro = [...new Set([shop.shopCatch, shop.detailMemo, shop.otherMemo, shop.partyMemo].map(x => (x ?? '').trim()).filter(Boolean))]
    .filter(x => x !== shop.catch);

  const open = (url: string, what: string) => {
    track(`eats_${what}_open`, { genre: shop.genreCode });
    Linking.openURL(url).catch(() => Alert.alert('打不開連結', '請稍後再試'));
  };
  const openMap = () => {
    const q = encodeURIComponent(shop.name);
    // 經緯度＋店名：只給店名的話同名連鎖店會跳到別家
    const url = Platform.OS === 'ios'
      ? `http://maps.apple.com/?ll=${shop.lat},${shop.lng}&q=${q}`
      : `https://www.google.com/maps/search/?api=1&query=${shop.lat},${shop.lng}`;
    open(url, 'map');
  };
  const visit = () => {
    const gain = d.visitEat(meta, area);
    track('eats_visit', { genre: shop.genreCode, xp: gain, again: !!rec?.visits });
    // 打卡之後直接問評價：剛吃完是唯一記得清楚的時候，晚點再問就沒人回了。評過的人不再問，只給一行提示
    if (rec?.rec) Alert.alert(gain ? `打卡成功 +${gain} XP` : '打卡成功', '已經記進「我的美食地圖」。');
    else setReview({ gain });
  };

  return (
    <Screen edges={['bottom']}>
      <Card raised style={{ padding: 0, overflow: 'hidden' }}>
        {shop.photo ? (
          <View style={{ height: 200, backgroundColor: t.surface2 }}>
            <Image source={{ uri: shop.photo }} resizeMode="cover" style={{ width: '100%', height: 200 }} />
          </View>
        ) : null}
        <View style={{ padding: space.lg, gap: space.sm }}>
          <T variant="caption" color={t.sub} style={{ fontWeight: '700' }}>
            {[a?.zh, shop.smallArea, [shop.genre, shop.subGenre].filter(Boolean).join('／'), shop.station ? `${shop.station}站` : ''].filter(Boolean).join('・')}
          </T>
          <T style={{ fontFamily: fonts.serifMedium, fontSize: 22, lineHeight: 31 }} color={t.heading}>{shop.name}</T>
          {shop.catch ? <T variant="small" color={t.sub}>{shop.catch}</T> : null}
          <ShopTags shop={shop} max={10} />
        </View>
      </Card>

      {/* 台灣旅客評價排在店家資訊前面：看不懂日文的人最想先知道的是「別的台灣人覺得怎樣」 */}
      <Card style={{ marginTop: space.md, gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <T variant="caption" color={t.sub} style={{ flex: 1, fontWeight: '800' }}>台灣旅客評價</T>
          {rec?.visits ? (
            <Pressable tapId="美食・評這家" accessibilityRole="button" onPress={() => setReview({})} hitSlop={8}>
              <T variant="small" color={t.primary} style={{ fontWeight: '700' }}>{rec.rec ? '改我的評價' : '評這家'}</T>
            </Pressable>
          ) : <T variant="caption" color={t.faint}>去過才能評</T>}
        </View>
        <TwSummary tw={tw} />
      </Card>

      <Card style={{ marginTop: space.md, gap: space.md }}>
        <Info icon="wallet-outline" label="預算" value={[shop.budgetAvg || shop.budget, twd ? `（${twd}）` : ''].join('')} />
        <Info icon="time-outline" label="營業時間" value={shop.open} />
        <View style={{ marginTop: -space.sm, marginLeft: 36 }}><OpenLine shop={shop} tz /></View>
        {shop.close ? <Info icon="calendar-outline" label="公休" value={shop.close} /> : null}
        <Info icon="walk-outline" label="怎麼去" value={shop.access} />
        <Info icon="people-outline" label="座位" value={[shop.capacity ? `總共 ${shop.capacity} 席` : '', shop.partyCapacity ? `宴會最多 ${shop.partyCapacity} 人` : ''].filter(Boolean).join('・')} />
        <Info icon="receipt-outline" label="預算備註（原文）" value={shop.budgetMemo} />
        <Pressable tapId="美食・地圖" accessibilityRole="button" onPress={openMap}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm, opacity: pressed ? 0.6 : 1 })}>
          <Ionicons name="location-outline" size={18} color={t.primary} />
          <T variant="small" color={t.primary} style={{ flex: 1, fontWeight: '700' }}>{`${shop.address}（開地圖）`}</T>
        </Pressable>
      </Card>

      {notes.length ? (
        <View style={{ backgroundColor: t.goldSoft, borderRadius: radius.lg, padding: space.lg, marginTop: space.md, gap: space.sm }}>
          <T variant="caption" color="#6B4E12" style={{ fontWeight: '800' }}>進去之前先知道</T>
          {notes.map(n => <T key={n} variant="small" color={t.ink}>{`・${n}`}</T>)}
        </View>
      ) : null}

      <SectionTitle title="進店小抄" ja="お店で使うひとこと" />
      <T variant="small" color={t.sub} style={{ marginBottom: space.md }}>照這家店的資料挑的句子。點句子聽發音，按右邊的放大鈕可以直接拿給店員看。</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.md }}>
        {PEOPLE.map(p => <Chip key={p.n} label={`${p.n} 人`} on={people === p.n} onPress={() => setPeople(p.n)} tapId="美食・人數" />)}
      </View>
      <Card style={{ paddingVertical: space.sm }}>
        {phrases.map((p, i) => (
          <View key={p.ja}>
            {i > 0 ? <Rule /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.md }}>
              <Pressable tapId="美食・小抄播放" accessibilityRole="button" accessibilityLabel={`播放 ${p.ja}`}
                onPress={() => speakJa(p.ja)} style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.6 : 1 })}>
                <T style={{ fontFamily: fonts.serifMedium, fontSize: 18, lineHeight: 26 }} color={t.heading}>{p.ja}</T>
                <T variant="caption" color={t.primary}>{p.kana}</T>
                <T variant="small" color={t.ink} style={{ marginTop: 2 }}>{p.zh}</T>
                {p.why ? <T variant="caption" color={t.faint} style={{ marginTop: 2 }}>{p.why}</T> : null}
              </Pressable>
              <SaveButton ja={p.ja} kana={p.kana} zh={p.zh} source="日本美食" compact />
              <Pressable tapId="美食・秀給店員看" accessibilityRole="button" accessibilityLabel={`放大給店員看：${p.ja}`} hitSlop={8}
                onPress={() => { setShow(p); track('eats_phrase_show', { genre: shop.genreCode }); }}
                style={({ pressed }) => ({ width: 38, height: 38, borderRadius: 19, backgroundColor: t.surface2,
                  alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
                <Ionicons name="expand" size={17} color={t.ink} />
              </Pressable>
            </View>
          </View>
        ))}
      </Card>

      <Card tone="soft" tapId="美食・先上課" accessibilityLabel={`先上${topic.zh}的課`}
        onPress={() => { track('eats_topic_open', { topic: topic.id }); navigation.navigate('Topic', { topicId: topic.id }); }}
        style={{ marginTop: space.md, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Ionicons name="school-outline" size={22} color={t.primary} />
        <View style={{ flex: 1 }}>
          <T variant="small" color={t.ink} style={{ fontWeight: '700' }}>{`去之前先練一次：${topic.zh}`}</T>
          <T variant="caption" color={t.sub}>點餐、續杯、結帳整套說法，還能跟ゆい演一次</T>
        </View>
        <Ionicons name="chevron-forward" size={18} color={t.faint} />
      </Card>

      <SectionTitle title="設備與服務" ja="設備・サービス" />
      <Card style={{ paddingVertical: space.sm }}>
        {facs.map((f, i) => (
          <View key={f.key}>
            {i > 0 ? <Rule /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingVertical: space.md }}>
              <Ionicons name={f.icon as any} size={17} color={f.state === 'no' ? t.faint : t.sub} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <T variant="small" color={f.state === 'no' ? t.faint : t.ink}>{f.zh}</T>
                {f.note ? <T variant="caption" color={t.sub} style={{ marginTop: 2 }}>{f.note}</T> : null}
              </View>
              {/* 吸菸那一格的「沒有禁菸席」是壞消息，要用紅字；其他格的「沒有」只是沒有，淡掉就好 */}
              <T variant="small" style={{ fontWeight: '700', maxWidth: '50%', textAlign: 'right' }}
                color={f.key === 'non_smoking' && f.state === 'no' ? t.danger : f.state === 'no' || f.state === 'unknown' ? t.faint : t.primary}>{f.value}</T>
            </View>
          </View>
        ))}
      </Card>

      {intro.length ? (
        <>
          <SectionTitle title="店家介紹" ja="お店から" />
          <Card style={{ gap: space.md }}>
            <T variant="caption" color={t.faint}>店家自己寫的原文</T>
            {intro.map(x => <T key={x} style={{ fontFamily: fonts.serifRegular, fontSize: 15, lineHeight: 24 }} color={t.ink}>{x}</T>)}
          </Card>
        </>
      ) : null}

      <View style={{ gap: space.sm, marginTop: space.xl }}>
        {shop.coupon && shop.couponUrl ? (
          <Button label="看這家的優惠券" icon="pricetag" variant="gold" onPress={() => open(shop.couponUrl, 'coupon')} tapId="美食・優惠券" />
        ) : null}
        <Button label="看菜單・訂位（日文網頁）" icon="open-outline" variant="secondary" onPress={() => open(shop.url, 'hp')} tapId="美食・HOT PEPPER" />
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button label={rec?.saved ? '已收藏' : '想去'} icon={rec?.saved ? 'heart' : 'heart-outline'} variant="outline" style={{ flex: 1 }}
            onPress={() => { d.toggleEatSaved(meta, area); track('eats_saved', { on: !rec?.saved, genre: shop.genreCode }); }} tapId="美食・想去" />
          <Button label={rec?.visits ? `去過 ${rec.visits} 次` : '我去過了'} icon="checkmark-circle" style={{ flex: 1 }} onPress={visit} tapId="美食・去過" />
        </View>
      </View>
      <HpCredit />

      <ReviewSheet shop={shop} area={area} visible={!!review} gain={review?.gain}
        onClose={() => setReview(null)} onDone={x => { if (x) setTw(x); setReview(null); }} />

      {/* 秀給店員看：整頁白底大字。不做成 Alert：Alert 的字太小，隔著櫃檯看不到 */}
      <Modal visible={!!show} animationType="fade" onRequestClose={() => setShow(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
          <Pressable tapId="美食・關閉大字" accessibilityRole="button" accessibilityLabel="關閉" onPress={() => setShow(null)}
            style={{ alignSelf: 'flex-end', padding: space.xl }}>
            <Ionicons name="close" size={28} color={t.ink} />
          </Pressable>
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: space.xl, gap: space.lg }}>
            <T style={{ fontFamily: fonts.serifMedium, fontSize: 40, lineHeight: 58 }} color="#1A1416">{show?.ja}</T>
            <T style={{ fontSize: 18, lineHeight: 26 }} color={t.sub}>{show?.zh}</T>
          </View>
          <Button label="播放" icon="volume-high" onPress={() => show && speakJa(show.ja)} style={{ margin: space.xl }} tapId="美食・大字播放" />
        </SafeAreaView>
      </Modal>
    </Screen>
  );
}

function Info({ icon, label, value }: { icon: any; label: string; value: string }) {
  const t = useTheme();
  if (!value) return null;
  return (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <Ionicons name={icon} size={18} color={t.sub} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <T variant="caption" color={t.faint}>{label}</T>
        <T variant="small" color={t.ink}>{value}</T>
      </View>
    </View>
  );
}
