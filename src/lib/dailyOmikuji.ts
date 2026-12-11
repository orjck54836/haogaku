import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { today } from './date';
import { track } from './analytics';

/**
 * 每天第一次回到首頁時，自動把御神籤（簽到）打開。
 *
 * 原本只靠首頁「籤」那格變金色和「我的」的卡片，要他自己想到去點；
 * 簽到是每天回來的理由，藏在格子裡等於沒有。
 *
 * - **一天只自動開一次**（記在 AsyncStorage）：按返回不抽的人，再回首頁不會一直被拉回去——
 *   每回首頁都跳就是在擋路，格子還在那裡，想抽隨時點得到。
 * - **只在首頁觸發，而且停留一下才跳**：點通知進對話、新人設定完直接進第一堂課（lib/firstRun）
 *   都是一進來就馬上換頁，等一下再確認還在首頁，才不會兩邊搶著導頁。
 * - 回前景也檢查：App 開著過夜，隔天切回來也算「當天第一次打開」。
 *
 * 漏斗：`omikuji_auto` → `checkin`。
 */
const KEY = 'omikujiAutoDay';
const SETTLE_MS = 700;

export function useDailyOmikuji(route: string | null, checkedInToday: boolean, open: () => void) {
  // 回前景時讓 effect 重跑一次：日期可能已經換了，但 route 和 checkedInToday 都沒變
  const [wake, setWake] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => { if (s === 'active') setWake(n => n + 1); });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (route !== 'Home' || checkedInToday) return;
    let off = false;
    const day = today();
    const timer = setTimeout(async () => {
      const last = await AsyncStorage.getItem(KEY).catch(() => null);
      if (off || last === day) return;
      await AsyncStorage.setItem(KEY, day).catch(() => {});
      if (off) return;
      track('omikuji_auto', {});
      open();
    }, SETTLE_MS);
    // 換頁了就取消：route 一變這個 effect 就會清掉計時器
    return () => { off = true; clearTimeout(timer); };
  }, [route, checkedInToday, wake]);
}
