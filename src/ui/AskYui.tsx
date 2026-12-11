import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Pressable } from './Tap';
import { T, Button } from './index';
import { ChatAvatar } from './ChatAvatar';
import SaveButton from './SaveButton';
import AiCost from './AiCost';
import { useTheme, space, radius, fonts } from '../theme';
import { aiExplain, ExplainAskIn, ExplainAskOut, ExplainChoiceIn, ExplainChoiceOut, ExplainLineIn, ExplainLineOut, ExplainWordIn, ExplainWordOut } from '../lib/ai';
import { slang, todaySlangIndex } from '../content/slang';
import { quotaUpsell } from '../lib/upsell';
import { speakJa } from '../lib/speech';
import { track } from '../lib/analytics';
import { explainOpener, YUI_SCENARIO } from '../lib/inbox';
import { useData } from '../state/data';
import { LevelId } from '../content/types';

/**
 * ゆい解說的畫面（後端 aiExplain）。ゆい是**隨時可以問的小幫手**，不只是會話對象：
 * - `AskYuiChoice`：課程、日檢模擬、ゆい小考的選擇題答錯時，「問ゆい：為什麼不是「…」？」
 * - `AskYuiLine`：讀物每行的「問ゆい」（或長按整行）跳出的面板
 * - `AskYuiWord`：單字本、單字圖鑑點開一個詞時「問ゆい：怎麼用？」
 * - `AskYuiSheet`：浮標點開的面板，直接打字問（只回日文相關的，無關的後端退額度）
 *
 * 為什麼在這兩個地方：課程（88%）和讀物（38%）是最多人用的功能，
 * 而 AI 原本只在「另外打開會話」時才碰得到。卡住的那一刻就是最想問的時候，
 * 而且問的內容（他選了哪個錯的、哪一句看不懂）是通用 AI 拿不到的。
 *
 * **按之前就看得到要用 1 次、今天還剩幾次**（ui/AiCost）。讀物的面板因此是「先開面板、再按一次問」，
 * 不是一按就問：每行旁邊那個小字放不下次數，花次數之前一定要看得到。
 * 命中共用快取的那次沒扣，結果上會說「這題有人問過，沒扣次數」。
 *
 * 解說是單向的話看完就斷了，所以後面接兩件事：
 * - 課程：看過解說再答對，ゆい跳一下說「對了」——不然她講完就消失，像查了一本字典；
 * - 「還是不懂？跟ゆい聊這題」：帶著題目進會話（開場白寫死，見 lib/inbox 的 explainOpener），之後照一般會話扣。
 *
 * 漏斗：`explain_open {kind, where}` → `explain_done {kind, where, cached}` → `explain_chat {kind}`。
 */

type Meta = { cached?: boolean };

function useExplain<I extends ExplainChoiceIn | ExplainLineIn | ExplainAskIn | ExplainWordIn, O>(where: string) {
  const d = useData();
  const [state, setState] = useState<{ busy: boolean; out: (O & Meta) | null; err: string }>({ busy: false, out: null, err: '' });
  async function ask(x: I, level: LevelId) {
    if (state.busy) return;
    track('explain_open', { kind: x.kind, where });
    setState({ busy: true, out: null, err: '' });
    try {
      const r: any = await aiExplain(x as any, level);
      if (typeof r.remaining === 'number') d.setAiRemaining(r.remaining);
      track('explain_done', { kind: x.kind, where, cached: !!r.cached });
      setState({ busy: false, out: r, err: '' });
    } catch (e: any) {
      setState({ busy: false, out: null, err: '' });
      if (quotaUpsell(e, 'explain')) return;
      setState({ busy: false, out: null, err: e?.message || 'ゆい暫時沒辦法回答，請再試一次' });
    }
  }
  const reset = () => setState({ busy: false, out: null, err: '' });
  return { ...state, ask, reset };
}

/** 一句例句：日文（點了唸）＋讀音＋中文 */
function Example({ ja, kana, zh, source }: { ja: string; kana?: string; zh?: string; source: string }) {
  const t = useTheme();
  return (
    <View style={{ marginTop: space.sm, backgroundColor: t.surface, borderRadius: radius.lg, padding: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
        <Pressable tapId="ゆい解說・播放例句" accessibilityRole="button" accessibilityLabel="播放例句" onPress={() => speakJa(ja)} style={{ flex: 1 }}>
          <T style={{ fontSize: 17, lineHeight: 25, fontFamily: fonts.serifMedium }}>{ja}</T>
          {kana && kana !== ja ? <T variant="caption" color={t.sub} style={{ marginTop: 2 }}>{kana}</T> : null}
        </Pressable>
        <SaveButton ja={ja} zh={zh} source={source} compact />
      </View>
      {zh ? <T variant="small" color={t.sub} style={{ marginTop: 4 }}>{zh}</T> : null}
    </View>
  );
}

/** ゆい的頭像＋一行字：解說卡和面板的抬頭共用 */
function YuiHead({ busy, label, cheer = 0 }: { busy: boolean; label: string; cheer?: number }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
      <ChatAvatar who="yui" mood={busy ? 'thinking' : 'idle'} cheer={cheer} size={36} />
      <T variant="small" color={t.primary} style={{ fontWeight: '700', flex: 1 }}>{label}</T>
      {busy ? <ActivityIndicator color={t.primary} /> : null}
    </View>
  );
}

/** 「還是不懂？跟ゆい聊這題」：一行字的連結，下面講清楚會話照常算次數 */
function ChatLink({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable tapId="ゆい解說・接著聊" accessibilityRole="button" onPress={onPress} hitSlop={6}
      style={({ pressed }) => ({ marginTop: space.md, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Ionicons name="chatbubble-ellipses-outline" size={15} color={t.primary} />
        <T variant="small" color={t.primary} style={{ fontWeight: '700' }}>{label}</T>
        <Ionicons name="chevron-forward" size={14} color={t.primary} />
      </View>
      <T variant="caption" color={t.faint} style={{ marginTop: 2 }}>{'ゆい先開口；你回她的每一句照一般會話算次數'}</T>
    </Pressable>
  );
}

/**
 * 課程答錯時的「問ゆい」。換一個錯答（pick 不同）就是另一個問題，由呼叫端用 key 換掉這個元件。
 * 答對之後也留著：選錯過的人，揭曉正解時最想知道「那我剛剛選的哪裡不對」。
 * `solved`：這題答對了沒。看過解說之後才答對的，ゆい要有反應。
 */
export function AskYuiChoice({ input, level, source, solved }: { input: ExplainChoiceIn; level: LevelId; source: string; solved: boolean }) {
  const t = useTheme();
  const nav = useNavigation<any>();
  const { busy, out, err, ask } = useExplain<ExplainChoiceIn, ExplainChoiceOut>('lesson');
  // 看了解說「之後」才答對的才算：一打開就已經是答對的狀態（答對後才按問ゆい）不用恭喜
  const solvedBefore = useRef(solved);
  const [cheer, setCheer] = useState(0);
  useEffect(() => {
    if (solved && out && !solvedBefore.current) { setCheer(c => c + 1); track('explain_then_right', { kind: 'choice' }); }
    if (!out) solvedBefore.current = solved;
  }, [solved, !!out]);

  if (!out && !busy) {
    return (
      <View style={{ marginTop: space.sm }}>
        <Pressable tapId="問ゆい・為什麼" accessibilityRole="button" onPress={() => ask(input, level)}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'flex-start',
            backgroundColor: t.primarySoft, borderRadius: radius.pill, paddingVertical: 8, paddingLeft: 6, paddingRight: space.md,
            opacity: pressed ? 0.7 : 1 })}>
          <ChatAvatar who="yui" mood="idle" cheer={0} size={28} />
          <T variant="small" color={t.primary} style={{ fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>
            {`問ゆい：為什麼不是「${input.pick}」？`}
          </T>
        </Pressable>
        <View style={{ marginTop: 4, marginLeft: space.sm }}><AiCost /></View>
        {err ? <T variant="caption" color={t.danger} style={{ marginTop: 4 }}>{err}</T> : null}
      </View>
    );
  }

  const happy = cheer > 0;
  return (
    <View style={{ marginTop: space.sm, backgroundColor: t.surface2, borderRadius: radius.lg, padding: space.md }}>
      <YuiHead busy={busy} cheer={cheer}
        label={busy ? 'ゆい想一下…' : happy ? '對了！就是這樣，你懂了 ✿' : `為什麼不是「${input.pick}」`} />
      {out ? (
        <View style={{ marginTop: space.sm }}>
          <T variant="small" style={{ lineHeight: 21 }}>{out.why}</T>
          {out.rule ? (
            <View style={{ flexDirection: 'row', gap: 6, marginTop: space.sm }}>
              <Ionicons name="bookmark" size={14} color={t.primary} style={{ marginTop: 3 }} />
              <T variant="small" color={t.primary} style={{ flex: 1, lineHeight: 21, fontWeight: '600' }}>{out.rule}</T>
            </View>
          ) : null}
          {out.example ? <Example {...out.example} source={source} /> : null}
          {out.cached ? <View style={{ marginTop: space.sm }}><AiCost free="這題有人問過，這次沒扣次數" /></View> : null}
          {/* 答對了就不用再問「還是不懂」：剩下的是往下一題 */}
          {happy ? null : (
            <ChatLink label="還是不懂？跟ゆい聊這題" onPress={() => {
              track('explain_chat', { kind: 'choice' });
              nav.navigate('Chat', { scenarioId: YUI_SCENARIO, opener: explainOpener({ kind: 'choice', answer: input.answer, pick: input.pick }), via: 'explain' });
            }} />
          )}
        </View>
      ) : null}
    </View>
  );
}

/**
 * 讀物「問ゆい」的面板。line 是 null 就關著。
 * 用 Modal 不塞進文章裡：塞進去整篇往下推，讀到一半位置就亂了。
 */
export function AskYuiLine({ line, level, source, onClose }: { line: ExplainLineIn | null; level: LevelId; source: string; onClose: () => void }) {
  const t = useTheme();
  const nav = useNavigation<any>();
  const { busy, out, err, ask, reset } = useExplain<ExplainLineIn, ExplainLineOut>('reading');
  useEffect(() => { reset(); }, [line?.ja]);

  return (
    <Modal visible={!!line} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,10,12,0.35)' }}>
        <Pressable tapId="ゆい解說・背景" accessibilityLabel="關閉" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={onClose} />
        <View style={{ backgroundColor: t.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: '80%', paddingBottom: space.xl }}>
          <ScrollView contentContainerStyle={{ padding: space.xl }}>
            <YuiHead busy={busy} label={busy ? 'ゆい想一下…' : out ? 'ゆい幫你拆這句' : '這句要我幫你拆開嗎？'} />
            {line ? (
              <Pressable tapId="ゆい解說・播放原句" accessibilityRole="button" accessibilityLabel="播放這句" onPress={() => speakJa(line.ja)}
                style={{ marginTop: space.md }}>
                <T style={{ fontSize: 19, lineHeight: 30, fontFamily: fonts.serifMedium }} color={t.heading}>{line.ja}</T>
                {out?.kana ? <T variant="caption" color={t.sub} style={{ marginTop: 4, lineHeight: 18 }}>{out.kana}</T> : null}
              </Pressable>
            ) : null}

            {!out && !busy && line ? (
              <View style={{ marginTop: space.lg }}>
                <Button tapId="ゆい解說・請解說" label="請ゆい解說這句" icon="sparkles" onPress={() => ask(line, level)} />
                <View style={{ marginTop: space.xs }}><AiCost center /></View>
              </View>
            ) : null}

            {out ? (
              <View style={{ marginTop: space.md }}>
                <T variant="small" style={{ lineHeight: 21, fontWeight: '600' }}>{out.meaning}</T>
                {out.points.map((p, i) => (
                  <View key={i} style={{ marginTop: space.sm, backgroundColor: t.surface2, borderRadius: radius.lg, padding: space.md }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                      {/* 難點本身點了會唸：讀不出來的那一段，最想聽的就是它 */}
                      <Pressable tapId="ゆい解說・播放難點" accessibilityRole="button" accessibilityLabel="播放這一段" onPress={() => speakJa(p.ja)}
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <T style={{ fontSize: 16, fontFamily: fonts.serifMedium, flexShrink: 1 }} color={t.primary}>{p.ja}</T>
                        <Ionicons name="volume-medium-outline" size={15} color={t.primary} />
                      </Pressable>
                      <SaveButton ja={p.ja} zh={p.zh} source={source} compact />
                    </View>
                    <T variant="small" color={t.sub} style={{ marginTop: 4, lineHeight: 20 }}>{p.zh}</T>
                  </View>
                ))}
                {out.cached ? <View style={{ marginTop: space.sm }}><AiCost free="這句有人問過，這次沒扣次數" /></View> : null}
                {line ? (
                  <ChatLink label="還是不懂？跟ゆい聊這句" onPress={() => {
                    track('explain_chat', { kind: 'line' });
                    onClose();
                    nav.navigate('Chat', { scenarioId: YUI_SCENARIO, opener: explainOpener({ kind: 'line', ja: line.ja }), via: 'explain' });
                  }} />
                ) : null}
              </View>
            ) : null}
            {err ? (
              <View style={{ marginTop: space.md }}>
                <T variant="small" color={t.danger}>{err}</T>
                {line ? <Button tapId="ゆい解說・重試" label="再問一次" variant="ghost" style={{ marginTop: space.xs }} onPress={() => ask(line, level)} /> : null}
              </View>
            ) : null}
            <Button tapId="ゆい解說・關閉" label="繼續讀" variant="ghost" style={{ marginTop: space.md }} onPress={onClose} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/**
 * 單字本、單字圖鑑的「問ゆい：「…」怎麼用？」。
 * 詞的中文意思單字本已經有了，這裡要的是中文意思以外的：什麼場合用、和哪個詞容易搞混。
 */
export function AskYuiWord({ ja, kana, zh, level, source, where }: { ja: string; kana?: string; zh?: string; level: LevelId; source: string; where: string }) {
  const t = useTheme();
  const nav = useNavigation<any>();
  const { busy, out, err, ask, reset } = useExplain<ExplainWordIn, ExplainWordOut>(where);
  useEffect(() => { reset(); }, [ja]);
  const input: ExplainWordIn = { kind: 'word', ja, kana, zh };

  if (!out && !busy) {
    return (
      <View style={{ marginTop: space.md }}>
        <Pressable tapId="問ゆい・怎麼用" accessibilityRole="button" onPress={() => ask(input, level)}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'flex-start',
            backgroundColor: t.primarySoft, borderRadius: radius.pill, paddingVertical: 8, paddingLeft: 6, paddingRight: space.md,
            opacity: pressed ? 0.7 : 1 })}>
          <ChatAvatar who="yui" mood="idle" cheer={0} size={28} />
          <T variant="small" color={t.primary} style={{ fontWeight: '700', flexShrink: 1 }} numberOfLines={1}>{`問ゆい：「${ja}」怎麼用？`}</T>
        </Pressable>
        <View style={{ marginTop: 4, marginLeft: space.sm }}><AiCost /></View>
        {err ? <T variant="caption" color={t.danger} style={{ marginTop: 4 }}>{err}</T> : null}
      </View>
    );
  }
  return (
    <View style={{ marginTop: space.md, backgroundColor: t.surface2, borderRadius: radius.lg, padding: space.md }}>
      <YuiHead busy={busy} label={busy ? 'ゆい想一下…' : `「${ja}」這樣用`} />
      {out ? (
        <View style={{ marginTop: space.sm }}>
          <T variant="small" style={{ lineHeight: 21 }}>{out.usage}</T>
          {out.confuse.map((c, i) => (
            <View key={i} style={{ marginTop: space.sm }}>
              {/* 容易搞混的那個詞點了會唸：分不清的常常是發音也像 */}
              <Pressable tapId="ゆい解說・播放易混詞" accessibilityRole="button" accessibilityLabel="播放這個詞" onPress={() => speakJa(c.ja)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}>
                <Ionicons name="git-compare-outline" size={14} color={t.primary} />
                <T style={{ fontSize: 15, fontFamily: fonts.serifMedium }} color={t.primary}>{c.ja}</T>
                <Ionicons name="volume-medium-outline" size={14} color={t.primary} />
              </Pressable>
              <T variant="small" color={t.sub} style={{ marginTop: 2, lineHeight: 20 }}>{c.zh}</T>
            </View>
          ))}
          {out.examples.map((e, i) => <Example key={i} {...e} source={source} />)}
          {out.cached ? <View style={{ marginTop: space.sm }}><AiCost free="這個詞有人問過，這次沒扣次數" /></View> : null}
          <ChatLink label="還是不懂？跟ゆい聊這個詞" onPress={() => {
            track('explain_chat', { kind: 'word' });
            nav.navigate('Chat', { scenarioId: YUI_SCENARIO, opener: explainOpener({ kind: 'word', ja }), via: 'explain' });
          }} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * 從他自己的紀錄挑幾個可以問的問題，點了只填進輸入框、不直接問——按「問ゆい」之前要先看得到次數。
 * 沒有紀錄的新人也要有東西點，所以後面補兩個台灣人最常卡的。
 */
function useSuggestions(): string[] {
  const d = useData();
  return useMemo(() => {
    const out: string[] = [];
    const short = (x: string) => x.length <= 14;
    // 正解常常是整句、結尾帶句號，放進「」裡會變成「お願いします。」
    const trim = (x: string) => x.replace(/[。．.！!？?]+$/, '');
    const miss = d.progress.misses.find(m => short(m.answer));
    if (miss) out.push(`「${trim(miss.answer)}」什麼時候用？`);
    const weak = [...d.words].filter(w => w.box <= 1 && short(w.ja)).sort((a, b) => b.savedAt - a.savedAt)[0];
    if (weak) out.push(`「${weak.ja}」怎麼用？`);
    out.push(`「${slang[todaySlangIndex()].word}」是什麼意思？`);
    out.push('「は」和「が」差在哪？', '「すみません」和「ごめんなさい」差在哪？');
    return out.slice(0, 4);
  }, [d.progress.misses, d.words]);
}

/**
 * 浮標點開的「問ゆい」面板。浮標掛在 NavigationContainer 外面，用不了 useNavigation，換頁走 `navigate`。
 * `top`：她傳來還沒讀的訊息（浮標自己畫）。有未讀的時候也先開面板、不直接進對話：
 * 未讀是常態（每日問候），直接進的話這個面板幾乎打不開。
 */
export function AskYuiSheet({ visible, onClose, navigate, onChat, top }: {
  visible: boolean; onClose: () => void; navigate: (name: string, params?: object) => void; onChat: () => void; top?: ReactNode;
}) {
  const t = useTheme();
  const d = useData();
  const [q, setQ] = useState('');
  const { busy, out, err, ask, reset } = useExplain<ExplainAskIn, ExplainAskOut>('fab');
  const tips = useSuggestions();
  const asked = useRef('');
  const go = () => { const x = q.trim(); if (x.length < 2) return; asked.current = x; ask({ kind: 'ask', q: x }, d.profile.startLevel); };
  const again = () => { reset(); setQ(''); };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,10,12,0.35)' }}>
        <Pressable tapId="問ゆい面板・背景" accessibilityLabel="關閉" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={onClose} />
        <View style={{ backgroundColor: t.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: '88%', paddingBottom: space.xl }}>
          <ScrollView contentContainerStyle={{ padding: space.xl }} keyboardShouldPersistTaps="handled">
            {top}
            <YuiHead busy={busy} label={busy ? 'ゆい想一下…' : out ? (out.offTopic ? '這個我幫不上忙…' : '這樣說你懂嗎？') : '日文的問題都可以問我'} />

            {!out && !busy ? (
              <View>
                <TextInput value={q} onChangeText={setQ} multiline maxLength={200} placeholder="例：「いただきます」什麼時候說？"
                  placeholderTextColor={t.faint} returnKeyType="send" blurOnSubmit onSubmitEditing={go}
                  style={{ marginTop: space.md, minHeight: 76, backgroundColor: t.surface2, borderRadius: radius.lg, padding: space.md,
                    paddingTop: space.md, fontSize: 16, lineHeight: 22, color: t.ink, textAlignVertical: 'top' }} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.sm }}>
                  {tips.map(x => (
                    <Pressable key={x} tapId="問ゆい面板・建議問題" accessibilityRole="button" onPress={() => setQ(x)}
                      style={({ pressed }) => ({ paddingVertical: 6, paddingHorizontal: space.md, borderRadius: radius.pill,
                        borderWidth: 1, borderColor: t.line, opacity: pressed ? 0.6 : 1 })}>
                      <T variant="caption" color={t.sub}>{x}</T>
                    </Pressable>
                  ))}
                </View>
                <Button tapId="問ゆい面板・問" label="問ゆい" icon="sparkles" style={{ marginTop: space.lg }}
                  disabled={q.trim().length < 2} onPress={go} />
                <View style={{ marginTop: space.xs }}><AiCost center /></View>
              </View>
            ) : null}

            {busy || out ? <T variant="caption" color={t.faint} style={{ marginTop: space.md }}>{`你問：${asked.current}`}</T> : null}
            {out ? (
              <View style={{ marginTop: space.sm }}>
                <T variant="small" style={{ lineHeight: 22 }}>{out.answer}</T>
                {out.examples.map((e, i) => <Example key={i} {...e} source="問ゆい" />)}
                {out.offTopic ? <View style={{ marginTop: space.sm }}><AiCost free="和日文無關的問題不扣次數" /></View>
                  : out.cached ? <View style={{ marginTop: space.sm }}><AiCost free="有人問過一樣的，這次沒扣次數" /></View> : null}
                {out.offTopic ? null : (
                  <ChatLink label="還是不懂？跟ゆい聊這個" onPress={() => {
                    track('explain_chat', { kind: 'ask' });
                    onClose();
                    navigate('Chat', { scenarioId: YUI_SCENARIO, opener: explainOpener({ kind: 'ask', q: asked.current }), via: 'explain' });
                  }} />
                )}
                <Button tapId="問ゆい面板・再問" label="再問一個" variant="secondary" style={{ marginTop: space.lg }} onPress={again} />
              </View>
            ) : null}
            {err ? <T variant="small" color={t.danger} style={{ marginTop: space.md }}>{err}</T> : null}

            {/* 問答以外，聊天照樣從這裡進：浮標原本點了就是聊天 */}
            <Pressable tapId="問ゆい面板・聊天" accessibilityRole="button" onPress={() => { onClose(); onChat(); }}
              style={({ pressed }) => ({ marginTop: space.xl, paddingTop: space.lg, borderTopWidth: 1, borderTopColor: t.line,
                flexDirection: 'row', alignItems: 'center', gap: space.sm, opacity: pressed ? 0.6 : 1 })}>
              <Ionicons name="chatbubbles-outline" size={20} color={t.ink} />
              <View style={{ flex: 1 }}>
                <T variant="small" style={{ fontWeight: '700' }}>{'想練習開口？跟ゆい聊天'}</T>
                <T variant="caption" color={t.faint}>{'用日文聊什麼都可以，她會幫你改'}</T>
              </View>
              <Ionicons name="chevron-forward" size={16} color={t.faint} />
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
