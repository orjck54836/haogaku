import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from './Tap';
import { T, Card } from '.';
import SaveButton from './SaveButton';
import { useTheme, space, radius, fonts } from '../theme';
import { speakJa } from '../lib/speech';
import { track } from '../lib/analytics';
import { useEffect } from 'react';
import cultureJson from '../content/generated/culture.json';

/**
 * 課程完成頁的「文化小知識」，內容由 scripts/generate-culture.ts 產生。
 *
 * 放在完成頁、不當成課程裡的一步：後台的課程漏斗是用「第幾步／總步數」算流失的，
 * 多插一步的話新舊兩版的總步數對不上，那一陣子的漏斗會整個歪掉。
 * 也剛好是個獎勵——上完才看得到，而且每堂不一樣。
 *
 * 只看主題和類型，不分程度：文化事實不因初級進階而不同（見產生腳本檔頭）。
 * 沒有資料的主題（還沒產生、或不是主題課）整張不出現。
 */
type Tip = { title: string; body: string; ja?: string; reading?: string; zh?: string };
const tips = cultureJson as Record<string, Tip>;

export function cultureTipFor(topicId?: string, kind?: string): Tip | null {
  if (!topicId || !kind) return null;
  return tips[`${topicId}|${kind}`] ?? null;
}

export default function CultureTip({ topicId, kind, source }: { topicId?: string; kind?: string; source: string }) {
  const t = useTheme();
  const tip = cultureTipFor(topicId, kind);
  useEffect(() => { if (tip) track('culture_tip_shown', { topic: topicId ?? '', kind: kind ?? '' }); }, []);
  if (!tip) return null;
  return (
    <Card style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name="sparkles" size={14} color={t.gold} />
        <T variant="caption" color={t.sub} style={{ fontWeight: '700' }}>文化小知識</T>
      </View>
      <T variant="heading" style={{ letterSpacing: -0.3 }}>{tip.title}</T>
      <T variant="small" color={t.ink} style={{ lineHeight: 22 }}>{tip.body}</T>
      {tip.ja ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: t.goldSoft,
          borderRadius: radius.lg, paddingVertical: space.sm, paddingHorizontal: space.md, marginTop: space.xs }}>
          <Pressable tapId="小知識唸日文" accessibilityRole="button" accessibilityLabel="播放日文" onPress={() => speakJa(tip.ja!)}
            style={{ flex: 1 }} hitSlop={6}>
            <T style={{ fontSize: 17, lineHeight: 24, fontFamily: fonts.serifMedium }} color={t.heading}>{tip.ja}</T>
            {/* 讀音和詞形一樣（假名詞）就不重複印一次 */}
            {tip.reading && tip.reading !== tip.ja ? <T variant="caption" color={t.sub}>{tip.reading}</T> : null}
            {tip.zh ? <T variant="caption" color={t.sub}>{tip.zh}</T> : null}
          </Pressable>
          <Ionicons name="volume-high-outline" size={18} color={t.primary} />
          <SaveButton ja={tip.ja} kana={tip.reading !== tip.ja ? tip.reading : undefined} zh={tip.zh} source={source} compact />
        </View>
      ) : null}
    </Card>
  );
}
