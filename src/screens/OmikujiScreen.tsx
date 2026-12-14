import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { Pressable } from '../ui/Tap';
import { Ionicons } from '@expo/vector-icons';
import { Screen, T, Card, Button, Pill, ProgressBar, SectionTitle } from '../ui';
import SaveButton from '../ui/SaveButton';
import { useTheme, space, radius, fonts, shadows } from '../theme';
import { useData } from '../state/data';
import { speakJa } from '../lib/speech';
import { CHECKIN_XP, CHECKIN_SEVENTH_XP } from '../lib/rank';
import { luckKana, luckLines, omikujiPhrases, phraseById } from '../content/omikuji';
import { StackProps } from '../navigation';
import { omikujiOpener, YUI_SCENARIO } from '../lib/inbox';
import { lessonRef, nextLesson } from '../content/curriculum';
import { track } from '../lib/analytics';

/**
 * 每日簽到＝抽御神籤。內容和規則見 content/omikuji.ts。
 *
 * 抽之前刻意做一段搖籤筒的動畫（不到一秒）：結果是按下去那一刻就決定的，
 * 但直接跳出來就跟原本的「+5 XP」一樣沒感覺。期待感就在那一下搖晃裡。
 */
export default function OmikujiScreen({ navigation }: StackProps<'Omikuji'>) {
  const t = useTheme();
  const d = useData();
  const p = d.progress;
  const draw = d.checkedInToday ? p.omikuji : null;
  const [shaking, setShaking] = useState(false);
  const [allBook, setAllBook] = useState(false);

  const shake = useRef(new Animated.Value(0)).current;
  const reveal = useRef(new Animated.Value(draw ? 1 : 0)).current;
  // 只有「剛抽完」才播揭曉動畫；今天早就抽過、晚上回來看的人直接看結果
  const justDrew = useRef(false);
  useEffect(() => {
    if (draw && justDrew.current) {
      reveal.setValue(0);
      Animated.spring(reveal, { toValue: 1, friction: 6, tension: 60, useNativeDriver: true }).start();
    }
  }, [draw?.day]);

  /**
   * 抽完接一堂課。籤是每天最多人打開 App 會做的第一件事（自動開籤後 40% 的人在用），
   * 但抽完的下一步只有「跟ゆい聊」，大部分人抽完就關了。連續學習要賺 XP 才算，籤不算，
   * 所以今天還沒學過的人，主按鈕是「接著上一堂」；已經學過的照舊只給聊天。
   * 挑課和首頁「下一站」同一套（上次沒上完的優先），兩邊推的課要一樣。
   */
  const resume = p.resume ? lessonRef(p.resume.lessonId) : undefined;
  const nextRef = d.todayXp() === 0 ? resume ?? nextLesson(p.completed, d.profile.goal, d.profile.startLevel) : undefined;
  const nextTitle = nextRef ? (nextRef.topic ? `${nextRef.topic.title}・${nextRef.lesson.title}` : nextRef.lesson.title) : '';
  const openNext = () => {
    if (!nextRef) return;
    track('omikuji_next', { to: 'lesson', lesson: nextRef.lesson.id });
    // replace：上完按返回回首頁，不是回到已經抽過的籤
    if (nextRef.lesson.kind === 'ai') navigation.replace('Chat', { scenarioId: nextRef.lesson.scenarioId!, lessonId: nextRef.lesson.id });
    else navigation.replace('Lesson', { lessonId: nextRef.lesson.id });
  };

  const nth = p.checkins + 1;
  const sure = nth % 7 === 0;
  const toSure = 7 - (p.checkins % 7);

  const onDraw = () => {
    if (shaking) return;
    setShaking(true);
    shake.setValue(0);
    Animated.timing(shake, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }).start(() => {
      justDrew.current = true;
      d.checkin();
      setShaking(false);
    });
  };

  // 0→1 映射成左右來回五次、幅度漸小：像手在搖，不是機械地轉
  const rotate = shake.interpolate({
    inputRange: [0, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1],
    outputRange: ['0deg', '-14deg', '12deg', '-10deg', '8deg', '-5deg', '3deg', '0deg'],
  });

  const phrase = draw ? phraseById(draw.id) : undefined;
  const line = draw ? luckLines[draw.luck][draw.line] ?? luckLines[draw.luck][0] : undefined;
  const big = draw?.luck === '大吉';

  // 籤帳：最近抽到的排前面，剛抽到的那支在最上面一眼看得到
  const book = [...p.omikujiSeen].reverse().map(phraseById).filter(Boolean) as typeof omikujiPhrases;
  const shownBook = allBook ? book : book.slice(0, 5);
  const total = omikujiPhrases.length;

  return (
    <Screen edges={['bottom']}>
      <T variant="caption" color={t.faint}>おみくじ</T>
      <T variant="display" style={{ fontSize: 30, lineHeight: 38, marginTop: 2 }}>今日の運勢</T>
      <T variant="small" color={t.sub} style={{ marginTop: space.sm }}>{'每天抽一支，籤上的日文收進籤帳。'}</T>

      {!draw ? (
        <View style={{ alignItems: 'center', marginTop: space.section }}>
          {/* 籤筒：細長的酒紅盒子，上面露出一支金色的籤 */}
          <Pressable tapId="搖籤筒" accessibilityRole="button" accessibilityLabel="搖籤筒抽今天的籤" onPress={onDraw}>
            <Animated.View style={{ alignItems: 'center', transform: [{ rotate }] }}>
              <View style={{ width: 14, height: 44, borderTopLeftRadius: 7, borderTopRightRadius: 7, backgroundColor: t.gold, marginBottom: -6 }} />
              <View style={{ width: 132, height: 210, borderRadius: radius.xl, backgroundColor: t.primary, ...shadows.md,
                alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.55)', borderRadius: radius.md,
                  paddingVertical: space.md, paddingHorizontal: space.sm }}>
                  {['御', '神', '籤'].map(c => (
                    <T key={c} style={{ fontSize: 30, lineHeight: 40, fontFamily: fonts.serif }} color="#FFFFFF">{c}</T>
                  ))}
                </View>
              </View>
            </Animated.View>
          </Pressable>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm, marginTop: space.xl }}>
            {sure
              ? <Pill icon="sparkles" label={`第 ${nth} 次簽到：必中大吉 +${CHECKIN_SEVENTH_XP}`} color="#231A08" bg={t.gold} />
              : <>
                  <Pill label={`大吉 +${CHECKIN_XP.大吉}`} color={t.primary} bg={t.primarySoft} />
                  <Pill label={`再簽 ${toSure} 次必中大吉`} color={t.sub} />
                </>}
          </View>

          <Button label={shaking ? '搖籤中…' : '搖一搖，抽今天的籤'} icon="hand-left-outline" style={{ marginTop: space.lg, alignSelf: 'stretch' }}
            tapId="抽籤" disabled={shaking} onPress={onDraw} />
        </View>
      ) : (
        <Animated.View style={{ marginTop: space.xl, opacity: reveal,
          transform: [{ scale: reveal.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }}>
          <Card raised style={{ alignItems: 'center', paddingVertical: space.xl }}>
            <T variant="caption" color={t.faint}>累計第 {p.checkins} 次簽到</T>
            <T style={{ fontSize: big ? 64 : 56, lineHeight: big ? 78 : 70, fontFamily: fonts.serif, marginTop: space.xs }}
              color={big ? t.primary : t.ink}>{draw.luck}</T>
            <T variant="caption" color={t.faint} style={{ fontFamily: fonts.serifRegular }}>{luckKana[draw.luck]}</T>

            <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
              <Pill square icon="add" label={`${draw.xp} XP`} color={big ? '#231A08' : t.onPrimary} bg={big ? t.gold : t.primary} />
              {draw.fresh ? <Pill square icon="book" label="籤帳新收藏" color={t.primary} bg={t.primarySoft} /> : null}
            </View>

            {line ? (
              <View style={{ alignSelf: 'stretch', borderTopWidth: 1, borderTopColor: t.line, marginTop: space.lg, paddingTop: space.md, alignItems: 'center' }}>
                <T style={{ fontSize: 16, lineHeight: 24, fontFamily: fonts.serifMedium }} color={t.ink}>{line.ja}</T>
                <T variant="caption" color={t.sub} style={{ marginTop: 2 }}>{line.zh}</T>
              </View>
            ) : null}
          </Card>

          {phrase ? (
            <Card raised style={{ marginTop: space.md }}>
              <T variant="eyebrow" color={t.primary} style={{ letterSpacing: 1 }}>今日のことば</T>
              <Pressable tapId="播放籤詩" accessibilityRole="button" accessibilityLabel="播放今天的籤詩"
                onPress={() => speakJa(phrase.ja)} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, marginTop: space.sm })}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <T style={{ flex: 1, fontSize: 24, lineHeight: 34, fontFamily: fonts.serifMedium }} color={t.ink}>{phrase.ja}</T>
                  <Ionicons name="volume-high" size={20} color={t.primary} />
                </View>
                <T variant="small" color={t.faint} style={{ fontFamily: fonts.serifRegular, marginTop: 2 }}>{phrase.kana}</T>
              </Pressable>
              <View style={{ backgroundColor: t.surface2, borderRadius: radius.md, padding: space.md, marginTop: space.md, gap: 4 }}>
                <T variant="small" color={t.sub}>{`字面：${phrase.lit}`}</T>
                <T variant="small" color={t.ink} style={{ fontWeight: '700' }}>{`意思：${phrase.zh}`}</T>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: space.md }}>
                <SaveButton ja={phrase.ja} kana={phrase.kana} zh={phrase.zh} source="御神籤" />
              </View>
            </Card>
          ) : null}

          {/* 抽完就有話題：今天的話題就是這句，點了ゆい先開口（寫死的開場白，不叫 AI） */}
          {nextRef ? (
            <View style={{ marginTop: space.lg }}>
              <Button tapId="籤・接著上課" label={resume ? '繼續上次的課' : '接著上一堂'} icon="arrow-forward" onPress={openNext} />
              <T variant="small" color={t.sub} style={{ textAlign: 'center', marginTop: space.xs }} numberOfLines={1}>
                {`「${nextTitle}」・大約 4 分鐘`}
              </T>
            </View>
          ) : null}
          {phrase && draw ? (
            <Button tapId="籤・跟ゆい聊" label="跟ゆい聊這句" icon="chatbubble-ellipses-outline" variant={nextRef ? 'ghost' : 'primary'}
              style={{ marginTop: nextRef ? space.xs : space.md }}
              onPress={() => {
                track('omikuji_next', { to: 'chat' });
                navigation.navigate('Chat', { scenarioId: YUI_SCENARIO, opener: omikujiOpener(draw.luck, phrase), via: 'omikuji' });
              }} />
          ) : null}

          <T variant="small" color={t.faint} style={{ textAlign: 'center', marginTop: space.lg }}>
            {sure ? '明天再來抽一支。' : `明天再來抽一支，再簽 ${toSure} 次必中大吉。`}
          </T>
        </Animated.View>
      )}

      <SectionTitle title="籤帳" ja="おみくじちょう" right={<T variant="small" color={t.faint}>{book.length} / {total}</T>} />
      <ProgressBar value={book.length / total} />
      {book.length ? (
        <Card raised style={{ marginTop: space.md, paddingVertical: space.xs }}>
          {shownBook.map((b, i) => (
            <Pressable key={b.id} tapId="籤帳播放" accessibilityRole="button" accessibilityLabel={`播放 ${b.ja}`}
              onPress={() => speakJa(b.ja)}
              style={({ pressed }) => ({ paddingVertical: space.md, borderTopWidth: i ? 1 : 0, borderTopColor: t.line, opacity: pressed ? 0.6 : 1 })}>
              <T style={{ fontSize: 17, lineHeight: 25, fontFamily: fonts.serifMedium }} color={t.ink}>{b.ja}</T>
              <T variant="caption" color={t.sub} style={{ marginTop: 1 }}>{b.zh}</T>
            </Pressable>
          ))}
          {book.length > 5 ? (
            <Pressable tapId={allBook ? '籤帳收起' : '籤帳全部'} accessibilityRole="button" onPress={() => setAllBook(!allBook)}
              style={({ pressed }) => ({ borderTopWidth: 1, borderTopColor: t.line, paddingVertical: space.md, alignItems: 'center', opacity: pressed ? 0.6 : 1 })}>
              <T variant="small" color={t.primary} style={{ fontWeight: '700' }}>{allBook ? '收起' : `顯示全部 ${book.length} 支`}</T>
            </Pressable>
          ) : null}
        </Card>
      ) : null}
      <T variant="caption" color={t.faint} style={{ marginTop: space.sm }}>
        {book.length >= total ? '全部集滿了！之後抽到的會是重複的籤。' : `還有 ${total - book.length} 支沒抽到，沒抽過的會優先出現。`}
      </T>
    </Screen>
  );
}
