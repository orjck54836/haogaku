import { useEffect, useState } from 'react';
import { requireOptionalNativeModule } from 'expo-modules-core';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { auth } from './firebase';
import { aiPhotoMap } from './ai';
import { wordMapById, type WordMap } from '../content/wordMaps';
import { samplePhotoMap, type PhotoMapBody } from '../content/photoMap';
import type { LevelId } from '../content/types';

/**
 * 我做的拍照圖鑑。**照片和圖鑑只存在這台手機**，不上傳雲端：
 * 照片是他的房間、他的早餐，能不收就不收；代價是換手機或刪 App 就沒了，畫面上要講清楚。
 *
 * 不放進 data.tsx 的 progress：那份每次加 XP 都整份重寫、同步上雲端，圖鑑放進去等於每次都重傳。
 * 測驗成績照樣記在 progress.mapQuiz（key 是這裡的 id），所以小考和複習都接得上。
 */
export type PhotoMap = PhotoMapBody & {
  id: string; at: number;
  /** 只存檔名：iOS 更新 App 之後資料夾的絕對路徑會變，存整條路徑照片就全部不見 */
  file: string;
};

const PREFIX = 'photo-';
export const SAMPLE_ID = 'sample';
const MAX = 60;

type Store = { uid: string; list: PhotoMap[] };
let store: Store = { uid: '', list: [] };

/**
 * 照片要傳給第三方 AI，第一次一定要先講清楚傳給誰、拿到同意才開相機或相簿（App Store 5.1.2）。
 * 記在這台手機：同意一次就好，每張都問會變成無意識地按掉。
 */
const CONSENT = '@hg/photoMaps/consent';
export const hasPhotoConsent = async () => (await AsyncStorage.getItem(CONSENT).catch(() => null)) === '1';
export const givePhotoConsent = () => AsyncStorage.setItem(CONSENT, '1').catch(() => {});
const listeners = new Set<() => void>();
const keyOf = (uid: string) => `@hg/photoMaps/${uid}`;

function put(next: Store) {
  store = next;
  listeners.forEach(f => f());
  AsyncStorage.setItem(keyOf(next.uid), JSON.stringify({ list: next.list })).catch(() => {});
}

/** 換帳號要重讀：同一台手機兩個帳號，不能看到對方的照片 */
export async function loadPhotoMaps() {
  const uid = auth.currentUser?.uid ?? '';
  if (!uid || store.uid === uid) return;
  let v: any = null;
  try { v = JSON.parse((await AsyncStorage.getItem(keyOf(uid))) ?? 'null'); } catch { /* 壞掉就當沒有 */ }
  if (auth.currentUser?.uid !== uid || store.uid === uid) return;
  store = { uid, list: Array.isArray(v?.list) ? v.list : [] };
  listeners.forEach(f => f());
}

export function usePhotoMaps() {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump(n => n + 1);
    listeners.add(f);
    loadPhotoMaps();
    return () => { listeners.delete(f); };
  }, []);
  return store;
}

const dir = () => new Directory(Paths.document, 'photo-maps');
export const photoUri = (m: PhotoMap) => new File(dir(), m.file).uri;
export const photoMapById = (id: string) => store.list.find(m => m.id === id);

/** 內建圖鑑和拍照圖鑑用同一個入口找，測驗和ゆい小考才不必知道有兩種 */
export function anyMapById(id: string): WordMap | undefined {
  const m = id === SAMPLE_ID ? samplePhotoMap : photoMapById(id);
  if (!m) return wordMapById(id);
  return { id, title: m.title, ja: m.ja, photo: '', free: true, added: '', words: m.words.map(w => [w.ja, w.kana, w.zh] as const) };
}

// ---------- 挑照片 ----------

let cached: any | null | undefined;
function picker(): any | null {
  if (cached !== undefined) return cached;
  // 先探原生模組再 require（CLAUDE.md「新裝的原生模組不要頂層 import」）
  try { cached = requireOptionalNativeModule('ExponentImagePicker') ? require('expo-image-picker') : null; } catch { cached = null; }
  return cached;
}
export const photoPickerSupported = () => !!picker();

/** 縮照片用的，1.1.1（build 39）起才有。更舊的安裝檔沒有這個原生模組，退回只壓畫質 */
let shrinker: any | null | undefined;
function manipulator(): any | null {
  if (shrinker !== undefined) return shrinker;
  try { shrinker = requireOptionalNativeModule('ExpoImageManipulator') ? require('expo-image-manipulator') : null; } catch { shrinker = null; }
  return shrinker;
}

/** 辨識夠用、分享圖卡（1080 寬）也不會糊的長邊 */
const LONG_SIDE = 1600;

async function shrink(M: any, a: { uri: string; width: number; height: number }): Promise<Picked> {
  const ctx = M.ImageManipulator.manipulate(a.uri);
  // 只給一邊，另一邊照比例；本來就小的不放大
  if (Math.max(a.width, a.height) > LONG_SIDE) ctx.resize(a.width >= a.height ? { width: LONG_SIDE } : { height: LONG_SIDE });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ base64: true, compress: 0.4, format: M.SaveFormat.JPEG });
  if (!out.base64) throw new Error('no base64');
  return { uri: out.uri, base64: out.base64 };
}

export type Picked = { uri: string; base64: string };
export type PickFail = 'cancelled' | 'denied' | 'unsupported' | 'failed';

/**
 * 相簿走系統挑選器，只拿得到他選的那一張，所以不必先要整個相簿的權限。
 *
 * 先縮到長邊 1600 再傳：一千兩百萬畫素的原圖壓到 0.35 還有 1.6MB，在手機熱點上實測會傳到一半斷線。
 * 沒有縮圖模組的舊安裝檔只能靠 quality 0.2 壓到約 1MB。有縮圖時挑選器給原圖，免得壓兩次。
 */
export async function pickPhoto(from: 'camera' | 'library'): Promise<Picked | PickFail> {
  const P = picker();
  if (!P) return 'unsupported';
  try {
    if (from === 'camera') {
      const perm = await P.requestCameraPermissionsAsync();
      if (!perm.granted) return 'denied';
    }
    const M = manipulator();
    const o = { mediaTypes: ['images'], quality: M ? 1 : 0.2, base64: !M, exif: false };
    const r = from === 'camera' ? await P.launchCameraAsync(o) : await P.launchImageLibraryAsync(o);
    if (r.canceled || !r.assets?.length) return 'cancelled';
    const a = r.assets[0];
    if (M) return await shrink(M, a);
    return a.base64 ? { uri: a.uri, base64: a.base64 } : 'failed';
  } catch {
    return 'failed';
  }
}

/** 做一張。做成回 id；照片不適合回 reason（次數已經還了）；其他失敗照 lib/ai.ts 丟錯 */
export async function makePhotoMap(p: Picked, level: LevelId, onRemaining: (n: number) => void): Promise<{ id: string } | { reason: string }> {
  await loadPhotoMaps();
  const uid = store.uid;
  const r = await aiPhotoMap(p.base64, level);
  // 等 AI 的時候換了帳號：結果不能存進別人那一份
  if (store.uid !== uid) return { reason: '帳號換了，請重新做一次' };
  onRemaining(r.remaining);
  if (!r.ok) return { reason: r.reason };
  const { ok, remaining, ...body } = r;
  const at = Date.now();
  const file = `${at}.jpg`;
  const d = dir();
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  await new File(p.uri).copy(new File(d, file));
  const list = [{ ...body, id: `${PREFIX}${at}`, at, file }, ...store.list];
  list.slice(MAX).forEach(dropFile);
  put({ uid, list: list.slice(0, MAX) });
  return { id: `${PREFIX}${at}` };
}

function dropFile(m: PhotoMap) {
  try { const f = new File(dir(), m.file); if (f.exists) f.delete(); } catch { /* 孤兒檔最多佔幾百 KB */ }
}

export function removePhotoMap(id: string) {
  const m = photoMapById(id);
  if (!m) return;
  dropFile(m);
  put({ ...store, list: store.list.filter(x => x.id !== id) });
}

/** 刪除帳號時清掉這台手機上的照片和圖鑑 */
export async function clearPhotoMaps() {
  await loadPhotoMaps();
  store.list.forEach(dropFile);
  const { uid } = store;
  store = { uid: '', list: [] };
  listeners.forEach(f => f());
  if (uid) await AsyncStorage.removeItem(keyOf(uid)).catch(() => {});
}
