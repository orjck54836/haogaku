import { useEffect, useState } from 'react';
import { View, Modal, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from './Tap';
import { T, Button, Pill } from '.';
import { Chip } from './EatBits';
import { useTheme, space, radius } from '../theme';
import { REVIEW_TAGS, REC_LABEL, tagZh } from '../content/eats';
import { submitReview, HpShop, TwStats, EatRec } from '../lib/hotpepper';
import { useData } from '../state/data';
import { track } from '../lib/analytics';

/** 清單上的一行：有人推薦講推薦數，有人評過但沒人推薦就只講評過幾位——不把「0 位推薦」掛出來 */
export function TwBadge({ tw }: { tw?: TwStats }) {
  const t = useTheme();
  if (!tw?.n) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name={tw.up ? 'thumbs-up' : 'chatbubble-ellipses-outline'} size={13} color={t.primary} />
      <T variant="caption" color={t.primary} style={{ fontWeight: '800' }}>
        {tw.up ? `${tw.up} 位台灣旅客推薦` : `${tw.n} 位台灣旅客評過`}
      </T>
    </View>
  );
}

/** 店家頁的彙總：推薦／普通／不推的人數＋前幾名標籤。好的標籤酒紅、壞的灰：一眼分得出這家的優缺點 */
export function TwSummary({ tw }: { tw?: TwStats }) {
  const t = useTheme();
  if (!tw?.n) return <T variant="small" color={t.sub}>還沒有台灣旅客評過這家。去過的話，幫下一個人評一下。</T>;
  const pct = Math.round((tw.up / tw.n) * 100);
  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm }}>
        <T style={{ fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -0.5 }} color={t.heading}>{`${pct}%`}</T>
        <T variant="small" color={t.sub} style={{ marginBottom: 6 }}>{`推薦・${tw.n} 位台灣旅客評過`}</T>
      </View>
      <T variant="caption" color={t.sub}>{`推薦 ${tw.up}・普通 ${tw.ok}・不推 ${tw.down}`}</T>
      {tw.tags.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {tw.tags.map(([k, c]) => {
            const good = REVIEW_TAGS.find(x => x.key === k)?.good ?? true;
            return <Pill key={k} label={`${tagZh(k)} ${c}`} color={good ? t.primary : t.sub} bg={good ? t.primarySoft : t.surface2} />;
          })}
        </View>
      ) : null}
    </View>
  );
}

/**
 * 評價面板。一題推不推薦＋可複選標籤，送出就好——寫字的評論不做：沒人會在店門口打一段字，
 * 而且要審核內容。gain 是剛打卡拿到的 XP（從「我去過了」進來時才有），放在標題講。
 */
export function ReviewSheet({ shop, area, visible, gain, onClose, onDone }: {
  shop: HpShop; area: string; visible: boolean; gain?: number;
  onClose: () => void; onDone: (tw: TwStats | undefined) => void;
}) {
  const t = useTheme();
  const d = useData();
  const mine = d.progress.eats[shop.id];
  const [rec, setRec] = useState<EatRec | null>(mine?.rec ?? null);
  const [tags, setTags] = useState<string[]>(mine?.tags ?? []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => { if (visible) { setRec(mine?.rec ?? null); setTags(mine?.tags ?? []); setErr(''); } }, [visible]);

  const send = async () => {
    if (!rec) return;
    setBusy(true); setErr('');
    try {
      const tw = await submitReview(shop, area, rec, tags);
      d.setEatReview(shop.id, rec, tags);
      track('eats_review', { rec, tags: tags.length, again: !!mine?.rec, genre: shop.genreCode });
      onDone(tw);
    } catch (e: any) {
      setErr(e?.message ?? '評價暫時送不出去');
    } finally { setBusy(false); }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['bottom']}>
        <ScrollView contentContainerStyle={{ padding: space.xl, gap: space.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <T variant="caption" color={t.primary} style={{ flex: 1, fontWeight: '800' }}>
              {gain ? `打卡成功 +${gain} XP` : mine?.rec ? '改我的評價' : '台灣旅客評價'}
            </T>
            <Pressable tapId="美食評價・關閉" accessibilityRole="button" accessibilityLabel="關閉" onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color={t.ink} />
            </Pressable>
          </View>
          <T variant="title" style={{ letterSpacing: -0.3 }}>這家推薦給其他台灣人嗎？</T>
          <T variant="small" color={t.sub} numberOfLines={2}>{shop.name}</T>

          <View style={{ flexDirection: 'row', gap: space.sm }}>
            {(['up', 'ok', 'down'] as EatRec[]).map(r => {
              const on = rec === r;
              const icon = r === 'up' ? 'thumbs-up' : r === 'ok' ? 'remove-circle-outline' : 'thumbs-down';
              return (
                <Pressable key={r} tapId="美食評價・推不推" accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={REC_LABEL[r]}
                  onPress={() => setRec(r)}
                  style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, paddingVertical: space.lg, borderRadius: radius.lg,
                    backgroundColor: on ? t.primary : t.surface2, opacity: pressed ? 0.85 : 1 })}>
                  <Ionicons name={icon as any} size={26} color={on ? '#FFFFFF' : t.sub} />
                  <T variant="small" color={on ? '#FFFFFF' : t.ink} style={{ fontWeight: '700' }}>{REC_LABEL[r]}</T>
                </Pressable>
              );
            })}
          </View>

          <T variant="caption" color={t.sub} style={{ fontWeight: '700' }}>哪些是真的？（可以不選、可以複選）</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {REVIEW_TAGS.map(x => (
              <Chip key={x.key} label={x.zh} on={tags.includes(x.key)} tapId="美食評價・標籤"
                onPress={() => setTags(ts => (ts.includes(x.key) ? ts.filter(k => k !== x.key) : [...ts, x.key]))} />
            ))}
          </View>

          {err ? <T variant="small" color={t.danger}>{err}</T> : null}
          <Button label={rec ? '送出評價' : '先選推不推薦'} disabled={!rec} loading={busy} onPress={send} tapId="美食評價・送出" />
          <T variant="caption" color={t.faint} style={{ textAlign: 'center' }}>評價不會顯示你的名字，只會加進這家店的統計。</T>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
