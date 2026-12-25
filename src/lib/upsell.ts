/**
 * 額度用完時的升級引導（畫面在 ui/QuotaUpsell.tsx，掛在 navigation.tsx 最外層）。
 *
 * 為什麼集中在一個地方：AI 會話、會話分析、ゆい小考、單字本自己加單字都會撞到同一個上限，
 * 原本各自跳一個系統 Alert「明天再來吧」——那是免費的人最想要更多的一刻，
 * 卻只給他一個「好」可以按。各畫面各寫一份引導的話文案和規則很快就對不起來。
 *
 * 呼叫端：`if (quotaUpsell(e, 'chat')) return;`，回 false 時照舊顯示原本的錯誤
 * （不是額度錯誤、已經是會員、或面板還沒掛上）。
 */
export type UpsellKind = 'chat' | 'report' | 'quiz' | 'word' | 'explain' | 'photo';
export type UpsellReq = { kind: UpsellKind; onClose?: () => void };

let listener: ((r: UpsellReq) => boolean) | null = null;

export function onUpsell(fn: (r: UpsellReq) => boolean) {
  listener = fn;
  return () => { if (listener === fn) listener = null; };
}

/** e 是 lib/ai.ts 的 friendly() 丟出來的錯；只有帶 quota 旗標的才接 */
export function quotaUpsell(e: any, kind: UpsellKind, onClose?: () => void): boolean {
  if (!e?.quota || !listener) return false;
  return listener({ kind, onClose });
}
