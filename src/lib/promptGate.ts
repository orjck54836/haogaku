/**
 * 自己跳出來的視窗一次只准一個。
 *
 * iOS 上兩個 Modal 同時要打開，第二個會打不開卻以為自己開著；就算打得開，
 * 一進 App 連關兩個視窗也很煩。更新提醒和會員試用都是停在分頁上就會跳，先搶到的先跳，
 * 另一個等下次換頁再試。
 */
let holder: string | null = null;
export function claimPrompt(name: string): boolean {
  if (holder && holder !== name) return false;
  holder = name;
  return true;
}
export function releasePrompt(name: string) { if (holder === name) holder = null; }
