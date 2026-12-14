import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text } from 'react-native';
import { Pressable } from './Tap';
import { Ionicons } from '@expo/vector-icons';
import { T, Card, Button, Pill, ProgressBar } from '.';
import { useTheme, space, radius, fonts } from '../theme';
import { useData } from '../state/data';
import { track } from '../lib/analytics';
import { LevelId } from '../content/types';
import { VocabItem, placementExampleOf as exampleOf, makeTiles } from '../content/vocabBank';
import FillBlank from './FillBlank';
import {
  PLACEMENT_QUESTIONS, PlacementAnswer, PlacementResult, startBand, nextBand, pickItem, isFillTurn,
  estimateVocab, cefrOf, jlptLabel, suggestedLevel, bandSummary, CEFR_FLOOR, retestLabel, RETEST_DAYS,
} from '../lib/placement';
import CefrGuide from './CefrGuide';
import PhotoBlock from './PhotoBlock';
import { uiPhotos } from './images';

const levelName: Record<LevelId, string> = { L2: '初級', L3: '進階' };

function shuffle<X>(xs: X[]): X[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 程度測驗本體。拆成元件是因為有兩個地方要放：
 * 日檢專區進去的一般畫面（PlacementScreen），和新手設定「你目前的程度？」那一步的 Modal——
 * 新手設定在 NavigationContainer 外面，導不過去。
 *
 * `level` 是他現在選的程度：決定第一題從哪一帶開始，結果頁也拿它判斷要不要建議切換。
 * `onApplyLevel` 沒給就不顯示切換按鈕。
 */
export default function PlacementTest({ level, from, onApplyLevel, onClose }: {
  level: LevelId;
  from: string;
  onApplyLevel?: (lv: LevelId) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const d = useData();
  const [phase, setPhase] = useState<'intro' | 'quiz' | 'done'>('intro');
  const [answers, setAnswers] = useState<PlacementAnswer[]>([]);
  const [band, setBand] = useState(startBand(level));
  const used = useRef(new Set<string>());
  /** 上一次考過的字：重測優先出新的（理由見 pickItem） */
  const avoid = useRef(new Set<string>(d.progress.placement?.seen ?? []));
  const [item, setItem] = useState<VocabItem | null>(null);
  const [picked, setPicked] = useState<string | null>(null);   // '' = 不認識
  /** 這題是不是拼字題（一題選、一題拼） */
  const [fill, setFill] = useState(false);
  const [fillRes, setFillRes] = useState<null | { ok: boolean; given: string }>(null);
  const [result, setResult] = useState<PlacementResult | null>(null);
  /** 開始前的上一次結果。存檔之後 progress.placementLog 的第一筆就是這次，要先抓住 */
  const prev = useRef(d.progress.placementLog[0] ?? null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // 選項順序跟著題目決定一次：放 render 裡算的話，答完重繪選項會跳位
  const choices = useMemo(() => (item ? shuffle(item.choices) : []), [item]);
  const ex = item ? exampleOf(item.id) : null;
  const tiles = useMemo(() => (ex ? makeTiles(ex.fill) : []), [item?.id]);

  /** n：這是第幾題（0 起算），決定題型 */
  function draw(b: number, n: number) {
    const next = pickItem(b, used.current, avoid.current);
    if (next) used.current.add(next.id);
    setItem(next);
    setPicked(null);
    setFillRes(null);
    // 那個字萬一沒有例句就出選擇題，不要讓整個測驗卡住
    setFill(isFillTurn(n) && !!(next && exampleOf(next.id)));
  }

  function begin() {
    track('placement_start', { from, level });
    // 「再測一次」要跟剛剛這次比，不是跟進來前那次
    if (result) prev.current = { at: result.at, vocab: result.vocab };
    used.current = new Set();
    setAnswers([]);
    const b = startBand(level);
    setBand(b);
    draw(b, 0);
    setPhase('quiz');
  }

  function answer(c: string) {
    if (!item || picked !== null) return;
    const correct = c === item.choices[0];
    setPicked(c);
    record(correct, 'choice', c);
  }

  /** 拼字題。given 是空字串代表按了「不知道」 */
  function answerFill(given: string) {
    if (!item || !ex || fillRes) return;
    const correct = given === ex.fill;
    setFillRes({ ok: correct, given });
    record(correct, 'fill', given);
  }

  function record(correct: boolean, kind: 'choice' | 'fill', given: string) {
    if (!item) return;
    const all = [...answers, { id: item.id, band: item.band, correct, kind, given }];
    setAnswers(all);
    // 停一下讓他看到正解和漢字，再自動跳下一題：20 題每題都要按「下一題」太拖
    timer.current = setTimeout(() => {
      if (all.length >= PLACEMENT_QUESTIONS) return finish(all);
      const b = nextBand(band, correct);
      setBand(b);
      draw(b, all.length);
      // 拼字題答錯要看正解和整句，停久一點
    }, correct ? 700 : kind === 'fill' ? 2200 : 1400);
  }

  function finish(all: PlacementAnswer[]) {
    const vocab = estimateVocab(all);
    const r: PlacementResult = { at: Date.now(), vocab, cefr: cefrOf(vocab).cefr, seen: all.map(a => a.id) };
    // 逐題紀錄只給後台看（adminLearner）：哪一帶開始錯、拼字題拼成什麼
    d.savePlacement(r, all.map(a => ({ id: a.id, b: a.band, k: a.kind === 'fill' ? 'f' : 'c', ok: a.correct, g: (a.given ?? '').slice(0, 20) })), from);
    track('placement_finish', { from, vocab, cefr: r.cefr, right: all.filter(a => a.correct).length });
    setResult(r);
    setPhase('done');
  }

  if (phase === 'intro') {
    const last = d.progress.placement;
    const wait = retestLabel(last);
    return (
      <View>
        <PhotoBlock photo={uiPhotos.placement} tint={t.primary} opacity={0.72} style={{ padding: space.xl }}>
          <T variant="kana" color="rgba(255,255,255,0.75)">ごいりょくテスト</T>
          <T variant="display" color="#FFFFFF" style={{ marginTop: 2 }}>測測你的日語程度</T>
          <T variant="small" color="rgba(255,255,255,0.88)" style={{ marginTop: space.sm }}>{`${PLACEMENT_QUESTIONS} 題、約 3 分鐘，測出你大概認得多少日文單字，換算成 CEFR 等級（A1〜C2）和日檢對照。`}</T>
        </PhotoBlock>

        {/* 上次結果和重測時間放在按鈕上面：按不下去的人要先看到為什麼 */}
        {last ? (
          <Card tone="soft" style={{ marginTop: space.xl }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Ionicons name="time-outline" size={20} color={wait ? t.primary : t.success} />
              <View style={{ flex: 1 }}>
                <T variant="heading">{`上次：${last.cefr} · 約 ${last.vocab.toLocaleString()} 字`}</T>
                <T variant="caption" color={t.sub} style={{ marginTop: 1 }}>
                  {wait ? `下次可以重測：${wait}` : '已經可以重測了'}
                </T>
              </View>
            </View>
            <T variant="caption" color={t.faint} style={{ marginTop: space.sm }}>
              {`兩次測驗至少隔 ${RETEST_DAYS} 天：詞彙量幾天內不會有看得出的變化，太常測看到的差距大多是運氣。`}
            </T>
          </Card>
        ) : null}

        <Card tone="soft" style={{ marginTop: space.lg, gap: space.md }}>
          <Rule3 icon="swap-vertical" text="答對會變難、答錯會變簡單，題目會停在剛好考得到你的地方" />
          <Rule3 icon="eye-off-outline" text="選擇題只給假名：看漢字猜意思測的是中文，不是日文" />
          <Rule3 icon="grid-outline" text="一半是拼字題：看例句和中文，用假名格子拼出空格裡的字" />
          <Rule3 icon="help-circle-outline" text="不認識就按「不認識」，用猜的會把結果測高" />
        </Card>
        <Button label={wait ? `${wait.split('（')[0]} 之後可以再測` : '開始測驗'} icon={wait ? 'lock-closed' : 'play'}
          disabled={!!wait} style={{ marginTop: space.xl }} onPress={begin} />
        <Button label={wait ? '返回' : '先不用'} variant="ghost" style={{ marginTop: space.sm }} onPress={onClose} />

        <T variant="heading" style={{ marginTop: space.section }}>六個等級差在哪</T>
        <T variant="caption" color={t.faint} style={{ marginTop: 2, marginBottom: space.md }}>{'點一下看各級做得到的事'}</T>
        <CefrGuide current={last?.cefr} />
      </View>
    );
  }

  if (phase === 'done' && result) {
    const c = cefrOf(result.vocab);
    const suggest = suggestedLevel(result.cefr);
    const bands = bandSummary(answers);
    const diff = prev.current ? result.vocab - prev.current.vocab : null;
    return (
      <View>
        {/* 整頁唯一的飽和色塊：等級本身 */}
        <PhotoBlock photo={uiPhotos.placement} tint={t.primary} opacity={0.76} style={{ padding: space.xl }}>
          <T variant="kana" color="rgba(255,255,255,0.7)">けっか</T>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.md, marginTop: space.xs }}>
            <Text style={{ fontSize: 64, lineHeight: 70, fontWeight: '800', letterSpacing: -2, color: '#FFFFFF' }}>{c.cefr}</Text>
            <View style={{ paddingBottom: 10 }}>
              <T variant="caption" color="rgba(255,255,255,0.7)">日檢約當</T>
              <T variant="heading" color="#FFFFFF">{jlptLabel(result.vocab)}</T>
            </View>
          </View>
          <T variant="heading" color="#FFFFFF" style={{ marginTop: space.md }}>{`詞彙量約 ${result.vocab.toLocaleString()} 字`}</T>
          <T variant="small" color="rgba(255,255,255,0.85)" style={{ marginTop: 2 }}>{c.desc}</T>
          {diff !== null && diff !== 0 ? (
            <T variant="caption" color="rgba(255,255,255,0.85)" style={{ marginTop: space.sm }}>
              {diff > 0 ? `比上次多了約 ${diff.toLocaleString()} 字` : `比上次少了約 ${(-diff).toLocaleString()} 字（題目不同會有誤差）`}
            </T>
          ) : null}
        </PhotoBlock>

        {/* 等級階梯：讓他看到自己在六格裡的哪一格，和下一格還差多少 */}
        <View style={{ flexDirection: 'row', gap: 4, marginTop: space.xl }}>
          {CEFR_FLOOR.map(f => {
            const on = f.cefr === c.cefr;
            return (
              <View key={f.cefr} style={{ flex: 1, alignItems: 'center', paddingVertical: space.sm, borderRadius: radius.pill,
                backgroundColor: on ? t.primarySoft : t.surface2 }}>
                <T variant="caption" color={on ? t.primary : t.faint} style={{ fontWeight: '800' }}>{f.cefr}</T>
              </View>
            );
          })}
        </View>
        {(() => {
          const i = CEFR_FLOOR.findIndex(f => f.cefr === c.cefr);
          const up = CEFR_FLOOR[i + 1];
          return up ? (
            <T variant="caption" color={t.sub} style={{ marginTop: space.sm, textAlign: 'center' }}>
              {`到 ${up.cefr} 大約還要 ${(up.at - result.vocab).toLocaleString()} 字`}
            </T>
          ) : null;
        })()}

        <Card tone="soft" style={{ marginTop: space.xl }}>
          <T variant="heading">各難度答對情況</T>
          <T variant="caption" color={t.faint} style={{ marginTop: 2 }}>{'1 是最常用的字，8 是母語者也少用的字'}</T>
          <View style={{ marginTop: space.md, gap: 6 }}>
            {bands.filter(b => b.asked).map(b => (
              <View key={b.band} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <T variant="caption" color={t.sub} style={{ width: 14 }}>{b.band}</T>
                <View style={{ flex: 1 }}>
                  <ProgressBar value={b.right / b.asked} color={b.right / b.asked >= 0.5 ? t.success : t.danger} />
                </View>
                <T variant="caption" color={t.faint} style={{ width: 34, textAlign: 'right' }}>{b.right}/{b.asked}</T>
              </View>
            ))}
          </View>
        </Card>

        {onApplyLevel && suggest !== level ? (
          <Card style={{ marginTop: space.lg }}>
            <T variant="heading">{`建議改用「${levelName[suggest]}」`}</T>
            <T variant="small" color={t.sub} style={{ marginTop: space.xs }}>
              {suggest === 'L3' ? '初級的課對你來說可能太簡單，進階的課程內容是 N3〜N2。' : '進階的課可能會卡，先用初級把 N5〜N4 的字補起來。'}
            </T>
            <Button label={`改成${levelName[suggest]}`} size="md" style={{ marginTop: space.md }}
              onPress={() => { track('placement_apply', { from, level: suggest }); onApplyLevel(suggest); }} />
          </Card>
        ) : null}

        <T variant="heading" style={{ marginTop: space.section }}>{`${c.cefr} 代表什麼、往上差在哪`}</T>
        <T variant="caption" color={t.faint} style={{ marginTop: 2, marginBottom: space.md }}>{'已經打開你這一級和上一級，其他點一下展開'}</T>
        <CefrGuide current={c.cefr} />

        <T variant="caption" color={t.faint} style={{ marginTop: space.lg }}>
          {'只量「認不認得單字」，不含文法、聽力和口說，結果僅供參考。'}
        </T>
        {/* 不給「再測一次」：測完馬上重測就是在撈運氣（理由見 RETEST_DAYS） */}
        <T variant="caption" color={t.sub} style={{ marginTop: space.sm }}>
          {`下次可以重測：${retestLabel(result) ?? '現在'}`}
        </T>
        <Button label="完成" style={{ marginTop: space.xl }} onPress={onClose} />
      </View>
    );
  }

  if (!item) return null;
  const answered = picked !== null || fillRes !== null;
  const ans = item.choices[0];
  const n = answers.length + (answered ? 0 : 1);

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1 }}><ProgressBar value={answers.length / PLACEMENT_QUESTIONS} /></View>
        <T variant="caption" color={t.faint}>{Math.min(n, PLACEMENT_QUESTIONS)} / {PLACEMENT_QUESTIONS}</T>
      </View>
      {fill && ex ? (
        <View style={{ marginTop: space.xl }}>
          <T variant="small" color={t.sub} style={{ marginBottom: space.md }}>用下面的假名拼出空格裡的字</T>
          <FillBlank sentence={ex.sentence} zh={ex.zh} tiles={tiles} len={Array.from(ex.fill).length} answer={ex.fill}
            result={fillRes} onSubmit={answerFill} onSkip={() => answerFill('')} tapPrefix="程度測驗拼字" />
        </View>
      ) : <>
      <T variant="small" color={t.sub} style={{ marginTop: space.xl }}>這個字是什麼意思？</T>
      <View style={{ alignItems: 'center', paddingVertical: space.xl }}>
        <Text style={{ fontFamily: fonts.serifMedium, fontSize: item.kana.length > 7 ? 30 : 38, color: t.ink, textAlign: 'center' }}>
          {item.kana}
        </Text>
        {/* 漢字答完才給：先給的話台灣人看漢字就猜得到，測不出日文 */}
        <Text style={{ fontFamily: fonts.serifRegular, fontSize: 16, color: t.sub, marginTop: space.xs, opacity: answered && item.ja !== item.kana ? 1 : 0 }}>
          {item.ja}
        </Text>
      </View>
      <View style={{ gap: space.sm }}>
        {choices.map(c => {
          const isAns = c === ans;
          const isPicked = c === picked;
          const bg = !answered ? t.surface2 : isAns ? t.successSoft : isPicked ? t.dangerSoft : t.surface2;
          const fg = !answered ? t.ink : isAns ? t.success : isPicked ? t.danger : t.faint;
          return (
            <Pressable key={c} tapId="程度測驗選項" accessibilityRole="button" accessibilityLabel={c}
              onPress={() => answer(c)} disabled={answered}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: bg,
                borderRadius: radius.lg, paddingVertical: space.lg, paddingHorizontal: space.xl, opacity: pressed ? 0.75 : 1 })}>
              <T style={{ flex: 1, fontSize: 17 }} color={fg}>{c}</T>
              {answered && isAns ? <Ionicons name="checkmark-circle" size={22} color={t.success} /> : null}
              {answered && isPicked && !isAns ? <Ionicons name="close-circle" size={22} color={t.danger} /> : null}
            </Pressable>
          );
        })}
      </View>
      <Button label="不認識" variant="outline" size="md" style={{ marginTop: space.lg }} disabled={answered}
        tapId="程度測驗不認識" onPress={() => answer('')} />
      {answered && picked === '' ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: space.md }}>
          <Pill label={`意思是「${ans}」`} color={t.sub} />
        </View>
      ) : null}
      </>}
    </View>
  );
}

function Rule3({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
      <Ionicons name={icon} size={18} color={t.primary} style={{ marginTop: 1 }} />
      <T variant="small" color={t.ink} style={{ flex: 1 }}>{text}</T>
    </View>
  );
}
