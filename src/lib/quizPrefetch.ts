import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';
import { LevelId } from '../content/types';

/**
 * ゆい小考的預先出題（後端見 functions 的 aiQuiz `prefetch`）。
 *
 * 打開小考原本要等冷啟動加模型出 5 題，使用者回報「載入太久」。
 * 邀請一出現就先在背景出好，打開時後端直接回存好的那份（那時才扣額度）。
 *
 * 一次開 App 只送一次：後端一天也只肯預產兩份，多送只是多叫醒容器。
 * 失敗一律吞掉——這只是加速，打開時照原本的路出題。
 */
type Material = { kind: string; text: string }[];
let pending: Promise<unknown> | null = null;
let sentKey = '';

export function prefetchQuiz(level: LevelId, goal: string, material: Material) {
  if (material.length < 3) return;
  // 素材變了（剛收藏新字）才值得再送：後端對不上 hash 就用不到舊的那份
  const key = JSON.stringify([level, material]);
  if (key === sentKey) return;
  sentKey = key;
  pending = httpsCallable(functions, 'aiQuiz', { timeout: 60_000 })({ level, goal, material, prefetch: true })
    .catch(() => {})
    .finally(() => { pending = null; });
}

/**
 * 打開小考時先等還在跑的預產：邀請出現後馬上點進來的人（最常見），
 * 不等的話會另外再出一份，兩份並排跑反而比只等一份還慢，也多花一次錢。
 */
export async function waitQuizPrefetch() {
  if (pending) await pending;
}
