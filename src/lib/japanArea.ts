import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EAT_AREAS, areaByCode } from '../content/eats';

/**
 * 「在日本」所有工具共用的地區：選一次，美食、之後的警報和電車都跟著用。
 * 專門的 App 各自要你選一次地區，這是整合起來真正省事的地方。
 *
 * 用模組層的狀態＋訂閱，不放 data.tsx：它不必同步到雲端（換手機重選一次就好），
 * 而總入口和美食頁會同時開在堆疊裡，在美食頁換了地區，按返回時總入口要已經是新的。
 *
 * 舊 key `eats.area` 是美食頁先上線時存的，讀不到新 key 就沿用它，選過的人不必重選。
 */
const KEY = 'japan.area';
const OLD_KEY = 'eats.area';

let current: string | null = null;
let loading: Promise<void> | null = null;
const subs = new Set<(a: string) => void>();

function load() {
  if (!loading) {
    loading = AsyncStorage.multiGet([KEY, OLD_KEY])
      .then(([[, v], [, old]]) => {
        const pick = [v, old].find(x => x && areaByCode(x));
        current = pick ?? EAT_AREAS[0].code;
      })
      .catch(() => { current = EAT_AREAS[0].code; })
      .then(() => subs.forEach(f => f(current!)));
  }
  return loading;
}

export function setJapanArea(code: string) {
  if (!areaByCode(code)) return;
  current = code;
  subs.forEach(f => f(code));
  AsyncStorage.setItem(KEY, code).catch(() => {});
}

/** 讀完 AsyncStorage 之前是 null：畫面要等它，不然會先用東京查一次再換掉 */
export function useJapanArea(): [string | null, (code: string) => void] {
  const [area, setArea] = useState<string | null>(current);
  useEffect(() => {
    subs.add(setArea);
    if (current) setArea(current); else load();
    return () => { subs.delete(setArea); };
  }, []);
  return [area, setJapanArea];
}
