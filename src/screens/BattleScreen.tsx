import { useEffect, useRef, useState } from 'react';
import { View, Text, ActivityIndicator, Animated, Easing } from 'react-native';
import { Pressable } from '../ui/Tap';
import { Ionicons } from '@expo/vector-icons';
import { Screen, T, Card, Button, Pill, ProgressBar } from '../ui';
import { useTheme, space, radius, fonts } from '../theme';
import { useData } from '../state/data';
import { track } from '../lib/analytics';
import { StackProps } from '../navigation';
import { vocabById, exampleOf } from '../content/vocabBank';
import FillBlank from '../ui/FillBlank';
import { ARENA_XP, GEKOKUJO_XP } from '../lib/rank';
import CefrTag from '../ui/CefrTag';
import { levelGap, effectiveGap, seasonPoints } from '../content/arenaRules';
import PhotoBlock from '../ui/PhotoBlock';
import { uiPhotos } from '../ui/images';
import {
  startBattle, submitBattle, battleError, invalidateIncoming, BattleQuestion, SubmitResult, SECONDS_PER_Q, SECONDS_PER_FILL,
} from '../lib/arena';

type Phase = 'intro' | 'loading' | 'quiz' | 'sending' | 'done' | 'error';

/**
 * 排名賽的一場：開場 → 10 題限時 → 交卷 → 結果。
 *
 * 計時從**按下開始、後端出題的那一刻**算（不是進這一頁）：開場頁讓人看清楚規則和對手分數，
 * 不該算在答題時間裡。所以題目在按「開始」才去拿。
 *
 * 答完立刻顯示對錯：正解從手機的題庫查（vocabBank），不等後端——每題都打一次網路會卡。
 * 分數、輸贏、積分一律以後端對過的為準（見 functions/src/arena.ts）。
 */
export default function BattleScreen({ route, navigation }: StackProps<'Battle'>) {
  const t = useTheme();
  const d = useData();
  const { opponent, battleId, oppName, theirScore, myCefr, oppCefr, myRating, oppRating } = route.params;
  /** 對方等級 − 自己等級，已經照積分修正過。沒帶等級就不預告（舊的入口） */
  const gap = myCefr !== undefined && oppCefr !== undefined
    ? (myRating !== undefined && oppRating !== undefined ? effectiveGap(myCefr, oppCefr, myRating, oppRating) : levelGap(myCefr, oppCefr))
    : null;
  const name = opponent?.name ?? oppName ?? '對手';
  const responding = !!battleId;

  const [phase, setPhase] = useState<Phase>('intro');
  const [error, setError] = useState('');
  const [id, setId] = useState(battleId ?? '');
  const [qs, setQs] = useState<BattleQuestion[]>([]);
  const [i, setI] = useState(0);
  /** 選擇題是選了第幾個、拼字題是拼出來的字串，時間到是 -1 */
  const [picks, setPicks] = useState<(number | string)[]>([]);
  const [picked, setPicked] = useState<number | string | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [xp, setXp] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bar = useRef(new Animated.Value(1)).current;
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function begin() {
    setPhase('loading');
    try {
      const r = await startBattle(battleId ? { id: battleId } : { opponent: opponent!.uid });
      track(responding ? 'battle_accept' : 'battle_start', {});
      setId(r.id);
      setQs(r.questions);
      setI(0); setPicks([]); setPicked(null);
      setPhase('quiz');
    } catch (e) {
      setError(battleError(e));
      setPhase('error');
    }
  }

  // 每題的倒數。換題時重設；時間到就當作沒答（-1）
  useEffect(() => {
    if (phase !== 'quiz' || picked !== null) return;
    bar.setValue(1);
    const secs = qs[i]?.kind === 'fill' ? SECONDS_PER_FILL : SECONDS_PER_Q;
    const anim = Animated.timing(bar, { toValue: 0, duration: secs * 1000, easing: Easing.linear, useNativeDriver: false });
    anim.start(({ finished }) => { if (finished) choose(-1); });
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, i, picked]);

  function choose(k: number | string) {
    if (picked !== null) return;
    setPicked(k);
    const all = [...picks, k];
    setPicks(all);
    // 拼字題要看一下正解和整句，停久一點；這段時間後端照樣算進總時間，但雙方題型一樣，公平
    const pause = qs[i]?.kind === 'fill' ? 1600 : 650;
    timer.current = setTimeout(() => {
      if (all.length >= qs.length) void send(all);
      else { setI(n => n + 1); setPicked(null); }
    }, pause);
  }

  async function send(all: (number | string)[]) {
    setPhase('sending');
    try {
      const r = await submitBattle(id, all);
      invalidateIncoming();
      // XP 照後端對過的分數給，不照手機自己算的
      // 下剋上的 XP 看後端回的級數（開戰時鎖定的等級算的），不看畫面上預告的
      const gain = r.score * ARENA_XP + (r.gek ?? 0) * GEKOKUJO_XP;
      if (gain) d.addXp(gain);
      setXp(gain);
      setResult(r);
      track('battle_submit', { side: r.side, score: r.score, ...(r.outcome ? { outcome: r.outcome } : {}), ...(r.gek ? { gek: r.gek } : {}) });
      setPhase('done');
    } catch (e) {
      setError(battleError(e));
      setPhase('error');
    }
  }

  if (phase === 'intro') {
    return (
      <Screen edges={['bottom']}>
        <T variant="kana" color={t.faint}>ランクマッチ</T>
        <T variant="display" style={{ marginTop: 2 }}>{responding ? '應戰' : '發起挑戰'}</T>
        {/* 對手和（應戰時）要超過的分數：整頁唯一的飽和色 */}
        <View style={{ marginTop: space.xl }}>
        <PhotoBlock photo={uiPhotos.arena} tint={t.primary} opacity={0.8} style={{ padding: space.xl }}>
          <T variant="caption" color="rgba(255,255,255,0.75)">對手</T>
          <T variant="title" color="#FFFFFF" style={{ marginTop: 2 }} numberOfLines={1}>{name}</T>
          {responding && theirScore !== undefined ? (
            <T variant="heading" color="#FFFFFF" style={{ marginTop: space.md }}>{`他答對了 ${theirScore} / 10，超過他就贏`}</T>
          ) : (
            <T variant="small" color="rgba(255,255,255,0.85)" style={{ marginTop: space.md }}>
              {'你先答，對方 3 天內回來答同一套題，兩邊都答完才出結果。'}
            </T>
          )}
        </PhotoBlock>
        </View>
        {/* 開打前就講這場值多少：下剋上的甜頭要在按「開始」之前看到，才會有人往上挑戰 */}
        {gap !== null ? <RewardPreview gap={gap} myCefr={myCefr!} oppCefr={oppCefr!} /> : null}
        <Card tone="soft" style={{ marginTop: space.xl, gap: space.md }}>
          <Line icon="list-outline" text="10 題單字，越後面越難：一半看假名選意思，一半看例句用假名格子拼出來" />
          <Line icon="timer-outline" text={`選擇題 ${SECONDS_PER_Q} 秒、拼字題 ${SECONDS_PER_FILL} 秒，時間到算答錯`} />
          <Line icon="trophy-outline" text="答對多的贏；同分比總時間，差 3 秒以內算平手" />
          <Line icon="trending-up-outline" text="贏了積分上升，贏過積分比你高的人加得更多" />
        </Card>
        <Button label="開始" icon="flash" style={{ marginTop: space.xl }} onPress={begin} />
        <Button label="先不要" variant="ghost" style={{ marginTop: space.sm }} onPress={() => navigation.goBack()} />
      </Screen>
    );
  }

  if (phase === 'loading' || phase === 'sending') {
    return (
      <Screen edges={['bottom']} scroll={false}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md }}>
          <ActivityIndicator color={t.primary} />
          <T color={t.sub}>{phase === 'loading' ? '出題中⋯⋯' : '對答案中⋯⋯'}</T>
        </View>
      </Screen>
    );
  }

  if (phase === 'error') {
    return (
      <Screen edges={['bottom']}>
        <View style={{ alignItems: 'center', paddingTop: space.section, gap: space.md }}>
          <Ionicons name="alert-circle-outline" size={40} color={t.faint} />
          <T variant="heading" style={{ textAlign: 'center' }}>{error}</T>
        </View>
        {/* 交卷失敗可以重送：題目和作答都還在，重送不會重新計時 */}
        {picks.length >= qs.length && qs.length ? (
          <Button label="重新送出" style={{ marginTop: space.xl }} onPress={() => void send(picks)} />
        ) : null}
        <Button label="回排行榜" variant="ghost" style={{ marginTop: space.sm }} onPress={() => navigation.goBack()} />
      </Screen>
    );
  }

  if (phase === 'done' && result) {
    const settled = !!result.outcome;
    const title = !settled ? '已送出！' : result.gek ? '下剋上！' : result.outcome === 'win' ? '你贏了！' : result.outcome === 'loss' ? '這場輸了' : '平手';
    return (
      <Screen edges={['bottom']}>
        <View style={{ backgroundColor: settled && result.outcome !== 'win' ? t.shell : t.primary, borderRadius: radius.xl, padding: space.xl }}>
          <T variant="kana" color="rgba(255,255,255,0.7)">けっか</T>
          <T variant="display" color="#FFFFFF" style={{ marginTop: 2 }}>{title}</T>
          {settled ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.lg }}>
              <Score label="你" n={result.score} ms={result.ms} />
              <T variant="heading" color="rgba(255,255,255,0.6)">vs</T>
              <Score label={name} n={result.theirScore ?? 0} ms={result.theirMs ?? 0} />
            </View>
          ) : (
            <T variant="heading" color="#FFFFFF" style={{ marginTop: space.md }}>{`你答對 ${result.score} / 10`}</T>
          )}
        </View>

        {settled ? (
          <Card tone="soft" style={{ marginTop: space.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View>
              <T variant="caption" color={t.faint}>排名賽積分</T>
              <T variant="numeral" color={t.heading}>{result.rating}</T>
            </View>
            <Pill icon={result.delta! >= 0 ? 'arrow-up' : 'arrow-down'} label={`${result.delta! >= 0 ? '+' : ''}${result.delta}`}
              color={result.delta! >= 0 ? t.success : t.danger} bg={result.delta! >= 0 ? t.successSoft : t.dangerSoft} />
          </Card>
        ) : null}
        {settled && result.sp !== undefined ? <SeasonGain r={result} /> : null}
        {!settled ? (
          <T variant="small" color={t.sub} style={{ marginTop: space.lg }}>
            {`${name} 下次打開 App 會看到你的戰帖。他 3 天內應戰就會出結果，沒應戰這場不計分。勝點和下剋上在結算時一起算。`}
          </T>
        ) : null}
        {xp ? <View style={{ flexDirection: 'row', marginTop: space.lg }}>
          <Pill icon="flash" label={`+${xp} XP`} color="#231A08" bg={t.gold} />
        </View> : null}
        <Button label="回排行榜" style={{ marginTop: space.xl }} onPress={() => navigation.goBack()} />
      </Screen>
    );
  }

  // ---- 答題 ----
  const q = qs[i];
  if (!q) return null;
  const v = vocabById(q.id);
  const answered = picked !== null;
  const bar6 = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1 }}><ProgressBar value={picks.length / qs.length} /></View>
        <T variant="caption" color={t.faint}>{i + 1} / {qs.length}</T>
      </View>
      {/* 倒數條：剩不到三分之一變紅 */}
      <View style={{ height: 6, borderRadius: 3, backgroundColor: t.surface2, marginTop: space.md, overflow: 'hidden' }}>
        <Animated.View style={{ height: 6, borderRadius: 3,
          width: bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
          backgroundColor: bar.interpolate({ inputRange: [0, 0.33, 0.34, 1], outputRange: [t.danger, t.danger, t.gold, t.gold] }) }} />
      </View>
    </>
  );
  const timeUp = answered && picked === -1 ? (
    <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: space.lg }}>
      <Pill icon="timer-outline" label="時間到" color={t.danger} bg={t.dangerSoft} />
    </View>
  ) : null;

  if (q.kind === 'fill') {
    // 正解從手機的題庫查，立刻顯示對錯；計分以後端為準
    const fill = exampleOf(q.id)?.fill;
    return (
      <Screen edges={['bottom']}>
        {bar6}
        <T variant="small" color={t.sub} style={{ marginTop: space.xl, marginBottom: space.md }}>用下面的假名拼出空格裡的字</T>
        <FillBlank sentence={q.sentence} zh={q.zh} tiles={q.tiles} len={q.len} answer={fill}
          result={answered ? { ok: typeof picked === 'string' && picked === fill, given: typeof picked === 'string' ? picked : '' } : null}
          onSubmit={text => choose(text)} tapPrefix="排名賽拼字" />
        {timeUp}
      </Screen>
    );
  }

  const right = v ? q.choices.indexOf(v.choices[0]) : -1;
  return (
    <Screen edges={['bottom']}>
      {bar6}
      <View style={{ alignItems: 'center', paddingVertical: space.xxl }}>
        <Text style={{ fontFamily: fonts.serifMedium, fontSize: q.kana.length > 7 ? 30 : 38, color: t.ink, textAlign: 'center' }}>{q.kana}</Text>
        <Text style={{ fontFamily: fonts.serifRegular, fontSize: 16, color: t.sub, marginTop: space.xs,
          opacity: answered && v && v.ja !== v.kana ? 1 : 0 }}>{v?.ja ?? ' '}</Text>
      </View>
      <View style={{ gap: space.sm }}>
        {q.choices.map((c, k) => {
          const isAns = k === right;
          const isPicked = k === picked;
          const bg = !answered ? t.surface2 : isAns ? t.successSoft : isPicked ? t.dangerSoft : t.surface2;
          const fg = !answered ? t.ink : isAns ? t.success : isPicked ? t.danger : t.faint;
          return (
            <Pressable key={k} tapId="排名賽選項" accessibilityRole="button" accessibilityLabel={c}
              onPress={() => choose(k)} disabled={answered}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: bg,
                borderRadius: radius.lg, paddingVertical: space.lg, paddingHorizontal: space.xl, opacity: pressed ? 0.75 : 1 })}>
              <T style={{ flex: 1, fontSize: 17 }} color={fg}>{c}</T>
              {answered && isAns ? <Ionicons name="checkmark-circle" size={22} color={t.success} /> : null}
              {answered && isPicked && !isAns ? <Ionicons name="close-circle" size={22} color={t.danger} /> : null}
            </Pressable>
          );
        })}
      </View>
      {timeUp}
    </Screen>
  );
}

function Score({ label, n, ms }: { label: string; n: number; ms: number }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <T variant="caption" color="rgba(255,255,255,0.7)" numberOfLines={1}>{label}</T>
      <Text style={{ fontSize: 40, lineHeight: 46, fontWeight: '800', letterSpacing: -1, color: '#FFFFFF' }}>{n}</Text>
      <T variant="caption" color="rgba(255,255,255,0.7)">{`${Math.round(ms / 1000)} 秒`}</T>
    </View>
  );
}

function Line({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
      <Ionicons name={icon} size={18} color={t.primary} style={{ marginTop: 1 }} />
      <T variant="small" color={t.ink} style={{ flex: 1 }}>{text}</T>
    </View>
  );
}

/** 開打前的獎勵預告：贏／平／輸各拿幾個勝點，對上比自己高級的標「下剋上」 */
function RewardPreview({ gap, myCefr, oppCefr }: { gap: number; myCefr: string; oppCefr: string }) {
  const t = useTheme();
  const rows: { label: string; sp: number; color: string }[] = [
    { label: '贏', sp: seasonPoints('win', gap, 1), color: t.success },
    { label: '平', sp: seasonPoints('draw', gap, 0), color: t.sub },
    { label: '輸', sp: seasonPoints('loss', gap, 0), color: t.danger },
  ];
  const untested = !myCefr || !oppCefr;
  // 等級有差、但被積分抵銷了：要講原因，不然看到兩張不同的等級卻照同級算會以為壞了
  const raw = levelGap(myCefr, oppCefr);
  const note = untested ? `${!myCefr ? '你' : '對方'}還沒做程度測驗，這場照同級算：贏 3 點。測過才有下剋上加成`
    : raw > 0 && gap === 0 ? '你的等級比對方低，但積分比他高：實際打起來你比較強，這場照同級算'
    : raw < 0 && gap === 0 ? '對方等級比你低，但積分比你高：這場照同級算，贏了一樣 3 點'
    : gap > 0 ? `對方高你 ${gap} 級：贏了就是下剋上，勝點加倍、另加 ${gap * GEKOKUJO_XP} XP；輸了也有 1 點`
    : gap < 0 ? `對方低你 ${-gap} 級：贏了勝點比較少，專挑程度低的刷不划算`
    : '同級對決：贏 3 點，連勝 3 場以上每場再 +1';
  return (
    <Card style={{ marginTop: space.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <T variant="caption" color={t.faint}>你</T>
          <CefrTag cefr={myCefr} />
        </View>
        <View style={{ flex: 1, alignItems: 'center' }}>
          {gap > 0 ? <Pill label="下剋上" icon="flame" color="#FFFFFF" bg={t.primary} />
            : <T variant="heading" color={t.faint}>vs</T>}
        </View>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <T variant="caption" color={t.faint}>對手</T>
          <CefrTag cefr={oppCefr} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg }}>
        {rows.map(r => (
          <View key={r.label} style={{ flex: 1, alignItems: 'center', paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: t.surface2 }}>
            <T variant="caption" color={r.color} style={{ fontWeight: '800' }}>{r.label}</T>
            <T style={{ fontSize: 18, fontWeight: '800' }} color={t.ink}>{`+${r.sp}`}</T>
            <T variant="caption" color={t.faint}>勝點</T>
          </View>
        ))}
      </View>
      <T variant="caption" color={t.sub} style={{ marginTop: space.md }}>{note}</T>
    </Card>
  );
}

/** 結算後的賽季收穫：勝點、下剋上、連勝 */
function SeasonGain({ r }: { r: SubmitResult }) {
  const t = useTheme();
  const lines: { icon: keyof typeof Ionicons.glyphMap; text: string; hot?: boolean }[] = [];
  if (r.gek) lines.push({ icon: 'flame', text: `贏了比你高 ${r.gek} 級的對手，勝點加倍、另加 ${r.gek * GEKOKUJO_XP} XP`, hot: true });
  if (r.outcome === 'loss' && r.sp) lines.push({ icon: 'shield-checkmark', text: '輸給比你高級的對手，敢挑戰也有 1 點' });
  if ((r.streak ?? 0) >= 2) lines.push({ icon: 'trending-up', text: `${r.streak} 連勝${(r.streak ?? 0) >= 3 ? '，每場多 1 點' : '，再贏一場開始每場多 1 點'}` });
  return (
    <Card tone="soft" style={{ marginTop: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <T variant="caption" color={t.faint}>{`第 ${r.season ?? ''} 季勝點`}</T>
          <T variant="heading">{`${r.seasonSp ?? 0} 點`}</T>
        </View>
        <Pill label={`+${r.sp ?? 0}`} color="#231A08" bg={t.gold} />
      </View>
      {lines.length ? <View style={{ marginTop: space.md, gap: space.sm }}>
        {lines.map(l => (
          <View key={l.text} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
            <Ionicons name={l.icon} size={16} color={l.hot ? t.primary : t.sub} style={{ marginTop: 1 }} />
            <T variant="small" color={l.hot ? t.primary : t.ink} style={{ flex: 1, fontWeight: l.hot ? '700' : '400' }}>{l.text}</T>
          </View>
        ))}
      </View> : null}
    </Card>
  );
}
