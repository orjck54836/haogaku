import { View, Text } from 'react-native';
import { Pressable } from './Tap';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { T } from './index';
import { useTheme, space, radius, fonts } from '../theme';
import { useData } from '../state/data';
import { useIncomingCount } from '../lib/arena';
import { jlptLabel } from '../lib/placement';
import { RootStack } from '../navigation';
import PhotoBlock from './PhotoBlock';
import Glow from './Glow';
import { uiPhotos } from './images';

/**
 * 程度測驗＋排名賽並排的兩張墨色卡，掛在首頁功能一覽正下方。
 *
 * 這兩個原本只藏在二層：測驗在日檢頁和「我的 → 學習設定」，排名賽在排行榜的第二個分頁，
 * 實測沒人找得到。它們是「會想點來玩玩」的東西，不是設定，所以要在首頁第一屏露出。
 *
 * 用墨色不用酒紅：首頁的飽和色塊已經給了「下一站」，再一塊酒紅會搶走下一堂課的份量；
 * 墨底在白面板上一樣跳得出來，又不違反「一個畫面一塊飽和色」。
 * 兩張並排而不是兩列：直排的話白面板第一屏會被推掉一大段。
 *
 * **排名賽那張平常不出現，只有收到戰帖時才掛**（2026-12-15）：30 天 4 場、0 場結算、3 場過期——
 * 活躍的人太少，發出去的戰帖等不到人應戰，首頁第一屏給它一整格是在推一個玩不起來的東西。
 * 有人下戰帖時還是要看得到（不應戰就過期）。入口另外留在「我的」酒紅卡和排行榜分頁。
 */
export default function ChallengeCards({ style, hidePlacement }: {
  style?: object;
  /** 首頁上方已經掛著「去測驗」提示時藏掉測驗那張：同一個功能在首頁只出現一次 */
  hidePlacement?: boolean;
}) {
  const t = useTheme();
  const d = useData();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const battles = useIncomingCount();
  const p = d.progress.placement;
  // 兩張都不用掛的時候整塊拿掉，不然白面板上會留一段 marginTop 的空白
  if (hidePlacement && !battles) return null;

  return (
    <View style={[{ flexDirection: 'row', gap: space.md }, style]}>
      {hidePlacement ? null : <Tile
        tapId="首頁｜程度測驗"
        label={p ? `日語程度 ${p.cefr}，再測一次` : '程度測驗'}
        icon="speedometer"
        photo={uiPhotos.placement}
        eyebrow="程度測驗"
        big={p ? p.cefr : '測測看'}
        sub={p ? `約 ${p.vocab.toLocaleString()} 字 · ${jlptLabel(p.vocab)}` : '20 題測出詞彙量'}
        onPress={() => nav.navigate('Placement', { from: 'home' })}
        glow={!p}
      />}
      {battles ? <Tile
        tapId="首頁｜排名賽"
        label={battles ? `排名賽，${battles} 封戰帖` : '排名賽'}
        icon="flash"
        photo={uiPhotos.arena}
        eyebrow="排名賽"
        big={battles ? `${battles} 封戰帖` : '單字對決'}
        sub={battles ? '3 天內要應戰' : '挑戰榜上的人搶勝點'}
        badge={battles ? '戰' : undefined}
        onPress={() => nav.navigate('Leaderboard', { tab: 'arena' })}
      /> : null}
    </View>
  );

  function Tile({ tapId, label, icon, photo, eyebrow, big, sub, badge, onPress, glow }: {
    tapId: string; label: string; icon: keyof typeof Ionicons.glyphMap; photo: number; eyebrow: string;
    big: string; sub: string; badge?: string; onPress: () => void;
    /** 還沒測過的人：外圍一圈呼吸的金光，提醒這張還沒點過 */
    glow?: boolean;
  }) {
    return (
      <Pressable tapId={tapId} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
        style={({ pressed }) => ({
          flex: 1, opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }],
        })}>
        {/* 照片墊在墨色遮罩下：只有一片黑太像空白的按鈕，看不出點進去是什麼 */}
        <Glow on={!!glow} radius={radius.lg}>
        <PhotoBlock photo={photo} tint={t.ink} opacity={0.62} radius={radius.lg} style={{ padding: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ width: 32, height: 32, borderRadius: radius.pill, backgroundColor: 'rgba(217,164,65,0.18)',
            alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={icon} size={17} color={t.gold} />
          </View>
          {badge ? (
            <View style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: radius.pill,
              backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>{badge}</Text>
            </View>
          ) : <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.5)" />}
        </View>
        <T variant="caption" color="rgba(255,255,255,0.6)" style={{ marginTop: space.md }}>{eyebrow}</T>
        <Text numberOfLines={1} adjustsFontSizeToFit
          style={{ marginTop: 2, fontFamily: fonts.serifMedium, fontSize: 22, color: '#FFFFFF', letterSpacing: -0.3 }}>
          {big}
        </Text>
        <T variant="caption" color="rgba(255,255,255,0.8)" numberOfLines={1} style={{ marginTop: 4 }}>{sub}</T>
        </PhotoBlock>
        </Glow>
      </Pressable>
    );
  }
}
