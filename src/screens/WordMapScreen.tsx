import { useEffect, useState } from 'react';
import { View, Image, Text } from 'react-native';
import { Pressable } from '../ui/Tap';
import { Screen, T, Card, Button, RoundButton, SectionTitle, ProgressBar } from '../ui';
import { WineCard } from '../ui/brand';
import SaveButton from '../ui/SaveButton';
import { WordMapStrip } from '../ui/WordMapStrip';
import { useTheme, space, radius, fonts } from '../theme';
import { topicPhotos } from '../ui/images';
import { wordMapById, wordMaps, FREE_MAP_COUNT, PREVIEW_WORDS, type MapWord } from '../content/wordMaps';
import TrialOrPlans from '../ui/TrialOrPlans';
import { useMember } from '../lib/member';
import { useData } from '../state/data';
import { MAP_QUIZ_LEN } from '../lib/mapQuiz';
import { Ionicons } from '@expo/vector-icons';
import { speakWord, speakJa } from '../lib/speech';
import { wordMapNote } from '../content/wordMapExamples';
import { mapDialogue } from '../content/mapDialogues';
import { track } from '../lib/analytics';
import { AskYuiWord } from '../ui/AskYui';
import type { StackProps } from '../navigation';

/**
 * 環狀版面的切法：上 4、右 5、下 4、左 5，共 18 格（wordMaps.ts 規定一張剛好 18 個詞）。
 * 順時針排，從左上角開始——讀的人順著圈看一輪就是整張。
 */
const TOP = 4, SIDE = 5;
const ROW_H = 66;     // 上下兩排一格的高度
const SLOT_H = 64;    // 左右兩欄一格的高度

type Slot = { x: number; y: number; w: number };

function layoutRing(W: number): { slots: Slot[]; H: number; center: { x: number; y: number; w: number; h: number } } {
  const colW = Math.min(100, Math.round(W * 0.28));
  const rowW = W / TOP;
  const H = ROW_H * 2 + SIDE * SLOT_H + space.sm;
  // 上下排做一點弧度、左右欄兩端往內收：排成直角框的話看起來像表格，不像一張圖
  const arc = (i: number, n: number) => Math.abs(i - (n - 1) / 2) / ((n - 1) / 2);   // 中間 0、兩端 1
  const top: Slot[] = Array.from({ length: TOP }, (_, i) => ({ x: i * rowW, y: 12 * arc(i, TOP), w: rowW }));
  const right: Slot[] = Array.from({ length: SIDE }, (_, i) => ({
    x: W - colW - 10 * arc(i, SIDE), y: ROW_H + space.sm + i * SLOT_H, w: colW,
  }));
  const bottom: Slot[] = Array.from({ length: TOP }, (_, i) => ({
    x: (TOP - 1 - i) * rowW, y: H - ROW_H - 12 * arc(i, TOP), w: rowW,
  }));
  const left: Slot[] = Array.from({ length: SIDE }, (_, i) => ({
    x: 10 * arc(i, SIDE), y: ROW_H + space.sm + (SIDE - 1 - i) * SLOT_H, w: colW,
  }));
  return {
    slots: [...top, ...right, ...bottom, ...left], H,
    center: { x: colW, y: ROW_H + space.sm, w: W - colW * 2, h: SIDE * SLOT_H },
  };
}

export default function WordMapScreen({ route, navigation }: StackProps<'WordMap'>) {
  const t = useTheme();
  const member = useMember();
  const d = useData();
  const map = wordMapById(route.params.mapId) ?? wordMaps[0];
  const locked = !member && !map.free;
  const [W, setW] = useState(0);
  const [sel, setSel] = useState(0);

  useEffect(() => {
    navigation.setOptions({ title: map.title });
    // 鎖住的被點開幾次＝有多少人對會員內容有興趣，是這個專區有沒有用的第一個數字
    track('wordmap_open', { id: map.id, locked, from: route.params.from ?? '' });
  }, [map.id]);

  const ring = W ? layoutRing(W) : null;
  const word = map.words[sel];
  const photo = topicPhotos[map.photo];
  const quiz = d.progress.mapQuiz[map.id];
  const dialogue = mapDialogue(map.id);
  const talked = d.progress.mapTalk[map.id];
  // 場景句尾的句號拿掉：後面要接「・練過 n 次」，留著會變成「。・」
  const scene = dialogue?.scene.replace(/。$/, '') ?? '';
  const okSet = new Set(quiz?.ok ?? []);
  const missSet = new Set(quiz?.miss ?? []);
  const savedN = map.words.filter(w => d.isSaved(w[0])).length;
  // 答對過但最近又錯的算「還要練」，不重複算進說得出
  const okNow = [...okSet].filter(j => !missSet.has(j)).length;

  return (
    <Screen edges={['bottom']}>
      <Card raised style={{ paddingHorizontal: space.sm, paddingVertical: space.lg }}>
        <View onLayout={e => setW(Math.floor(e.nativeEvent.layout.width))}
          style={{ height: ring?.H ?? 470 }}>
          {ring ? (
            <>
              {/* 中央：照片圓＋標題。照片寬高用量出來的數字，不靠百分比 */}
              <View style={{ position: 'absolute', left: ring.center.x, top: ring.center.y,
                width: ring.center.w, height: ring.center.h, alignItems: 'center', justifyContent: 'center' }}>
                {photo ? (() => {
                  const d = Math.min(ring.center.w - space.md, 150);
                  return (
                    <View style={{ width: d, height: d, borderRadius: d / 2, overflow: 'hidden', backgroundColor: t.surface2 }}>
                      <Image source={photo} resizeMode="cover" style={{ width: d, height: d }} />
                    </View>
                  );
                })() : null}
                <T variant="kana" color={t.faint} style={{ marginTop: space.md }}>{map.ja}</T>
                <T style={{ fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.3, textAlign: 'center' }}
                  color={t.heading} numberOfLines={2}>{map.title}</T>
              </View>

              {map.words.map((w, i) => {
                const s = ring.slots[i];
                if (!s) return null;
                const hidden = locked && i >= PREVIEW_WORDS;
                return (
                  <View key={w[0]} style={{ position: 'absolute', left: s.x, top: s.y, width: s.w, alignItems: 'center' }}>
                    {hidden
                      ? <Masked />
                      : <WordChip w={w} active={i === sel} onPress={() => setSel(i)}
                          state={missSet.has(w[0]) ? 'miss' : okSet.has(w[0]) ? 'ok' : null} saved={d.isSaved(w[0])} />}
                  </View>
                );
              })}
            </>
          ) : null}
        </View>
        {/* 圈上的標記是他自己的紀錄：同一張圖每個人打開看到的不一樣，這是截圖帶不走的那一半 */}
        {!locked && (okNow || missSet.size || savedN) ? (
          <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: space.md, marginTop: space.md }}>
            {okNow ? <Legend icon="checkmark-circle" color={t.success} label={`說得出 ${okNow}`} /> : null}
            {missSet.size ? <Legend icon="alert-circle" color={t.gold} label={`還要練 ${missSet.size}`} /> : null}
            {savedN ? <Legend icon="bookmark" color={t.primary} label={`收藏 ${savedN}`} /> : null}
          </View>
        ) : null}
      </Card>

      {locked ? (
        // 一個畫面一塊飽和色：鎖住時那塊給升級卡，詳細卡就不出現（反正只剩三個詞能點）
        <WineCard style={{ marginTop: space.lg }}>
          <T variant="small" color="rgba(255,255,255,0.72)">會員專區</T>
          <T variant="title" color="#FFFFFF" style={{ marginTop: 2, fontSize: 22, lineHeight: 28 }}>
            {`訂閱就能看全部 ${wordMaps.length} 張圖鑑`}
          </T>
          <T variant="small" color="rgba(255,255,255,0.8)" style={{ marginTop: space.sm, lineHeight: 20 }}>
            {`這張還有 ${map.words.length - PREVIEW_WORDS} 個詞，每個詞都有兩句例句和用法提醒。標準版、高級版都能看全部會員精選，內容沒有分級。`}
          </T>
          <TrialOrPlans from="wordmap" variant="secondary" style={{ marginTop: space.lg }}
            tapId="單字圖鑑・看方案" onPlans={() => { track('wordmap_upgrade', { id: map.id }); navigation.navigate('Plans'); }} />
        </WineCard>
      ) : null}

      {/* 測驗放在圖的正下方：看完一輪就考，是這張圖「截圖帶不走」的那一半 */}
      {!locked ? (
        <Card style={{ marginTop: space.lg }} tapId="單字圖鑑・測驗" onPress={() => navigation.navigate('WordMapQuiz', { mapId: map.id })}
          accessibilityLabel="開始這張圖鑑的測驗">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="mic" size={20} color={t.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="body" style={{ fontWeight: '700' }}>實戰測驗</T>
              <T variant="caption" color={t.sub} style={{ marginTop: 2 }}>
                {quiz ? `已經學會 ${quiz.ok.length} / ${map.words.length} 個${quiz.miss.length ? `・還有 ${quiz.miss.length} 個要練` : ''}` : `看中文說出日文・${MAP_QUIZ_LEN} 題，打字或用說的都可以`}
              </T>
              {quiz ? <View style={{ marginTop: 6 }}><ProgressBar value={quiz.ok.length / map.words.length} height={5} /></View> : null}
            </View>
            <Ionicons name="chevron-forward" size={18} color={t.faint} />
          </View>
        </Card>
      ) : null}

      {/* 情境對話：把圈上的詞放進一句真的會說的話。鎖住時照樣列出場景和第一句，讓人知道付費多了什麼 */}
      {dialogue ? (
        <Card style={{ marginTop: space.md }} tapId="單字圖鑑・情境對話"
          accessibilityLabel={locked ? '情境對話（會員限定）' : '開始情境對話'}
          onPress={() => (locked ? navigation.navigate('Plans') : navigation.navigate('WordMapTalk', { mapId: map.id }))}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={locked ? 'lock-closed' : 'chatbubbles'} size={19} color={t.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="body" style={{ fontWeight: '700' }}>情境對話</T>
              <T variant="caption" color={t.sub} style={{ marginTop: 2 }} numberOfLines={2}>
                {locked ? `${scene}・訂閱後開放` : talked ? `${scene}・練過\u00a0${talked.n}\u00a0次` : `${scene}・三句換你開口`}
              </T>
            </View>
            <Ionicons name="chevron-forward" size={18} color={t.faint} />
          </View>
        </Card>
      ) : null}

      {word && !(locked && sel >= PREVIEW_WORDS) ? (
        <Card style={{ marginTop: space.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ flex: 1 }}>
              {/* 明體大字：fontSize 放大時一定要一起給 lineHeight */}
              <T style={{ fontSize: 32, lineHeight: 44, fontFamily: fonts.serifMedium }} color={t.heading}>{word[0]}</T>
              {word[1] ? <T style={{ fontSize: 15, fontFamily: fonts.serifRegular }} color={t.primary}>{word[1]}</T> : null}
              <T variant="heading" style={{ marginTop: space.sm }}>{word[2]}</T>
            </View>
            {/* 語音只有點了才唸：一個詞一個詞預先合成，翻一張圖鑑就是 18 次 */}
            <RoundButton icon="volume-high" size={46} bg={t.primary} fg="#FFFFFF" tapId="單字圖鑑・播放" accessibilityLabel={`播放 ${word[0]}`}
              onPress={() => speakWord(word[0], word[1] || undefined)} />
          </View>
          <WordNote mapId={map.id} ja={word[0]} locked={locked} />
          {/* 用法提醒是寫死的一句；還想知道「和哪個詞容易搞混」就問ゆい。鎖住的預覽詞不給，和用法提醒一致 */}
          {locked ? null : <AskYuiWord ja={word[0]} kana={word[1] || undefined} zh={word[2]} level={d.profile.startLevel}
            source={`單字圖鑑・${map.title}`} where="wordmap" />}
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: space.md }}>
            <SaveButton ja={word[0]} kana={word[1] || undefined} zh={word[2]} source={`單字圖鑑・${map.title}`} />
          </View>
        </Card>
      ) : null}

      <SectionTitle title="其他圖鑑" ja="ずかん" />
      <WordMapStrip exclude={map.id} />
    </Screen>
  );
}

/** 圈上的一個詞：詞形（明體）→ 讀音 → 中文，和參考的單字圖一樣三行直排置中 */
export function WordChip({ w, active, onPress, state, saved }: {
  w: MapWord; active: boolean; onPress: () => void;
  /** ok＝實戰測驗說得出來；miss＝最近一次還說不出來 */
  state: 'ok' | 'miss' | null; saved: boolean;
}) {
  const t = useTheme();
  const [ja, kana, zh] = w;
  return (
    <Pressable tapId="單字圖鑑・選詞" accessibilityRole="button" accessibilityLabel={`${ja} ${zh}`}
      accessibilityState={{ selected: active }} onPress={onPress} hitSlop={4}
      style={({ pressed }) => ({
        alignItems: 'center', paddingHorizontal: 6, paddingVertical: 3, maxWidth: '100%',
        borderRadius: radius.md, borderWidth: 1.5, borderColor: active ? t.primary : 'transparent',
        backgroundColor: active ? t.primarySoft : 'transparent', opacity: pressed ? 0.6 : 1,
      })}>
      {/* 長的片假名詞（モバイルバッテリー）塞不進一格，用縮字而不是換行：換行會撞到下一格 */}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}
        style={{ fontSize: 16, lineHeight: 22, fontFamily: fonts.serifMedium, color: t.heading }}>{ja}</Text>
      {kana ? <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}
        style={{ fontSize: 10, lineHeight: 14, fontFamily: fonts.serifRegular, color: t.faint }}>{kana}</Text> : null}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}
        style={{ fontSize: 12, lineHeight: 16, fontWeight: '700', color: t.primary }}>{zh}</Text>
      {/* 標記壓在右上角而不是另起一行：一格的高度是固定的，多一行會撞到下一格 */}
      {state || saved ? (
        <View style={{ position: 'absolute', top: -4, right: -4, flexDirection: 'row', gap: 1 }}>
          {state ? <Ionicons name={state === 'ok' ? 'checkmark-circle' : 'alert-circle'} size={13} color={state === 'ok' ? t.success : t.gold} /> : null}
          {saved ? <Ionicons name="bookmark" size={11} color={t.primary} style={{ marginTop: 1 }} /> : null}
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * 用法提醒＋兩句例句。這是會員內容比免費版多的地方（自己加單字的 AI 例句只有一句），
 * 所以鎖住的預覽詞不給內容、只講「訂閱後看得到什麼」——整塊藏起來的話沒人知道少了這個。
 * 例句不跟著收藏寫進單字本：要在圖鑑裡看才有（見 wordMapExamples.ts 檔頭）。
 */
function WordNote({ mapId, ja, locked }: { mapId: string; ja: string; locked: boolean }) {
  const t = useTheme();
  const note = wordMapNote(mapId, ja);
  if (!note) return null;
  if (locked) {
    return (
      <View style={{ marginTop: space.md, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name="lock-closed" size={13} color={t.faint} />
        <T variant="caption" color={t.faint}>兩句例句和用法提醒，訂閱後開放</T>
      </View>
    );
  }
  return (
    <View style={{ marginTop: space.md }}>
      <View style={{ backgroundColor: t.surface2, borderRadius: radius.md, padding: space.md, flexDirection: 'row', gap: 8 }}>
        <Ionicons name="bulb-outline" size={16} color={t.primary} style={{ marginTop: 2 }} />
        <T variant="small" style={{ flex: 1, lineHeight: 20 }}>{note.tip}</T>
      </View>
      {note.ex.map(([s, kana, zh], i) => (
        // 整列都能點：句子比單字長，播放鈕小小一顆在旁邊不好按
        <Pressable key={i} tapId="單字圖鑑・播放例句" accessibilityRole="button" accessibilityLabel={`播放例句 ${i + 1}`}
          onPress={() => speakJa(s)}
          style={({ pressed }) => ({
            flexDirection: 'row', gap: space.sm, marginTop: space.md, paddingTop: space.md,
            borderTopWidth: i === 0 ? 0 : 1, borderTopColor: t.line, opacity: pressed ? 0.6 : 1,
          })}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, lineHeight: 26, fontFamily: fonts.serifMedium, color: t.heading }}>{s}</Text>
            {kana !== s ? <Text style={{ fontSize: 12, lineHeight: 18, fontFamily: fonts.serifRegular, color: t.faint }}>{kana}</Text> : null}
            <T variant="small" color={t.sub} style={{ marginTop: 2 }}>{zh}</T>
          </View>
          <Ionicons name="volume-medium-outline" size={18} color={t.primary} style={{ marginTop: 4 }} />
        </Pressable>
      ))}
    </View>
  );
}

function Legend({ icon, color, label }: { icon: keyof typeof Ionicons.glyphMap; color: string; label: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name={icon} size={13} color={color} />
      <T variant="caption" color={t.sub}>{label}</T>
    </View>
  );
}

/** 鎖住的詞：留形狀不留字，看得出那裡有東西 */
function Masked() {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 5, paddingVertical: 6 }}>
      <View style={{ width: 54, height: 13, borderRadius: radius.pill, backgroundColor: t.surface2 }} />
      <View style={{ width: 34, height: 9, borderRadius: radius.pill, backgroundColor: t.surface2 }} />
    </View>
  );
}
