import { View, Text } from 'react-native';
import { useTheme, radius } from '../theme';

/**
 * 排行榜上每個人的「實力」標籤：程度測驗的 CEFR，沒測過寫「未測」。
 *
 * XP 只代表「練了多久」，同樣 500 XP 的人可能一個是 A1、一個是 B2。
 * 挑排名賽對手時看的是實力，所以這個要和名字擺在一起。
 *
 * 「未測」刻意用虛線框、不留白：留白的話看起來像資料載入失敗，
 * 寫出來才會讓沒測的人意識到「大家都看得到我沒測」，自己去測。
 */
export default function CefrTag({ cefr }: { cefr?: string }) {
  const t = useTheme();
  const has = !!cefr;
  return (
    <View style={{
      paddingHorizontal: 7, height: 18, borderRadius: radius.pill, justifyContent: 'center',
      backgroundColor: has ? t.goldSoft : 'transparent',
      borderWidth: has ? 0 : 1, borderStyle: 'dashed', borderColor: t.faint,
    }}>
      <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: -0.1, color: has ? '#8A6418' : t.faint }}>
        {has ? cefr : '未測'}
      </Text>
    </View>
  );
}
