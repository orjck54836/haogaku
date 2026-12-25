import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Image, ImageSourcePropType, Linking, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../ui/Tap';
import { Screen, T, Button, SectionTitle } from '../ui';
import { topicPhotos } from '../ui/images';
import { useTheme, space, radius, shadows } from '../theme';
import { useData } from '../state/data';
import { useAuth } from '../state/auth';
import { quotaUpsell } from '../lib/upsell';
import { track } from '../lib/analytics';
import { usePhotoMaps, photoUri, pickPhoto, makePhotoMap, markPhotoUsedUp, photosLeft, photoPickerSupported, hasPhotoConsent, givePhotoConsent, SAMPLE_ID, type Picked } from '../lib/photoMaps';
import { samplePhotoMap, SAMPLE_PHOTO } from '../content/photoMap';
import type { StackProps } from '../navigation';

/**
 * 拍照變圖鑑：做新的＋我做過的。
 * 漏斗：photomap_shown → photomap_pick {from} → photomap_done {n, ms}（n 是第幾張）→ photomap_share_open → photomap_shared。
 * 最要看的是 n ≥ 2 的人數：做第二張才代表好玩，第一張只是好奇。
 */
export default function PhotoMapsScreen({ navigation }: StackProps<'PhotoMaps'>) {
  const t = useTheme();
  const d = useData();
  const a = useAuth();
  const { width } = useWindowDimensions();
  const maps = usePhotoMaps();
  const [making, setMaking] = useState<string | null>(null);
  const tier = d.member ? 'member' as const : a.isGuest ? 'guest' as const : 'free' as const;
  const left = photosLeft(maps, tier);
  const tileW = Math.floor((width - space.xl * 2 - space.md) / 2);

  useEffect(() => { track('photomap_shown', { have: maps.list.length }); }, []);

  // 製作中佔滿整頁、藏掉返回鈕：中途離開的話張數扣了、圖鑑卻不知道跑去哪
  useLayoutEffect(() => { navigation.setOptions({ headerShown: !making, gestureEnabled: !making }); }, [making]);
  const usedUp = () => {
    if (quotaUpsell({ quota: true }, 'photo')) return;
    Alert.alert('這個月的張數做完了', '下個月 1 號會自動補滿，做過的都還在。');
  };

  async function go(from: 'camera' | 'library') {
    if (left === 0) { usedUp(); return; }
    if (!(await hasPhotoConsent())) {
      const yes = await new Promise<boolean>(ok => Alert.alert('照片會傳給 AI 辨識',
        '你選的那張照片，會傳給 Anthropic 的 AI（Claude）找出裡面的東西。我們的伺服器不會保存照片，圖鑑只存在這台手機。\n\n請不要傳證件，或別人的臉。',
        [{ text: '先不要', style: 'cancel', onPress: () => ok(false) }, { text: '同意，開始', onPress: () => ok(true) }]));
      track('photomap_consent', { yes: yes ? 1 : 0 });
      if (!yes) return;
      await givePhotoConsent();
    }
    const p = await pickPhoto(from);
    if (p === 'cancelled') return;
    if (p === 'denied') {
      Alert.alert('沒有相機權限', '可以改從相簿挑，或到設定打開相機。', [{ text: '好', style: 'cancel' }, { text: '去設定', onPress: () => Linking.openSettings() }]);
      return;
    }
    if (typeof p === 'string') {
      Alert.alert(from === 'camera' ? '相機打不開' : '照片讀不到', from === 'camera' ? '改從相簿挑一張試試。' : '換一張試試。');
      return;
    }
    track('photomap_pick', { from });
    run(p);
  }

  async function run(p: Picked) {
    setMaking(p.uri);
    const t0 = Date.now();
    // 至少停一下再收：相簿還在往下滑的時候就跳提示，iOS 會整個 App 卡成黑畫面（張數用完、沒網路都是秒回）
    const settle = () => new Promise(ok => setTimeout(ok, Math.max(0, 1200 - (Date.now() - t0))));
    try {
      const r = await makePhotoMap(p, d.profile.startLevel, tier);
      await settle();
      if ('reason' in r) {
        track('photomap_rejected');
        setMaking(null);
        Alert.alert('這張做不成圖鑑', `${r.reason}\n\n沒有扣張數。`);
        return;
      }
      track('photomap_done', { n: maps.list.length + 1, ms: Date.now() - t0 });
      setMaking(null);
      navigation.navigate('PhotoMap', { id: r.id, fresh: true });
    } catch (e: any) {
      await settle();
      setMaking(null);
      if (e?.quota) { markPhotoUsedUp(tier); usedUp(); return; }
      track('photomap_failed');
      Alert.alert('沒有做成', e?.message ?? '請再試一次', [{ text: '先不用', style: 'cancel' }, { text: '用同一張再試', onPress: () => run(p) }]);
    }
  }

  if (making) return <Making uri={making} />;

  return (
    <Screen edges={['bottom']}>
      <T variant="title">拍什麼都能變成你的圖鑑</T>
      <T color={t.sub} style={{ marginTop: space.sm }}>早餐、書桌、路上的風景都可以。ゆい會從照片裡認出 12 個日文詞，再幫你寫一句日文。</T>

      {photoPickerSupported() ? (
        <>
          <Button label="拍一張" icon="camera" style={{ marginTop: space.xl }} tapId="拍照圖鑑・拍照" onPress={() => go('camera')} />
          <Button label="從相簿挑" icon="images-outline" variant="secondary" style={{ marginTop: space.sm }} tapId="拍照圖鑑・相簿" onPress={() => go('library')} />
          <T variant="small" color={t.sub} style={{ marginTop: space.md, textAlign: 'center' }}>
            {left === 0 ? (tier === 'member' ? '這個月的張數做完了，下個月 1 號補滿' : '免費的張數做完了，做過的都還在')
              : tier === 'member' ? `這個月還能做 ${left} 張` : `免費還能做 ${left} 張，不會用到每天的 AI 次數`}
          </T>
          <T variant="caption" color={t.faint} style={{ marginTop: 4, textAlign: 'center' }}>
            照片會傳給 AI 辨識，我們不會留存。請不要拍證件和別人的臉。
          </T>
        </>
      ) : <T color={t.sub} style={{ marginTop: space.lg }}>這個版本還不能選照片，更新 App 之後就可以用了。</T>}

      <SectionTitle title={maps.list.length ? '我的圖鑑' : '先看看會做出什麼'} ja="ずかん" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: -space.sm }}>
        {maps.list.map(m => (
          <Tile key={m.id} w={tileW} title={m.title} sub={learned(d.progress.mapQuiz[m.id]?.ok.length, m.words.length)} photo={{ uri: photoUri(m) }}
            tapId="拍照圖鑑・打開" onPress={() => navigation.navigate('PhotoMap', { id: m.id })} />
        ))}
        <Tile w={tileW} title={samplePhotoMap.title} sub="範例" photo={topicPhotos[SAMPLE_PHOTO]!}
          tapId="拍照圖鑑・範例" onPress={() => navigation.navigate('PhotoMap', { id: SAMPLE_ID })} />
      </View>
      {maps.list.length ? <T variant="caption" color={t.faint} style={{ marginTop: space.lg }}>圖鑑只存在這台手機，換手機或刪掉 App 就會不見。收藏進單字本的詞會跟著帳號走。</T> : null}
    </Screen>
  );
}

const learned = (ok: number | undefined, n: number) => (ok ? `學會 ${ok} / ${n}` : `${n} 個詞`);

function Tile({ w, title, sub, photo, tapId, onPress }: { w: number; title: string; sub: string; photo: ImageSourcePropType; tapId: string; onPress: () => void }) {
  const t = useTheme();
  const h = Math.round(w * 1.15);
  return (
    <Pressable tapId={tapId} accessibilityRole="button" accessibilityLabel={`${title}圖鑑`} onPress={onPress}
      style={({ pressed }) => ({ ...shadows.sm, borderRadius: radius.lg, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ width: w, height: h, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: t.shell }}>
        <Image source={photo} resizeMode="cover" style={{ width: w, height: h }} />
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,16,18,0.55)', paddingHorizontal: space.md, paddingVertical: space.sm }}>
          <T variant="heading" color="#FFFFFF" numberOfLines={1} style={{ fontSize: 16 }}>{title}</T>
          <T variant="caption" color="rgba(255,255,255,0.8)">{sub}</T>
        </View>
      </View>
    </Pressable>
  );
}

const LINES = ['ゆい在看你的照片…', '這個東西日文叫什麼呢…', '幫你挑日本人真的會說的詞…', '再寫一句日文就好了…'];

/**
 * 等 AI 的那幾秒：掃描線在他的照片上來回，看得出正在做事。空白的轉圈圈會讓人以為卡住。
 * **不要包成 Modal**：剛從相簿回來就開、失敗又秒關，iOS 會卡成全黑（實際踩過）。
 */
function Making({ uri }: { uri: string }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const size = Math.min(width - space.xl * 2, 340);
  const v = useRef(new Animated.Value(0)).current;
  const [i, setI] = useState(0);
  useEffect(() => {
    const move = (toValue: number) => Animated.timing(v, { toValue, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([move(1), move(0)]));
    loop.start();
    const timer = setInterval(() => setI(n => Math.min(n + 1, LINES.length - 1)), 2600);
    return () => { loop.stop(); clearInterval(timer); };
  }, [uri]);
  return (
    <View style={{ flex: 1, backgroundColor: t.shell, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size, height: size, borderRadius: radius.xl, overflow: 'hidden' }}>
        <Image source={{ uri }} resizeMode="cover" style={{ width: size, height: size }} />
        <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 4, backgroundColor: t.gold,
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, size - 4] }) }] }} />
      </View>
      <T variant="heading" color="#FFFFFF" style={{ marginTop: space.xl }}>{LINES[i]}</T>
      <T variant="small" color="rgba(255,255,255,0.7)" style={{ marginTop: space.sm }}>大約十秒</T>
    </View>
  );
}
