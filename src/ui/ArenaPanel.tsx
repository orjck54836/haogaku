import { useCallback, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { Pressable } from './Tap';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { T, Card, Button, Pill, Rule, Avatar, SectionTitle } from '.';
import { useTheme, space, radius } from '../theme';
import { useData, LeaderRow } from '../state/data';
import { useAuth } from '../state/auth';
import { RootStack } from '../navigation';
import CefrTag from './CefrTag';
import PhotoBlock from './PhotoBlock';
import { uiPhotos } from './images';
import { BadgeChip, activeBadge } from './ArenaBits';
import { GEKOKUJO_XP } from '../lib/rank';
import {
  ArenaLog, ArenaRow, Battle, RecentRow, START_RATING, SeasonTop,
  fetchArenaLog, fetchArenaTop, fetchIncoming, fetchWaiting, fetchSeasonResult, timeLeft, currentSeason,
  seasonOf, seasonStart, seasonEnd, effectiveGap, seasonPoints, densePlaces, MEDALS, SEASON_MIN_GAMES, Badge,
} from '../lib/arena';

type Nav = NativeStackNavigationProp<RootStack>;

/** 對手清單的一列：XP 榜上的人併上他的積分。還沒打過的人用起始積分排，標「未參賽」 */
type Foe = { uid: string; name: string; photo: string; rating: number; rated: boolean; w: number; l: number; badges?: Badge[] };

const md = (t: number) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
/** 「剩 5 天」「剩 7 小時」：賽季倒數，最後一天要看得出急 */
function seasonLeft(end: number, now = Date.now()) {
  const ms = Math.max(0, end - now);
  const days = Math.floor(ms / 86_400_000);
  return days >= 1 ? `剩 ${days} 天` : `剩 ${Math.max(1, Math.ceil(ms / 3600_000))} 小時`;
}

const resultLabel: Record<RecentRow['result'], string> = {
  win: '勝', loss: '敗', draw: '和', waiting: '等待應戰', expired: '對方未應戰',
};

/**
 * 排行榜的「排名賽」分頁。
 *
 * 對手清單不是只列積分榜（arena）上的人：排名賽剛上線時積分榜是空的，
 * 只列它的話第一個人找不到任何人可以挑戰。所以拿 XP 榜當底，併上積分，
 * 有積分的照積分排、沒打過的以起始積分 1000 排進去。
 *
 * 收到的戰帖排在最上面：那是別人在等你，而且 3 天會過期。
 *
 * 最上面是賽季卡：第幾季、剩幾天、自己的等級和勝點。積分（Elo）不上這頁：
 * 一頁兩個分數，使用者分不清哪個決定名次；它只用來擋故意考低（effectiveGap），照樣在算。兩週一季、前幾名有徽章，
 * 倒數要一進來就看到——那是「今天就去打一場」的理由。
 */
/** refreshKey：排行榜頁下拉更新時加一，這裡跟著重讀 */
export default function ArenaPanel({ leaders, refreshKey }: { leaders: LeaderRow[] | null; refreshKey: number }) {
  const t = useTheme();
  const d = useData();
  const nav = useNavigation<Nav>();
  const { user } = useAuth();
  const uid = user?.uid ?? '';
  const [loading, setLoading] = useState(true);
  /** null：沒事；'denied'：規則沒部署；'net'：連不上。兩種要講不同的話（理由同 LeaderboardScreen） */
  const [error, setError] = useState<null | 'denied' | 'net'>(null);
  const [log, setLog] = useState<ArenaLog | null>(null);
  const [top, setTop] = useState<ArenaRow[]>([]);
  const [incoming, setIncoming] = useState<Battle[]>([]);
  const [waiting, setWaiting] = useState<Battle[]>([]);
  const [lastSeason, setLastSeason] = useState<SeasonTop[] | null>(null);
  const [showRules, setShowRules] = useState(false);
  const season = seasonOf(Date.now());

  // 每次回到這頁都重讀：打完一場回來，積分和戰帖都變了
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    let alive = true;
    setError(null);
    // 上季結果讀不到不影響整頁（規則還沒部署、或還沒結算），單獨吞掉
    Promise.all([fetchArenaLog(uid), fetchArenaTop(), fetchIncoming(uid), fetchWaiting(uid),
      fetchSeasonResult(season - 1).catch(() => null)])
      .then(([l, tp, inc, w, last]) => { if (!alive) return; setLog(l); setTop(tp); setIncoming(inc); setWaiting(w); setLastSeason(last); })
      .catch((e: any) => { if (alive) setError(e?.code === 'permission-denied' ? 'denied' : 'net'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [uid, refreshKey]));

  if (!d.profile.leaderboard) {
    return (
      <Card tone="soft" style={{ marginTop: space.xl }}>
        <T variant="heading">先加入排行榜</T>
        <T variant="small" color={t.sub} style={{ marginTop: space.xs }}>
          {'排名賽的對手來自排行榜，你的暱稱也會出現在對方的戰帖上。到「我的 → 學習設定 → 排行榜」打開就能參加。'}
        </T>
      </Card>
    );
  }
  if (loading) return <View style={{ paddingVertical: space.section * 2, alignItems: 'center' }}><ActivityIndicator color={t.primary} /></View>;
  if (error || !log) {
    return (
      <View style={{ paddingVertical: space.section, alignItems: 'center', gap: space.md }}>
        <Ionicons name="cloud-offline-outline" size={40} color={t.faint} />
        <T color={t.sub} style={{ textAlign: 'center' }}>
          {error === 'denied'
            ? '排名賽還沒啟用。請管理者部署 Firestore 規則（firebase deploy --only firestore:rules）'
            : '讀不到排名賽的資料，請確認網路後下拉更新'}
        </T>
      </View>
    );
  }

  const ratingOf = new Map(top.map(r => [r.uid, r]));
  // 積分榜那筆沒有程度，要從 XP 榜那筆拿
  const cefrOf = new Map((leaders ?? []).map(r => [r.uid, r.cefr]));
  const foes: Foe[] = [];
  const seen = new Set<string>();
  for (const r of top) {
    seen.add(r.uid);
    foes.push({ uid: r.uid, name: r.name, photo: r.photo, rating: r.rating, rated: true, w: r.w, l: r.l, badges: r.badges });
  }
  for (const r of leaders ?? []) {
    if (seen.has(r.uid)) continue;
    foes.push({ uid: r.uid, name: r.name, photo: r.photo, rating: START_RATING, rated: false, w: 0, l: 0 });
  }
  // 同分時有積分的排前面：打過的人比「還沒打過的 1000」更像一個真的名次
  foes.sort((x, y) => y.rating - x.rating || Number(y.rated) - Number(x.rated));
  const waitingFor = new Set(waiting.map(b => b.b));
  // 同一對一季只打一場（後端 battleStart 擋）。這裡先標出來，不然按了挑戰才被拒
  const playedThisSeason = new Set(log.recent
    .filter(r => (r.result === 'win' || r.result === 'loss' || r.result === 'draw') && seasonOf(r.at) === season)
    .map(r => r.opp));
  const challengedBy = new Map(incoming.map(b => [b.a, b]));
  const myBadge = activeBadge(log.badges);
  const myCefr = d.progress.placement?.cefr ?? '';
  // 本季排名：積分榜上這季打過的人，照勝點排（後端結算用同一套順序）
  const standings = top
    .map(r => ({ r, st: currentSeason(r) }))
    .filter(x => x.st.sw + x.st.sl + x.st.sd > 0)
    .sort((x, y) => y.st.sp - x.st.sp || y.st.gek - x.st.gek || y.st.sw - x.st.sw || y.r.rating - x.r.rating);
  const myGames = log.cur.sw + log.cur.sl + log.cur.sd;
  // 名次和後端發牌用同一套：同分並列、不跳號
  const places = densePlaces(standings.map(x => x.st.sp));
  const myIdx = standings.findIndex(x => x.r.uid === uid);
  const mySeasonPlace = myIdx >= 0 ? places[myIdx] : 0;
  // 應戰時用對方發起那一刻鎖定的等級：結算也是照那兩格算，預告才會對得上
  const ratingNow = (u: string) => ratingOf.get(u)?.rating ?? START_RATING;
  // 預告和後端結算用同一條規則：等級低、積分也不比對方高才算下剋上
  const gapWith = (u: string) => effectiveGap(myCefr, cefrOf.get(u), log.rating, ratingNow(u));
  const accept = (b: Battle) => nav.navigate('Battle', { battleId: b.id, oppName: b.aName, theirScore: b.aScore,
    myCefr: b.bCefr ?? myCefr, oppCefr: b.aCefr ?? cefrOf.get(b.a) ?? '', myRating: log.rating, oppRating: ratingNow(b.a) });

  return (
    <View>
      {/* 賽季卡：整個分頁唯一的飽和色 */}
      <View style={{ marginTop: space.xl }}>
        <PhotoBlock photo={uiPhotos.arena} tint={t.primary} opacity={0.8} style={{ padding: space.xl }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <T variant="caption" color="rgba(255,255,255,0.8)" style={{ letterSpacing: 1 }}>
              {`第 ${season} 季 · ${md(seasonStart(season))}〜${md(seasonEnd(season) - 1)}`}
            </T>
            <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.18)' }}>
              <T variant="caption" color="#FFFFFF" style={{ fontWeight: '800' }}>{seasonLeft(seasonEnd(season))}</T>
            </View>
          </View>
          <View style={{ marginTop: space.lg }}>
            <T variant="caption" color="rgba(255,255,255,0.75)">你的等級</T>
            <T variant="title" color="#FFFFFF">{myCefr || '未測'}</T>
          </View>
          {!myCefr ? (
            <T variant="caption" color="rgba(255,255,255,0.85)" style={{ marginTop: space.xs }}>
              {'還沒測程度：每場都照同級算，拿不到下剋上加成'}
            </T>
          ) : null}
          <View style={{ flexDirection: 'row', marginTop: space.lg, paddingTop: space.md, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.2)' }}>
            {[
              { n: String(log.cur.sp), l: '本季勝點' },
              { n: mySeasonPlace ? `#${mySeasonPlace}` : '—', l: '本季名次' },
              { n: String(log.cur.gek), l: '下剋上' },
              { n: String(log.streak), l: '連勝' },
            ].map((x, i) => (
              <View key={x.l} style={{ flex: 1, alignItems: 'center', borderLeftWidth: i ? 1 : 0, borderLeftColor: 'rgba(255,255,255,0.2)' }}>
                <T style={{ fontSize: 20, fontWeight: '800', letterSpacing: -0.5 }} color="#FFFFFF">{x.n}</T>
                <T variant="caption" color="rgba(255,255,255,0.75)">{x.l}</T>
              </View>
            ))}
          </View>
          <T variant="caption" color="rgba(255,255,255,0.85)" style={{ marginTop: space.md }}>
            {myGames < SEASON_MIN_GAMES
              ? `這季再打 ${SEASON_MIN_GAMES - myGames} 場就能進排名。季末勝點最高的三個分數拿金銀銅，同分一起拿。`
              : `季末勝點最高的三個分數拿金銀銅，同分一起拿。徽章掛在名字旁邊一整季。`}
          </T>
        </PhotoBlock>
      </View>

      {myBadge ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.lg }}>
          <BadgeChip badge={myBadge} big />
          <T variant="caption" color={t.sub}>{`掛到第 ${season} 季結束`}</T>
        </View>
      ) : null}

      {/* 勝點怎麼算：收起來，第一次來的人點開看一次就懂 */}
      <Pressable tapId="排名賽｜規則" accessibilityRole="button" accessibilityLabel="勝點怎麼算" onPress={() => setShowRules(v => !v)}
        style={({ pressed }) => ({ marginTop: space.lg, opacity: pressed ? 0.7 : 1 })}>
        <Card tone="soft">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Ionicons name="help-circle-outline" size={18} color={t.primary} />
            <T variant="heading" style={{ flex: 1 }}>勝點怎麼算？</T>
            <Ionicons name={showRules ? 'chevron-up' : 'chevron-down'} size={16} color={t.faint} />
          </View>
          {showRules ? <View style={{ marginTop: space.md, gap: space.sm }}>
            <RuleLine icon="flash" text={`同級贏 ${seasonPoints('win', 0, 1)} 點、平手 ${seasonPoints('draw', 0, 0)} 點、輸 0 點`} />
            <RuleLine icon="flame" hot text={`下剋上：贏比你高 1 級的（例如 A2 贏 B1）${seasonPoints('win', 1, 1)} 點、高 2 級 ${seasonPoints('win', 2, 1)} 點，每高一級另加 ${GEKOKUJO_XP} XP`} />
            <RuleLine icon="shield-checkmark" text="輸給比你高級的也有 1 點：敢挑戰就有收穫" />
            <RuleLine icon="trending-down" text="贏比你低級的，每低一級少 1 點（最少 1 點）" />
            <RuleLine icon="help-circle" text="等級看程度測驗（A1〜C2），任一方沒測就照同級算；等級在發起挑戰時鎖定" />
            <RuleLine icon="stats-chart" text="故意把測驗考低也沒用：系統看的是實際對戰成績，打得比對方強就照同級算" />
            <RuleLine icon="trending-up" text="連勝 3 場以上，每場再 +1" />
            <RuleLine icon="calendar" text={`兩週一季，勝點每季歸零；至少打 ${SEASON_MIN_GAMES} 場才進排名`} />
            <RuleLine icon="people" text="同一個對手一季只能打一場，下一季再來" />
            <RuleLine icon="medal" text="季末勝點最高的三個分數拿金、銀、銅，同分的人一起拿；徽章掛到下一季結束" />
          </View> : null}
        </Card>
      </Pressable>

      {incoming.length ? <>
        <SectionTitle title={`收到的戰帖（${incoming.length}）`} />
        <View style={{ gap: space.sm }}>
          {incoming.map(b => (
            <Card key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Avatar name={b.aName} photo={b.aPhoto} size={38} bg={t.surface2} fg={t.sub} />
              <View style={{ flex: 1 }}>
                <T variant="heading" numberOfLines={1}>{b.aName}</T>
                <T variant="caption" color={t.sub}>{`答對 ${b.aScore ?? 0} / 10 · ${timeLeft(b.expiresAt)}`}</T>
              </View>
              <Button label="應戰" size="md" tapId="排名賽 應戰" onPress={() => accept(b)} />
            </Card>
          ))}
        </View>
      </> : null}

      {waiting.length ? <>
        <SectionTitle title="等對方應戰" />
        <Card tone="soft" style={{ paddingVertical: space.xs }}>
          {waiting.map((b, k) => (
            <View key={b.id}>
              {k ? <Rule /> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md }}>
                <T variant="heading" numberOfLines={1} style={{ flex: 1 }}>{b.bName}</T>
                <T variant="caption" color={t.sub}>{`你答對 ${b.aScore ?? 0} · ${timeLeft(b.expiresAt)}`}</T>
              </View>
            </View>
          ))}
        </Card>
      </> : null}

      {standings.length ? <>
        <SectionTitle title={`第 ${season} 季排名`} ja="ばんづけ" />
        <Card tone="soft" style={{ paddingVertical: space.xs }}>
          {standings.slice(0, 10).map(({ r, st }, k) => {
            const games = st.sw + st.sl + st.sd;
            return (
              <View key={r.uid}>
                {k ? <Rule /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md }}>
                  <T style={{ width: 22, textAlign: 'center', fontSize: 16, fontWeight: '800' }} color={places[k] <= MEDALS ? t.gold : t.faint}>{places[k]}</T>
                  <Avatar name={r.name} photo={r.photo} size={30} bg={t.surface2} fg={t.sub} />
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <T variant="heading" numberOfLines={1} style={{ flexShrink: 1 }} color={r.uid === uid ? t.primary : t.ink}>{r.uid === uid ? `${r.name}（你）` : r.name}</T>
                      <CefrTag cefr={cefrOf.get(r.uid)} />
                    </View>
                    <T variant="caption" color={t.sub}>
                      {`${st.sw} 勝 ${st.sl} 敗${st.gek ? ` · 下剋上 ${st.gek}` : ''}${games < SEASON_MIN_GAMES ? ` · 再 ${SEASON_MIN_GAMES - games} 場進榜` : ''}`}
                    </T>
                  </View>
                  <T style={{ fontSize: 17, fontWeight: '800' }} color={t.ink}>{st.sp}</T>
                  <T variant="caption" color={t.faint}>點</T>
                </View>
              </View>
            );
          })}
        </Card>
      </> : null}

      {lastSeason && lastSeason.length ? <>
        <SectionTitle title={`第 ${season - 1} 季得牌`} />
        {/* 同分並列，所以可能不只三個人：照名次排，一列一個 */}
        <Card tone="soft" style={{ paddingVertical: space.xs }}>
          {[...lastSeason].sort((a, b) => a.place - b.place).map((p, k) => (
            <View key={p.uid}>
              {k ? <Rule /> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md }}>
                <BadgeChip badge={{ season: season - 1, place: p.place }} />
                <Avatar name={p.name} photo={p.photo} size={30} bg={t.surface2} fg={t.sub} />
                <T variant="heading" numberOfLines={1} style={{ flex: 1 }}>{p.name}</T>
                <T variant="caption" color={t.sub}>{`${p.sp} 點`}</T>
              </View>
            </View>
          ))}
        </Card>
      </> : null}

      <SectionTitle title="挑戰對手" />
      <T variant="caption" color={t.sub} style={{ marginTop: -space.sm, marginBottom: space.sm }}>
        {'挑程度比你高的人，贏了就是下剋上。'}
      </T>
      {foes.filter(f => f.uid !== uid).length === 0 ? (
        <T variant="small" color={t.sub}>{'排行榜上還沒有其他人。邀朋友一起來學，就有人可以挑戰了。'}</T>
      ) : (
        <View>
          {foes.map((f, k) => {
            const me = f.uid === uid;
            const inc = challengedBy.get(f.uid);
            return (
              <View key={f.uid}>
                {k ? <Rule /> : null}
                <View style={{
                  flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md,
                  paddingHorizontal: me ? space.md : 0, marginHorizontal: me ? -space.md : 0,
                  backgroundColor: me ? t.primarySoft : 'transparent', borderRadius: me ? radius.lg : 0,
                }}>
                  <Avatar name={f.name} photo={f.photo} size={36} bg={t.surface2} fg={t.sub} />
                  <View style={{ flex: 1 }}>
                    {/* 實力標籤：挑對手看的是程度。積分不秀（見檔頭），清單仍照它排，強的在上面 */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <T variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>{f.name}</T>
                      <CefrTag cefr={cefrOf.get(f.uid)} />
                      {activeBadge(f.badges) ? <BadgeChip badge={activeBadge(f.badges)!} /> : null}
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
                      <T variant="caption" color={t.sub}>
                        {f.rated ? `${f.w} 勝 ${f.l} 敗` : '未參賽'}
                      </T>
                      {!me && gapWith(f.uid) > 0 ? (
                        <T variant="caption" color={t.primary} style={{ fontWeight: '800' }}>
                          {`下剋上 +${seasonPoints('win', gapWith(f.uid), 1)}`}
                        </T>
                      ) : null}
                    </View>
                  </View>
                  {me ? <Pill label="你" color={t.primary} bg="#FFFFFF" />
                    : inc ? <Button label="應戰" size="md" tapId="排名賽 應戰" onPress={() => accept(inc)} />
                    : waitingFor.has(f.uid) ? <Pill label="等待中" color={t.faint} />
                    : playedThisSeason.has(f.uid) ? <Pill label="本季已打過" color={t.faint} />
                    : <Button label="挑戰" size="md" variant="secondary" tapId="排名賽 挑戰"
                        onPress={() => nav.navigate('Battle', { opponent: { uid: f.uid, name: f.name },
                          myCefr, oppCefr: cefrOf.get(f.uid) ?? '', myRating: log.rating, oppRating: f.rating })} />}
                </View>
              </View>
            );
          })}
        </View>
      )}

      {log.recent.length ? <>
        <SectionTitle title="最近戰績" />
        <Card tone="soft" style={{ paddingVertical: space.xs }}>
          {log.recent.slice(0, 10).map((r, k) => {
            const color = r.result === 'win' ? t.success : r.result === 'loss' ? t.danger : t.faint;
            return (
              <View key={r.id}>
                {k ? <Rule /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md }}>
                  <View style={{ minWidth: 36, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: t.surface2, alignItems: 'center' }}>
                    <T variant="caption" color={color} style={{ fontWeight: '800' }}>{resultLabel[r.result]}</T>
                  </View>
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <T variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>{r.oppName}</T>
                    {r.gek ? <Pill label="下剋上" color="#FFFFFF" bg={t.primary} /> : null}
                  </View>
                  {r.sp ? <T variant="caption" color={t.gold} style={{ fontWeight: '800' }}>{`+${r.sp} 點`}</T> : null}
                  <T variant="caption" color={t.sub}>{r.their === null ? `${r.my} 題` : `${r.my} : ${r.their}`}</T>
                  {r.delta ? <T variant="caption" color={color} style={{ width: 34, textAlign: 'right', fontWeight: '700' }}>
                    {r.delta > 0 ? `+${r.delta}` : r.delta}</T> : <View style={{ width: 34 }} />}
                </View>
              </View>
            );
          })}
        </Card>
      </> : null}
    </View>
  );
}

function RuleLine({ icon, text, hot }: { icon: keyof typeof Ionicons.glyphMap; text: string; hot?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
      <Ionicons name={icon} size={15} color={hot ? t.primary : t.sub} style={{ marginTop: 2 }} />
      <T variant="small" color={hot ? t.primary : t.ink} style={{ flex: 1, fontWeight: hot ? '700' : '400' }}>{text}</T>
    </View>
  );
}
