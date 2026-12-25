import { View } from 'react-native';
import { T } from './index';
import { useTheme, radius } from '../theme';

const WEEK = ['日', '月', '火', '水', '木', '金', '土'];

/**
 * 一張撕頁日曆（日めくり）：深酒紅裝訂條（和首頁掛曆同色，黑不在品牌色裡）印月份、大數字是日期、下面是曜日。
 * 今日の日本原本的版面和流行語卡幾乎一樣（標籤＋明體大字＋箭頭），兩張疊在一起分不出是兩件事；
 * 日曆頁是一眼就認得出「這是日期」的形狀。
 *
 * **星期日和祝日的數字是紅的**，照日本實體日曆的慣例——看到紅字就知道那天放假，不用另外標。
 * 頁面不加邊框（theme 原則 5），用 surface2 墊底：它放在白卡裡，不墊會消失。
 */
export default function CalendarLeaf({ date, size = 'lg', holiday }: {
  date: string; size?: 'lg' | 'sm'; holiday?: boolean;
}) {
  const t = useTheme();
  const [y, m, d] = date.split('-').map(Number);
  const wd = new Date(y, m - 1, d).getDay();
  const red = holiday || wd === 0;
  const lg = size === 'lg';
  return (
    <View style={{ width: lg ? 88 : 54, borderRadius: lg ? radius.lg : radius.md, overflow: 'hidden', backgroundColor: t.surface2 }}>
      <View style={{ backgroundColor: t.shell, height: lg ? 26 : 18, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: lg ? 8 : 0 }}>
        {/* 裝訂孔：只有大的那張畫，小的畫了只是兩個看不清的點 */}
        {lg ? <View style={{ width: 5, height: 5, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.35)' }} /> : null}
        <T style={{ fontSize: lg ? 13 : 10, lineHeight: lg ? 16 : 13, fontWeight: '800', color: '#FFFFFF' }}>{`${m}月`}</T>
        {lg ? <View style={{ width: 5, height: 5, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.35)' }} /> : null}
      </View>
      <View style={{ alignItems: 'center', paddingTop: lg ? 4 : 1, paddingBottom: lg ? 10 : 5 }}>
        {/* 大字一定要一起給 lineHeight，不然會被 variant 的行高切掉 */}
        <T style={{ fontSize: lg ? 42 : 22, lineHeight: lg ? 50 : 27, fontWeight: '800', letterSpacing: -1, color: red ? t.primary : t.ink }}>
          {String(d)}
        </T>
        <T style={{ fontSize: lg ? 12 : 9, lineHeight: lg ? 15 : 11, fontWeight: '700', color: red ? t.primary : t.sub }}>
          {lg ? `${WEEK[wd]}曜日` : WEEK[wd]}
        </T>
      </View>
    </View>
  );
}
