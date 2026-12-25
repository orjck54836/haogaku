import { useEffect } from 'react';
import { View, Text } from 'react-native';
import { Pressable } from './Tap';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { T } from './index';
import { useTheme, space, radius, fonts } from '../theme';
import { useData } from '../state/data';
import { RootStack } from '../navigation';
import PhotoBlock from './PhotoBlock';
import { topicPhotos } from './images';
import { track } from '../lib/analytics';

/**
 * 首頁的「在日本」入口（2026-12-20 從日本美食卡換過來）。
 *
 * 日本才有的服務會一個個加進來（美食、之後的警報、電車…），每個都在首頁開一張卡的話首頁會被塞爆，
 * 也違反「每個功能在首頁只出現一次」。所以首頁只有這一張，點進去才分工具。
 *
 * 不做成功能一覽的第九格：那八格刻意長得一模一樣（理由見 HomeCalendar），塞進去等於藏起來，
 * 而這是「沒有要學日文的人也想下載」的那一個，第一屏就要看得出來。
 * 樣式跟程度測驗卡同一套（墨色平光蓋照片），一個畫面只留酒紅「下一站」那一塊飽和色。
 *
 * 副標**只寫已經做好的工具**，不預告還沒做的。去過或收藏過店的人換成他自己的數字——
 * 同一張卡每個人看到的不一樣，才不會被當成廣告滑掉。照片和總入口頁首的地區卡同一張，點進去接得上。
 */
export default function HomeJapan({ style }: { style?: object }) {
  const t = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const eats = Object.values(useData().progress.eats);
  const visited = eats.filter(e => e.visits > 0).length;
  const saved = eats.filter(e => e.saved).length;
  const sub = visited || saved
    ? [visited ? `去過 ${visited} 家店` : '', saved ? `想去 ${saved} 家` : ''].filter(Boolean).join('・')
    : '找餐廳、進店小抄，到了現場要說的話';

  useEffect(() => { track('japan_link_shown', { where: 'home' }); }, []);

  return (
    <Pressable tapId="首頁・在日本" accessibilityRole="button" accessibilityLabel={`在日本，${sub}`}
      onPress={() => nav.navigate('Japan', { from: 'home' })}
      style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }, style]}>
      <PhotoBlock photo={topicPhotos.directions!} tint={t.ink} opacity={0.55} radius={radius.lg}
        style={{ padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <T variant="caption" color="rgba(255,255,255,0.65)">在日本・旅の道具</T>
          <Text numberOfLines={1} adjustsFontSizeToFit
            style={{ marginTop: 2, fontFamily: fonts.serifMedium, fontSize: 22, color: '#FFFFFF', letterSpacing: -0.3 }}>
            去日本要用的，都在這
          </Text>
          <T variant="caption" color="rgba(255,255,255,0.85)" numberOfLines={1} style={{ marginTop: 4 }}>{sub}</T>
        </View>
        <View style={{ width: 44, height: 44, borderRadius: radius.pill, backgroundColor: t.gold,
          alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="compass" size={22} color={t.ink} />
        </View>
      </PhotoBlock>
    </Pressable>
  );
}
