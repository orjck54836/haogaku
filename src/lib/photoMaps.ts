import { useEffect, useState } from 'react';
import { requireOptionalNativeModule } from 'expo-modules-core';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { auth } from './firebase';
import { aiPhotoMap } from './ai';
import { wordMapById, type WordMap } from '../content/wordMaps';
import { samplePhotoMap, PHOTO_SHOWN, type PhotoMapBody } from '../content/photoMap';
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

export type Tier = 'guest' | 'free' | 'member';
/** 剩幾張是「哪個身分、哪個月」算出來的。綁定帳號或訂閱之後舊的數字就不算數，不記的話升級完還是顯示 0 */
type Left = { n: number; key: string };
type Store = { uid: string; list: PhotoMap[]; left: Left | null };
let store: Store = { uid: '', list: [], left: null };
const leftKey = (tier: Tier) => (tier === 'member' ? `member-${new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 7)}` : tier);
/** 只拿來顯示，擋不擋一律由後端決定 */
export function photosLeft(s: { left: Left | null }, tier: Tier) {
  if (s.left?.key === leftKey(tier)) return s.left.n;
  if (tier === 'member') return PHOTO_SHOWN.memberMonthly;
  // 訪客做過的那張，綁定之後還算在免費張數裡（後端同一個計數），不扣的話會多寫一張
  const used = tier === 'free' && s.left?.key === 'guest' ? PHOTO_SHOWN.guest - s.left.n : 0;
  return PHOTO_SHOWN[tier] - used;
}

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
  AsyncStorage.setItem(keyOf(next.uid), JSON.stringify({ list: next.list, left: next.left })).catch(() => {});
}

/** 換帳號要重讀：同一台手機兩個帳號，不能看到對方的照片 */
export async function loadPhotoMaps() {
  const uid = auth.currentUser?.uid ?? '';
  if (!uid || store.uid === uid) return;
  let v: any = null;
  try { v = JSON.parse((await AsyncStorage.getItem(keyOf(uid))) ?? 'null'); } catch { /* 壞掉就當沒有 */ }
  if (auth.currentUser?.uid !== uid || store.uid === uid) return;
  store = { uid, list: Array.isArray(v?.list) ? v.list : [], left: typeof v?.left?.n === 'number' ? v.left : null };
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

export type Picked = { uri: string; base64: string };
export type PickFail = 'cancelled' | 'denied' | 'unsupported' | 'failed';

/**
 * 相簿走系統挑選器，只拿得到他選的那一張，所以不必先要整個相簿的權限。
 * quality 0.35：手機原圖常常超過 4MB，上傳慢，而且辨識時本來就會縮小。
 */
export async function pickPhoto(from: 'camera' | 'library'): Promise<Picked | PickFail> {
  const P = picker();
  if (!P) return 'unsupported';
  try {
    if (from === 'camera') {
      const perm = await P.requestCameraPermissionsAsync();
      if (!perm.granted) return 'denied';
    }
    const o = { mediaTypes: ['images'], quality: 0.35, base64: true, exif: false };
    const r = from === 'camera' ? await P.launchCameraAsync(o) : await P.launchImageLibraryAsync(o);
    if (r.canceled || !r.assets?.length) return 'cancelled';
    const a = r.assets[0];
    return a.base64 ? { uri: a.uri, base64: a.base64 } : 'failed';
  } catch {
    return 'failed';
  }
}

/** 做一張。做成回 id；照片不適合回 reason（張數沒扣）；其他失敗照 lib/ai.ts 丟錯 */
export async function makePhotoMap(p: Picked, level: LevelId, tier: Tier): Promise<{ id: string } | { reason: string }> {
  await loadPhotoMaps();
  const uid = store.uid;
  const r = await aiPhotoMap(p.base64, level);
  // 等 AI 的時候換了帳號：結果不能存進別人那一份
  if (store.uid !== uid) return { reason: '帳號換了，請重新做一次' };
  if (!r.ok) { put({ ...store, left: { n: r.left, key: leftKey(tier) } }); return { reason: r.reason }; }
  const { ok, left, ...body } = r;
  const at = Date.now();
  const file = `${at}.jpg`;
  const d = dir();
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  await new File(p.uri).copy(new File(d, file));
  const list = [{ ...body, id: `${PREFIX}${at}`, at, file }, ...store.list];
  list.slice(MAX).forEach(dropFile);
  put({ uid, left: { n: left, key: leftKey(tier) }, list: list.slice(0, MAX) });
  return { id: `${PREFIX}${at}` };
}

/** 後端說張數用完了：手機記的剩餘張數可能是舊的（換過手機），一起改成 0 */
export const markPhotoUsedUp = (tier: Tier) => put({ ...store, left: { n: 0, key: leftKey(tier) } });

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
  store = { uid: '', list: [], left: null };
  listeners.forEach(f => f());
  if (uid) await AsyncStorage.removeItem(keyOf(uid)).catch(() => {});
}
