import { useState } from 'react';
import { View, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable } from './Tap';
import { T, Card, ProgressBar, Rule } from './index';
import { useTheme, space, radius } from '../theme';
import { useData } from '../state/data';
import { routeProgress, currentChapter, topicProgress } from '../content/curriculum';
import { topics } from '../content/topics';
import { photoFor } from './images';
import { RootStack } from '../navigation';
import { track } from '../lib/analytics';
import { reviewKey } from '../lib/chapterReview';

/**
 * 主題頁頂端的「你的旅程」：現在這一章的 4 個主題，和展開看全部章節。
 *
 * 主題頁原本只有依分類排的照片牆，87 個主題攤開來，看不出該先上哪個、自己走到哪裡——
 * 這張卡回答這兩件事（路線的理由見 content/routes.ts）。下面的照片牆照舊留著，
 * 想跳著上的人還是自己挑。
 *
 * 白卡不用色塊：主題頁的飽和色已經給了上面的語言基礎橫幅。
 * 這個目標還沒有路線時整張不出現。
 */
export default function RouteCard() {
  const t = useTheme();
  const d = useData();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const [all, setAll] = useState(false);
  const chapters = routeProgress(d.profile.goal, d.progress.completed);
  if (!chapters) return null;
  const cur = currentChapter(d.profile.goal, d.progress.completed);
  const doneCount = chapters.filter(c => c.done >= c.total).length;
  const reviewed = (c: (typeof chapters)[number]) => d.progress.chapterReview[reviewKey(d.profile.goal, c)];
  /**
   * 最近走完、還沒做過總複習的那一章，在卡上掛一列提醒。
   * 完成頁的那顆按鈕只在跨過那一刻出現，當下沒按的人之後就只剩這裡找得到
   */
  const pendingReview = [...chapters].reverse().find(c => c.done >= c.total);
  const reviewDue = pendingReview && !reviewed(pendingReview) ? pendingReview : null;
  const openReview = (n: number) => nav.navigate('ChapterReview', { chapter: n, from: 'route' });

  return (
    <Card raised style={{ marginTop: space.xl, padding: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <T variant="kana" color={t.faint}>たびのみち</T>
        <T variant="caption" color={t.faint}>{`走完 ${doneCount} / ${chapters.length} 章`}</T>
      </View>

      {cur ? (
        <>
          <T variant="caption" color={t.primary} style={{ marginTop: space.sm, fontWeight: '800' }}>{`第 ${cur.n} 章`}</T>
          <T style={{ fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.3, marginTop: 2 }} color={t.ink}>{cur.title}</T>
          <T variant="small" color={t.sub} style={{ marginTop: 2 }}>{cur.desc}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md }}>
            <View style={{ flex: 1 }}><ProgressBar value={cur.done / cur.total} color={t.primary} /></View>
            <T variant="caption" color={t.sub}>{`${cur.done}/${cur.total}`}</T>
          </View>

          <View style={{ marginTop: space.md, gap: space.xs }}>
            {cur.topics.map(id => {
              const tp = topics.find(x => x.id === id);
              if (!tp) return null;
              const p = topicProgress(id, d.progress.completed);
              const done = p.done >= p.total;
              // 這章裡第一個還沒走完的就是「現在這一站」
              const here = !done && cur.topics.find(x => topicProgress(x, d.progress.completed).done < topicProgress(x, d.progress.completed).total) === id;
              const photo = photoFor(id, tp.cat);
              return (
                <Pressable key={id} tapId="旅程・主題" accessibilityRole="button" accessibilityLabel={tp.title}
                  onPress={() => nav.navigate('Topic', { topicId: id })}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.sm,
                    borderRadius: radius.lg, backgroundColor: here ? t.primarySoft : 'transparent', opacity: pressed ? 0.7 : 1 })}>
                  <View style={{ width: 44, height: 44, borderRadius: radius.md, overflow: 'hidden', backgroundColor: t.surface2 }}>
                    {photo ? <Image source={photo} resizeMode="cover" style={{ width: 44, height: 44, opacity: done ? 0.45 : 1 }} /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontSize: 16, fontWeight: '700' }} color={done ? t.sub : t.ink}>{tp.title}</T>
                    <T variant="caption" color={here ? t.primary : t.faint}>{done ? '走過了' : here ? `現在這一站・${p.done}/${p.total} 堂` : `${p.done}/${p.total} 堂`}</T>
                  </View>
                  {done
                    ? <Ionicons name="checkmark-circle" size={22} color={t.success} />
                    : <Ionicons name="chevron-forward" size={18} color={t.faint} />}
                </Pressable>
              );
            })}
          </View>
        </>
      ) : (
        <T style={{ fontSize: 18, fontWeight: '800', marginTop: space.sm }} color={t.ink}>整條路線都走完了</T>
      )}

      {reviewDue ? (
        <Pressable tapId="章末總複習・旅程卡" accessibilityRole="button" accessibilityLabel={`第 ${reviewDue.n} 章總複習`}
          onPress={() => openReview(reviewDue.n)}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md,
            padding: space.md, borderRadius: radius.lg, backgroundColor: t.surface2, opacity: pressed ? 0.7 : 1 })}>
          <View style={{ width: 36, height: 36, borderRadius: radius.pill, backgroundColor: t.ink, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="refresh" size={18} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 15, fontWeight: '700' }} color={t.ink}>{`第 ${reviewDue.n} 章總複習・10 題`}</T>
            <T variant="caption" color={t.sub}>四個主題混在一起考，加上你之前答錯的題</T>
          </View>
          <Ionicons name="chevron-forward" size={18} color={t.faint} />
        </Pressable>
      ) : null}

      <Pressable tapId={all ? '旅程・收起' : '旅程・全部章節'} accessibilityRole="button"
        onPress={() => { if (!all) track('route_all_open', {}); setAll(!all); }}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
          marginTop: space.md, paddingVertical: space.sm, opacity: pressed ? 0.6 : 1 })}>
        <T variant="small" color={t.primary} style={{ fontWeight: '700' }}>{all ? '收起' : `看全部 ${chapters.length} 章`}</T>
        <Ionicons name={all ? 'chevron-up' : 'chevron-down'} size={16} color={t.primary} />
      </Pressable>

      {all ? (
        <View style={{ marginTop: space.xs }}>
          {chapters.map((c, i) => {
            const done = c.done >= c.total;
            const isCur = cur?.n === c.n;
            const names = c.topics.map(id => topics.find(x => x.id === id)?.title).filter(Boolean).join('・');
            const adv = c.topics.every(id => topics.find(x => x.id === id)?.minLevel === 'L3');
            return (
              <View key={c.n}>
                {i > 0 ? <Rule /> : null}
                {/* 第 16 章起整章都是進階主題：章名後面標「進階」，初級的人才知道為什麼內容變難 */}
                {/* 走完的章點了是總複習（主題各自從照片牆進得去）；還沒走完的去第一個沒上完的主題 */}
                <Pressable tapId={done ? '旅程・章節複習' : '旅程・章節'} accessibilityRole="button" accessibilityLabel={`第 ${c.n} 章 ${c.title}`}
                  onPress={() => done ? openReview(c.n)
                    : nav.navigate('Topic', { topicId: c.topics.find(id => topicProgress(id, d.progress.completed).done < topicProgress(id, d.progress.completed).total) ?? c.topics[0] })}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, opacity: pressed ? 0.6 : 1 })}>
                  <View style={{ width: 28, height: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: done ? t.success : isCur ? t.primary : t.surface2 }}>
                    {done
                      ? <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                      : <T variant="caption" color={isCur ? '#FFFFFF' : t.sub} style={{ fontWeight: '800' }}>{String(c.n)}</T>}
                  </View>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontSize: 15, fontWeight: '700' }} color={done ? t.sub : t.ink}>{adv ? `${c.title}・進階` : c.title}</T>
                    <T variant="caption" color={t.faint} numberOfLines={1}>{names}</T>
                  </View>
                  {done ? (
                    <T variant="caption" color={reviewed(c) ? t.faint : t.primary} style={{ fontWeight: '700' }}>
                      {reviewed(c) ? `複習 ${reviewed(c)!.best}/${reviewed(c)!.q}` : '總複習'}
                    </T>
                  ) : <T variant="caption" color={isCur ? t.primary : t.faint}>{`${c.done}/${c.total}`}</T>}
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}
    </Card>
  );
}
