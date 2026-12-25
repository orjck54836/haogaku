import { useEffect, useRef, useState } from 'react';
import { Alert, Modal, PixelRatio, Share, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { File, Paths } from 'expo-file-system';
import { Pressable } from '../ui/Tap';
import { Screen, T, Card, Button, RoundButton, ProgressBar } from '../ui';
import { WineCard } from '../ui/brand';
import SaveButton from '../ui/SaveButton';
import { AskYuiWord } from '../ui/AskYui';
import PhotoRing, { PhotoShareCard, CARD_H, CARD_W } from '../ui/PhotoRing';
import { topicPhotos } from '../ui/images';
import { useTheme, space, radius, fonts } from '../theme';
import { useData } from '../state/data';
import { speakJa, speakWord } from '../lib/speech';
import { track } from '../lib/analytics';
import { usePhotoMaps, photoUri, removePhotoMap, SAMPLE_ID, type PhotoMap } from '../lib/photoMaps';
import { samplePhotoMap, SAMPLE_PHOTO, type PhotoMapBody } from '../content/photoMap';
import type { StackProps } from '../navigation';

const logo = require('../../assets/logo.png');

/** 一張拍照圖鑑。做法和理由在 content/photoMap.ts；id 是 'sample' 時顯示範例 */
export default function PhotoMapScreen({ route, navigation }: StackProps<'PhotoMap'>) {
  const t = useTheme();
  const d = useData();
  const { id, fresh } = route.params;
  const { list } = usePhotoMaps();
  const own = list.find(m => m.id === id) as PhotoMap | undefined;
  const map: PhotoMapBody | undefined = id === SAMPLE_ID ? samplePhotoMap : own;
  const [W, setW] = useState(0);
  const [sel, setSel] = useState(0);
  const [sharing, setSharing] = useState(false);

  useEffect(() => { track('photomap_open', { sample: id === SAMPLE_ID ? 1 : 0, fresh: fresh ? 1 : 0 }); }, []);
  useEffect(() => { navigation.setOptions({ title: map?.title ?? '' }); }, [map?.title]);

  if (!map) return <Screen edges={['bottom']}><T>這張圖鑑已經刪掉了。</T></Screen>;

  const photo = own ? { uri: photoUri(own) } : topicPhotos[SAMPLE_PHOTO]!;
  const quiz = d.progress.mapQuiz[id];
  const word = map.words[Math.min(sel, map.words.length - 1)];
  const source = `拍照圖鑑・${map.title}`;

  function remove() {
    Alert.alert('刪掉這張圖鑑？', '照片和這張圖鑑會從這台手機移除，救不回來。收藏進單字本的詞會留著。', [
      { text: '留著', style: 'cancel' },
      { text: '刪掉', style: 'destructive', onPress: () => { removePhotoMap(id); navigation.goBack(); } },
    ]);
  }

  return (
    <Screen edges={['bottom']}>
      <Card raised style={{ paddingHorizontal: space.sm, paddingVertical: space.lg }}>
        <View onLayout={e => setW(Math.floor(e.nativeEvent.layout.width))} style={W ? undefined : { height: 352 }}>
          {W ? <PhotoRing words={map.words} photo={photo} W={W} sel={sel} onSelect={setSel} fresh={fresh}
            stateOf={ja => (quiz?.miss.includes(ja) ? 'miss' : quiz?.ok.includes(ja) ? 'ok' : null)} saved={d.isSaved} /> : null}
        </View>
      </Card>

      <Card style={{ marginTop: space.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 32, lineHeight: 44, fontFamily: fonts.serifMedium }} color={t.heading}>{word.ja}</T>
            {word.kana ? <T style={{ fontSize: 15, fontFamily: fonts.serifRegular }} color={t.primary}>{word.kana}</T> : null}
            <T variant="heading" style={{ marginTop: space.sm }}>{word.zh}</T>
          </View>
          <RoundButton icon="volume-high" size={46} bg={t.primary} fg="#FFFFFF" tapId="拍照圖鑑・播放" accessibilityLabel={`播放 ${word.ja}`}
            onPress={() => speakWord(word.ja, word.kana || undefined)} />
        </View>
        {word.ex ? (
          <Pressable tapId="拍照圖鑑・播放例句" accessibilityRole="button" accessibilityLabel="播放例句" onPress={() => speakJa(word.ex!.ja)}
            style={({ pressed }) => ({ flexDirection: 'row', gap: space.sm, marginTop: space.md, backgroundColor: t.surface2, borderRadius: radius.md, padding: space.md, opacity: pressed ? 0.6 : 1 })}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, lineHeight: 26, fontFamily: fonts.serifMedium, color: t.heading }}>{word.ex.ja}</Text>
              {word.ex.kana && word.ex.kana !== word.ex.ja ? <Text style={{ fontSize: 12, lineHeight: 18, fontFamily: fonts.serifRegular, color: t.sub }}>{word.ex.kana}</Text> : null}
              <T variant="small" color={t.sub} style={{ marginTop: 2 }}>{word.ex.zh}</T>
            </View>
            <Ionicons name="volume-medium-outline" size={18} color={t.primary} style={{ marginTop: 4 }} />
          </Pressable>
        ) : null}
        <AskYuiWord ja={word.ja} kana={word.kana || undefined} zh={word.zh} level={d.profile.startLevel} source={source} where="photomap" />
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: space.md }}>
          <SaveButton ja={word.ja} kana={word.kana || undefined} zh={word.zh} source={source} />
        </View>
      </Card>

      {/* 那一句日文是「拿得出去」的東西，和分享放在一起 */}
      <WineCard style={{ marginTop: space.lg }}>
        {map.caption.ja ? (
          <Pressable tapId="拍照圖鑑・播放那一句" accessibilityRole="button" accessibilityLabel="播放這張照片的一句日文" onPress={() => speakJa(map.caption.ja)}>
            <T variant="small" color="rgba(255,255,255,0.72)">用日文說這張照片</T>
            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: 4 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 20, lineHeight: 30, fontFamily: fonts.serifMedium, color: '#FFFFFF' }}>{map.caption.ja}</Text>
                {map.caption.kana ? <Text style={{ fontSize: 12, lineHeight: 18, fontFamily: fonts.serifRegular, color: 'rgba(255,255,255,0.72)' }}>{map.caption.kana}</Text> : null}
                <T variant="small" color="rgba(255,255,255,0.85)" style={{ marginTop: 2 }}>{map.caption.zh}</T>
              </View>
              <Ionicons name="volume-medium-outline" size={20} color="#FFFFFF" style={{ marginTop: 5 }} />
            </View>
          </Pressable>
        ) : null}
        <Button label="分享這張圖鑑" icon="share-outline" variant="secondary" style={{ marginTop: space.lg }} tapId="拍照圖鑑・分享"
          onPress={() => { track('photomap_share_open', { sample: own ? 0 : 1 }); setSharing(true); }} />
      </WineCard>

      <Card style={{ marginTop: space.lg }} tapId="拍照圖鑑・測驗" accessibilityLabel="開始這張圖鑑的測驗" onPress={() => navigation.navigate('WordMapQuiz', { mapId: id })}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="mic" size={20} color={t.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <T variant="body" style={{ fontWeight: '700' }}>考考自己</T>
            <T variant="caption" color={t.sub} style={{ marginTop: 2 }}>
              {quiz ? `已經學會 ${quiz.ok.length} / ${map.words.length} 個` : '看中文說出日文，打字或用說的都可以'}
            </T>
            {quiz ? <View style={{ marginTop: 6 }}><ProgressBar value={quiz.ok.length / map.words.length} height={5} /></View> : null}
          </View>
          <Ionicons name="chevron-forward" size={18} color={t.faint} />
        </View>
      </Card>

      {own ? <Button label="刪掉這張" variant="ghost" size="md" style={{ marginTop: space.lg }} tapId="拍照圖鑑・刪除" onPress={remove} />
        : <Button label="拍我自己的" icon="camera" style={{ marginTop: space.lg }} tapId="拍照圖鑑・拍自己的" onPress={() => navigation.goBack()} />}

      <ShareSheet visible={sharing} map={map} photo={photo} onClose={() => setSharing(false)} />
    </Screen>
  );
}

/** 先看到成品再按分享：照片可能拍到不想公開的東西，要讓他有機會反悔 */
function ShareSheet({ visible, map, photo, onClose }: { visible: boolean; map: PhotoMapBody; photo: any; onClose: () => void }) {
  const t = useTheme();
  const { width, height } = useWindowDimensions();
  const ref = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const w = Math.min(width - space.xl * 2, (height - 320) * (CARD_W / CARD_H));

  useEffect(() => { if (visible) setReady(false); }, [visible]);

  async function share() {
    setBusy(true);
    try {
      const b64 = await new Promise<string>((ok, no) => {
        const timer = setTimeout(() => no(new Error('timeout')), 8000);
        ref.current?.toDataURL((s: string) => { clearTimeout(timer); ok(s.replace(/\s/g, '')); });
      });
      const f = new File(Paths.cache, 'haogaku-photo-map.png');
      if (f.exists) f.delete();
      f.create();
      f.write(Uint8Array.from(atob(b64), c => c.charCodeAt(0)));
      const r = await Share.share({ url: f.uri });
      if (r.action === Share.sharedAction) track('photomap_shared');
    } catch {
      Alert.alert('圖片沒有做出來', '再按一次試試，或直接截圖分享。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bg, padding: space.xl, alignItems: 'center', justifyContent: 'center' }}>
        <T variant="heading">分享出去會是這張</T>
        <View style={{ marginTop: space.lg, borderRadius: radius.lg, overflow: 'hidden' }}>
          <PhotoShareCard map={map} photo={photo} logo={logo} width={w} />
        </View>
        {/* 匯出用的那一張，放在畫面外。toDataURL 的寬高只放大畫布、不放大內容（實測圖只填滿左上角三分之一），
            所以要真的有一張剛好 1080 像素寬的；拿預覽那張匯出的話，小手機存出來只有 500 多像素 */}
        <View pointerEvents="none" accessibilityElementsHidden style={{ position: 'absolute', left: -5000, top: 0 }}>
          <PhotoShareCard map={map} photo={photo} logo={logo} width={CARD_W / PixelRatio.get()} svgRef={ref} onReady={() => setReady(true)} />
        </View>
        <Button label="分享" icon="share-outline" style={{ marginTop: space.xl, alignSelf: 'stretch' }} loading={busy} disabled={!ready} tapId="拍照圖鑑・送出分享" onPress={share} />
        <Button label="先不要" variant="ghost" style={{ marginTop: space.xs, alignSelf: 'stretch' }} tapId="拍照圖鑑・不分享" onPress={onClose} />
      </SafeAreaView>
    </Modal>
  );
}
