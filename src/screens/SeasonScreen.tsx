import { ComponentRef, useRef, useState } from 'react';
import { View, ScrollView } from 'react-native';
import { Pressable } from '../ui/Tap';
import { Ionicons } from '@expo/vector-icons';
import { Screen, T, Card, RoundButton, Rule, SectionTitle } from '../ui';
import SaveButton from '../ui/SaveButton';
import { useTheme, space, radius, fonts } from '../theme';
import { seasonFor, seasonHeadline, kindLabel, mdLabel, daysBetween, isHolidayEntry, nameSize, SeasonDay } from '../content/season';
import CalendarLeaf from '../ui/CalendarLeaf';
import { speakJa, speakWord } from '../lib/speech';
import { today } from '../lib/date';

/**
 * 今日の日本。上面是選中的那一則（預設是首頁卡講的那一則），下面是「現在的節氣＋接下來 60 天」。
 * 點清單裡的一則就換到上面看，不另開一頁：要比較的是「接下來有什麼」，翻來翻去回不到清單最煩。
 */
export default function SeasonScreen() {
  const t = useTheme();
  const day = today();
  const s = seasonFor(day);
  const head = seasonHeadline(s);
  const [sel, setSel] = useState<SeasonDay>(head);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const e = sel.entry;
  const left = daysBetween(day, sel.date);

  // 現在的節氣在今天之前開始，不在 upcoming 裡；不放進清單的話選了節日就回不去節氣
  const now = [...s.today.filter(d => d !== head), ...(s.today.includes(s.sekki) || head === s.sekki ? [] : [s.sekki])];
  const list: { d: SeasonDay; label: string }[] = [
    ...(head !== sel ? [{ d: head, label: head.date === day ? '今天' : '現在' }] : []),
    ...now.filter(d => d !== sel).map(d => ({ d, label: d.date === day ? '今天' : '現在' })),
    ...s.upcoming.filter(d => d !== sel).map(d => ({ d, label: `還有 ${daysBetween(day, d.date)} 天` })),
  ];

  const pick = (d: SeasonDay) => { setSel(d); scroll.current?.scrollTo({ y: 0, animated: true }); };

  return (
    <Screen edges={['bottom']} scrollRef={scroll}>
      <Card raised style={{ paddingVertical: space.xxl }}>
        <View style={{ flexDirection: 'row', gap: space.lg }}>
          <CalendarLeaf date={sel.date} holiday={isHolidayEntry(e)} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              {/* 節氣寫「起」：它是一段時間，不是一天；而且公式偶爾差一天，寫成「就是這天」會被抓錯 */}
              <T variant="caption" color={left === 0 ? t.primary : t.sub} style={{ flex: 1, fontWeight: '700' }}>
                {`${e.holiday ? '節氣・假日' : kindLabel[e.kind]}・${left === 0 ? '就是今天' : left > 0 ? `還有 ${left} 天` : `${mdLabel(sel.date)} 起`}`}
              </T>
              <RoundButton icon="volume-high" size={38} bg={t.primary} fg="#FFFFFF"
                tapId="今日の日本・播放名稱" accessibilityLabel={`播放 ${e.name}`} onPress={() => speakWord(e.name, e.kana)} />
            </View>
            <Pressable tapId="今日の日本・播放名稱" accessibilityRole="button" accessibilityLabel={`播放 ${e.name}`}
              onPress={() => speakWord(e.name, e.kana)} style={({ pressed }) => ({ marginTop: 2, opacity: pressed ? 0.6 : 1 })}>
              {/* 明體大字：fontSize 放大時一定要一起給 lineHeight，不然會被 variant 的行高切掉。
                  字數多的（勤労感謝の日、バレンタインデー）縮小，日曆頁旁邊只剩一半寬 */}
              <T style={{ fontSize: nameSize(e.name, 40), lineHeight: nameSize(e.name, 40) * 1.3, fontFamily: fonts.serifRegular }} color={t.heading}>{e.name}</T>
              {e.kana !== e.name ? <T style={{ fontSize: 15, fontFamily: fonts.serifRegular }} color={t.primary}>{e.kana}</T> : null}
            </Pressable>
          </View>
        </View>
        <T variant="heading" style={{ marginTop: space.md, fontSize: 18 }}>{e.zh}</T>
        <T variant="body" color={t.ink} style={{ marginTop: space.sm, lineHeight: 24 }}>{e.note}</T>

        <View style={{ backgroundColor: t.surface2, borderRadius: radius.lg, marginTop: space.lg, paddingHorizontal: space.md }}>
          {e.words.map((w, i) => (
            <View key={w.ja}>
              {i > 0 ? <Rule /> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md }}>
                <Pressable tapId="今日の日本・播放單字" accessibilityRole="button" accessibilityLabel={`播放 ${w.ja}`}
                  onPress={() => speakWord(w.ja, w.kana)} style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.6 : 1 })}>
                  <T style={{ fontSize: 19, lineHeight: 27, fontFamily: fonts.serifMedium }} color={t.heading}>{w.ja}</T>
                  {w.kana !== w.ja ? <T variant="caption" color={t.primary}>{w.kana}</T> : null}
                  <T variant="small" color={t.sub} style={{ marginTop: 2 }}>{w.zh}</T>
                </Pressable>
                <SaveButton ja={w.ja} kana={w.kana !== w.ja ? w.kana : undefined} zh={w.zh} source="今日の日本" compact
                  ctx={{ ja: e.ex.ja, zh: e.ex.zh }} />
              </View>
            </View>
          ))}
        </View>

        <Pressable tapId="今日の日本・播放例句" accessibilityRole="button" accessibilityLabel={`播放例句 ${e.ex.ja}`}
          onPress={() => speakJa(e.ex.ja)}
          style={({ pressed }) => ({ borderWidth: 1, borderColor: t.line, borderRadius: radius.lg, padding: space.lg, marginTop: space.md, opacity: pressed ? 0.75 : 1 })}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <T style={{ flex: 1, fontSize: 18, lineHeight: 28, fontFamily: fonts.serifRegular }} color={t.ink}>{e.ex.ja}</T>
            <Ionicons name="volume-high" size={19} color={t.primary} />
          </View>
          <T variant="small" color={t.sub} style={{ marginTop: 4 }}>{e.ex.zh}</T>
        </Pressable>
      </Card>

      <SectionTitle title="接下來" ja="これから" />
      <View style={{ gap: space.sm }}>
        {list.map(({ d, label }) => (
          <Card key={`${d.date}${d.entry.id}`} tone="soft" tapId="今日の日本・清單" onPress={() => pick(d)}
            accessibilityLabel={`${d.entry.name}，${label}`} style={{ paddingVertical: space.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <CalendarLeaf date={d.date} size="sm" holiday={isHolidayEntry(d.entry)} />
              <View style={{ flex: 1 }}>
                <T style={{ fontSize: 18, lineHeight: 26, fontFamily: fonts.serifMedium }} color={t.heading} numberOfLines={1}>{d.entry.name}</T>
                <T variant="caption" color={t.sub} numberOfLines={1}>{`${label}・${d.entry.zh}`}</T>
              </View>
              <T variant="caption" color={d.entry.kind === 'holiday' || d.entry.holiday ? t.primary : t.faint} style={{ fontWeight: '700' }}>
                {d.entry.holiday ? '假日' : kindLabel[d.entry.kind]}
              </T>
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
