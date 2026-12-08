import { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { Pressable } from './Tap';
import { T, Card, Button } from '.';
import { useTheme, space, radius, fonts } from '../theme';

/**
 * 挖空題：一句日文挖掉一個字，從打亂的假名格子一格格點出答案。程度測驗和排名賽共用。
 *
 * 為什麼是格子不是鍵盤：很多人手機沒裝日文鍵盤，而且格子數固定、答案只有一種拼法，
 * 不會有「意思對但寫法不同」被判錯（理由見 vocabBank.ts 的 EXAMPLES）。
 *
 * 點出來的字直接填進句子的空格裡，不另外放一排答案框：
 * 看著整句一起拼，才是在用上下文想這個字；分開放的話就退化成拼字遊戲。
 * 填滿了不自動送出：點錯一格就整題判錯太兇，要自己按「確定」。
 *
 * `result` 有值代表已經作答（由外層判對錯），格子鎖住、空格顯示正解。
 */
export default function FillBlank({ sentence, zh, tiles, len, answer, result, onSubmit, onSkip, skipLabel = '不知道', tapPrefix }: {
  sentence: string;
  zh: string;
  tiles: string[];
  /** 空格有幾個字。排名賽由後端給（手機不一定知道答案），測驗就是答案長度 */
  len: number;
  /** 作答後顯示的正解。排名賽舊版題庫查不到時是 undefined，只顯示對錯 */
  answer?: string;
  result: null | { ok: boolean; given: string };
  onSubmit: (text: string) => void;
  onSkip?: () => void;
  skipLabel?: string;
  tapPrefix: string;
}) {
  const t = useTheme();
  const [picked, setPicked] = useState<number[]>([]);
  // 換題時清空：同一個元件會被拿來顯示下一題
  useEffect(() => { setPicked([]); }, [sentence, tiles.join('')]);

  const done = result !== null;
  const text = picked.map(i => tiles[i]).join('');
  const full = picked.length >= len;
  const [before, after] = sentence.split('＿');

  // 空格裡顯示的東西：作答前是已點的字＋剩下的底線；作答後是正解（答錯時也一樣，下面另外列他填的）
  const shown = done ? (answer ?? result!.given) : text + '＿'.repeat(Math.max(0, len - picked.length));
  const blankColor = !done ? t.primary : result!.ok ? t.success : t.danger;

  return (
    <View>
      <Card tone="soft" style={{ paddingVertical: space.xl }}>
        <Text style={{ fontFamily: fonts.serifRegular, fontSize: 21, lineHeight: 34, color: t.ink }}>
          {before}
          <Text style={{ fontFamily: fonts.serifMedium, color: blankColor, textDecorationLine: 'underline' }}>{shown}</Text>
          {after}
        </Text>
        <T variant="small" color={t.sub} style={{ marginTop: space.md }}>{zh}</T>
      </Card>

      {done && !result!.ok && result!.given ? (
        <T variant="caption" color={t.danger} style={{ marginTop: space.sm, textAlign: 'center' }}>{`你填的是「${result!.given}」`}</T>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm, marginTop: space.lg }}>
        {tiles.map((c, i) => {
          const used = picked.includes(i);
          return (
            <Pressable key={i} tapId={`${tapPrefix}格子`} accessibilityRole="button" accessibilityLabel={c}
              disabled={done || used || full}
              onPress={() => setPicked(p => [...p, i])}
              style={({ pressed }) => ({
                width: 50, height: 50, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
                backgroundColor: used ? 'transparent' : t.surface2,
                borderWidth: used ? 1.5 : 0, borderColor: t.line, borderStyle: 'dashed',
                opacity: done ? 0.4 : pressed ? 0.7 : 1,
              })}>
              {used ? null : <Text style={{ fontFamily: fonts.serifMedium, fontSize: 22, color: t.ink }}>{c}</Text>}
            </Pressable>
          );
        })}
      </View>

      {done ? null : (
        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg }}>
          <Button label="退一格" variant="outline" size="md" icon="backspace-outline" tapId={`${tapPrefix}退一格`}
            disabled={!picked.length} onPress={() => setPicked(p => p.slice(0, -1))} />
          <Button label="確定" size="md" tapId={`${tapPrefix}確定`} disabled={!full} style={{ flex: 1 }}
            onPress={() => onSubmit(text)} />
        </View>
      )}
      {!done && onSkip ? (
        <Button label={skipLabel} variant="ghost" size="md" tapId={`${tapPrefix}${skipLabel}`} style={{ marginTop: space.xs }} onPress={onSkip} />
      ) : null}
    </View>
  );
}
