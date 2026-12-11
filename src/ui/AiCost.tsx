import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T } from './index';
import { useTheme } from '../theme';
import { useData } from '../state/data';

/**
 * 「按這個會用 1 次 AI・今天還剩幾次」的小字。
 *
 * 會扣次數的按鈕旁邊一律掛這個：剩幾次原本只在首頁右上角看得到，
 * 在課程、讀物、會話裡按下去之前不知道要花次數，用完了才被升級面板擋住——
 * 那時候他會覺得是被設計來賣東西的。花之前講清楚，用完時才不意外。
 *
 * `free` 是這一下不扣的原因（快取命中、課後練習已經扣過…），有就改顯示它。
 * 剩餘次數是 null（這次開 App 還沒呼叫過 AI、也還沒同步）時只講「用 1 次」，不猜數字。
 */
export function aiCostText(left: number | null, n = 1) {
  return left === null ? `用 ${n} 次 AI` : `用 ${n} 次・今天剩 ${left}`;
}

export default function AiCost({ n = 1, free, color, center }: { n?: number; free?: string; color?: string; center?: boolean }) {
  const t = useTheme();
  const left = useData().progress.aiRemaining;
  const c = color ?? t.faint;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, justifyContent: center ? 'center' : 'flex-start' }}>
      <Ionicons name={free ? 'gift-outline' : 'sparkles-outline'} size={11} color={c} />
      <T variant="caption" color={c}>{free ?? aiCostText(left, n)}</T>
    </View>
  );
}
