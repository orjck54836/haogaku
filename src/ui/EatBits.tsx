import { View, Text, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from './Tap';
import { Pill, T } from '.';
import { useTheme, space, radius } from '../theme';
import type { HpShop } from '../lib/hotpepper';
import { openState } from '../content/hpHours';

/** 篩選用的膠囊。選中是酒紅實心、沒選是淺灰：一排十幾顆的時候要一眼看出選了哪幾個 */
export function Chip({ label, on, onPress, tapId }: { label: string; on: boolean; onPress: () => void; tapId: string }) {
  const t = useTheme();
  return (
    <Pressable tapId={tapId} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ backgroundColor: on ? t.primary : t.surface2, borderRadius: radius.pill,
        paddingHorizontal: 14, paddingVertical: 8, opacity: pressed ? 0.8 : 1 })}>
      <Text style={{ color: on ? t.onPrimary : t.ink, fontSize: 14, fontWeight: '700', letterSpacing: -0.2 }}>{label}</Text>
    </Pressable>
  );
}

/**
 * 店家的標籤：只挑台灣旅客最在意的幾項。禁菸放第一：日本居酒屋還有很多能抽菸，
 * 這是台灣人最常踩到、HOT PEPPER 自己的畫面又藏最深的一項
 */
export function ShopTags({ shop, max = 6 }: { shop: HpShop; max?: number }) {
  const t = useTheme();
  const tags: { label: string; icon: any; color: string; bg?: string }[] = [];
  if (shop.coupon) tags.push({ label: '有優惠券', icon: 'pricetag', color: '#231A08', bg: t.gold });
  if (shop.smoke === 'all') tags.push({ label: '全面禁菸', icon: 'leaf-outline', color: t.ink });
  else if (shop.smoke === 'some') tags.push({ label: '分菸', icon: 'leaf-outline', color: t.ink });
  else if (shop.smoke === 'none') tags.push({ label: '可能可抽菸', icon: 'alert-circle-outline', color: t.danger, bg: t.dangerSoft });
  tags.push(shop.card ? { label: '可刷卡', icon: 'card-outline', color: t.ink } : { label: '不能刷卡', icon: 'cash-outline', color: t.danger, bg: t.dangerSoft });
  if (shop.english) tags.push({ label: '英文菜單', icon: 'language-outline', color: t.ink });
  if (shop.freeDrink) tags.push({ label: '喝到飽', icon: 'beer-outline', color: t.ink });
  if (shop.freeFood) tags.push({ label: '吃到飽', icon: 'restaurant-outline', color: t.ink });
  if (shop.privateRoom) tags.push({ label: '包廂', icon: 'home-outline', color: t.ink });
  if (shop.midnight) tags.push({ label: '營業到深夜', icon: 'moon-outline', color: t.ink });
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {tags.slice(0, max).map(x => <Pill key={x.label} label={x.label} icon={x.icon} color={x.color} bg={x.bg} />)}
    </View>
  );
}

/** HOT PEPPER Webサービス的使用條件要求顯示這行，而且要連回去。不要拿掉 */
export function HpCredit() {
  const t = useTheme();
  return (
    <Pressable tapId="美食・HOT PEPPER 標示" accessibilityRole="link" onPress={() => Linking.openURL('http://webservice.recruit.co.jp/').catch(() => {})}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: space.lg, opacity: pressed ? 0.6 : 1 })}>
      <T variant="caption" color={t.faint}>Powered by ホットペッパーグルメ Webサービス</T>
      <Ionicons name="open-outline" size={12} color={t.faint} />
    </Pressable>
  );
}

/**
 * 營業狀態一行：「營業中・到 23:00」「17:00 開門」「明天 11:00 開門」。
 * 時間一律是日本時間（hpHours.ts），人在台灣先查的話差一小時，所以字尾掛「日本時間」。
 * 解析不出來就不顯示，不寫「不確定」——300 家實測全部讀得出來，少數讀不出的掛一個問號只是雜訊。
 */
export function OpenLine({ shop, tz = false }: { shop: HpShop; tz?: boolean }) {
  const t = useTheme();
  const st = openState(shop.open, shop.close);
  if (st.state === 'unknown') return null;
  const open = st.state === 'open';
  const when = !st.nextDay ? '' : st.nextDay === 1 ? '明天 ' : st.nextDay === 2 ? '後天 ' : `${st.nextDay} 天後 `;
  const text = open ? `營業中・到 ${st.until}` : st.next ? `休息中・${when}${st.next} 開門` : '休息中';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: open ? t.success : t.faint }} />
      <Text style={{ fontSize: 12, fontWeight: '700', color: open ? t.success : t.sub }}>{text}</Text>
      {tz ? <Text style={{ fontSize: 11, color: t.faint }}>（日本時間，依營業時間推算）</Text> : null}
    </View>
  );
}
