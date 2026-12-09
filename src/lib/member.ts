import { useData } from '../state/data';

/**
 * 是不是訂閱會員（標準版或高級版），會員專區的內容照這個開。
 * 判斷寫在 `state/data.tsx` 的 `member`（單字本鎖會員單字也用同一個值），這裡只是捷徑。
 *
 * 這是軟鎖：會員內容打包在 App 裡，改過 client 的人看得到。
 * 能接受是因為它沒有成本——真正花錢的 AI 和語音額度一律由後端讀 entitlements 決定，
 * 不要拿這個函式去判斷任何要花錢的東西。
 */
export function useMember(): boolean {
  return useData().member;
}
