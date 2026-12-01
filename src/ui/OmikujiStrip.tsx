import { View } from 'react-native';
import { Pressable } from './Tap';
import { Ionicons } from '@expo/vector-icons';
import { T } from '.';
import { useTheme, space, fonts } from '../theme';
import { CHECKIN_XP, CHECKIN_SEVENTH_XP } from '../lib/rank';

/**
 * 首頁深色殼裡的「抽今天的籤」入口，長得和段位條同一家（半透明膠囊），
 * 但籤的小圖和右邊的獎勵用金色：一條白、一條金，掃過去分得出是兩件事。
 * 只在今天還沒抽時出現（HomeScreen 決定），所以不用處理「抽過了」的樣子。
 */
export default function OmikujiStrip({ sure, onPress }: { sure: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable tapId="首頁抽籤" accessibilityRole="button" accessibilityLabel="抽今天的御神籤" onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: space.sm,
        paddingVertical: 6, paddingLeft: 6, paddingRight: space.md, borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.08)', opacity: pressed ? 0.7 : 1,
      })}>
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: t.gold, alignItems: 'center', justifyContent: 'center' }}>
        <T style={{ fontSize: 14, lineHeight: 18, fontFamily: fonts.serif }} color="#231A08">籤</T>
      </View>
      <T style={{ fontSize: 14, fontFamily: fonts.serifMedium }} color="#FFFFFF">今日の運勢</T>
      <T style={{ flex: 1, fontSize: 13, fontWeight: '600' }} color="rgba(255,255,255,0.72)" numberOfLines={1}>抽今天的籤</T>
      <T style={{ fontSize: 12, fontWeight: '800' }} color={t.gold}>
        {sure ? `必中大吉 +${CHECKIN_SEVENTH_XP}` : `大吉 +${CHECKIN_XP.大吉}`}
      </T>
      <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.6)" />
    </Pressable>
  );
}
