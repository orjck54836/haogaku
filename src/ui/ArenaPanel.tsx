import { useCallback, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { T, Card, Button, Pill, Rule, Avatar, SectionTitle } from '.';
import { useTheme, space, radius } from '../theme';
import { useData, LeaderRow } from '../state/data';
import { useAuth } from '../state/auth';
import { RootStack } from '../navigation';
import {
  ArenaLog, ArenaRow, Battle, RecentRow, START_RATING,
  fetchArenaLog, fetchArenaTop, fetchIncoming, fetchWaiting, timeLeft,
} from '../lib/arena';

type Nav = NativeStackNavigationProp<RootStack>;

/** 對手清單的一列：XP 榜上的人併上他的積分。還沒打過的人用起始積分排，標「未參賽」 */
type Foe = { uid: string; name: string; photo: string; rating: number; rated: boolean; w: number; l: number };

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

  // 每次回到這頁都重讀：打完一場回來，積分和戰帖都變了
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    let alive = true;
    setError(null);
    Promise.all([fetchArenaLog(uid), fetchArenaTop(), fetchIncoming(uid), fetchWaiting(uid)])
      .then(([l, tp, inc, w]) => { if (!alive) return; setLog(l); setTop(tp); setIncoming(inc); setWaiting(w); })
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
  const foes: Foe[] = [];
  const seen = new Set<string>();
  for (const r of top) {
    seen.add(r.uid);
    foes.push({ uid: r.uid, name: r.name, photo: r.photo, rating: r.rating, rated: true, w: r.w, l: r.l });
  }
  for (const r of leaders ?? []) {
    if (seen.has(r.uid)) continue;
    foes.push({ uid: r.uid, name: r.name, photo: r.photo, rating: START_RATING, rated: false, w: 0, l: 0 });
  }
  // 同分時有積分的排前面：打過的人比「還沒打過的 1000」更像一個真的名次
  foes.sort((x, y) => y.rating - x.rating || Number(y.rated) - Number(x.rated));
  const waitingFor = new Set(waiting.map(b => b.b));
  const challengedBy = new Map(incoming.map(b => [b.a, b]));
  const played = log.w + log.l + log.d;
  const myPlace = ratingOf.has(uid) ? top.findIndex(r => r.uid === uid) + 1 : 0;

  const accept = (b: Battle) => nav.navigate('Battle', { battleId: b.id, oppName: b.aName, theirScore: b.aScore });

  return (
    <View>
      {/* 自己的積分 */}
      <Card tone="soft" style={{ marginTop: space.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="flash" size={22} color={t.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <T variant="caption" color={t.faint}>排名賽積分</T>
            <T variant="heading" style={{ marginTop: 1 }}>
              {played ? (myPlace ? `第 ${myPlace} 名` : '已參賽') : '還沒打過'}
            </T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T style={{ fontSize: 19, fontWeight: '800', letterSpacing: -0.5 }} color={t.ink}>{log.rating}</T>
            <T variant="caption" color={t.sub}>{`${log.w} 勝 ${log.l} 敗${log.d ? ` ${log.d} 和` : ''}`}</T>
          </View>
        </View>
        {!played ? (
          <T variant="caption" color={t.sub} style={{ marginTop: space.md }}>
            {'在下面挑一位對手，10 題單字定勝負。贏了加積分，贏過比你強的人加更多。'}
          </T>
        ) : null}
      </Card>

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

      <SectionTitle title="挑戰對手" />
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
                  <T style={{ width: 26, textAlign: 'center', fontSize: 16, fontWeight: '800' }} color={k < 3 ? t.gold : t.faint}>{k + 1}</T>
                  <Avatar name={f.name} photo={f.photo} size={36} bg={t.surface2} fg={t.sub} />
                  <View style={{ flex: 1 }}>
                    <T variant="heading" numberOfLines={1}>{f.name}</T>
                    <T variant="caption" color={t.sub}>
                      {f.rated ? `${f.rating} · ${f.w} 勝 ${f.l} 敗` : '未參賽'}
                    </T>
                  </View>
                  {me ? <Pill label="你" color={t.primary} bg="#FFFFFF" />
                    : inc ? <Button label="應戰" size="md" tapId="排名賽 應戰" onPress={() => accept(inc)} />
                    : waitingFor.has(f.uid) ? <Pill label="等待中" color={t.faint} />
                    : <Button label="挑戰" size="md" variant="secondary" tapId="排名賽 挑戰"
                        onPress={() => nav.navigate('Battle', { opponent: { uid: f.uid, name: f.name } })} />}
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
                  <T variant="heading" numberOfLines={1} style={{ flex: 1 }}>{r.oppName}</T>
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
