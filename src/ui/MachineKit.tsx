import { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from './Tap';
import { T, Button, RoundButton } from './index';
import SaveButton from './SaveButton';
import { useTheme, space, radius, fonts } from '../theme';
import { speakWord } from '../lib/speech';

/**
 * 「看懂日本」每台機器共用的零件：可以點的一塊、看過的勾、關卡印章、按鈕說明面板。
 * 機器本身長得都不一樣，留在各自的畫面裡；這裡只放「玩法一樣」的部分，下一台才會跟前一台同一套。
 */

/** 機器上可以點的一塊。選到的時候金框，看過的右上角打勾 */
export function Spot({ on, seen, style, children, onPress, tapId, label }: {
  on?: boolean; seen?: boolean; style?: any; children?: ReactNode; onPress: () => void; tapId: string; label: string;
}) {
  return (
    <Pressable tapId={tapId} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [{ borderRadius: radius.sm, borderWidth: 2, borderColor: on ? '#FFD36B' : 'transparent', opacity: pressed ? 0.8 : 1 }, style]}>
      {children}
      {seen ? <Seen /> : null}
    </Pressable>
  );
}

export function Seen() {
  return (
    <View style={{ position: 'absolute', top: 2, right: 2, width: 15, height: 15, borderRadius: 8, backgroundColor: '#1F7A4C', alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="checkmark" size={11} color="#FFFFFF" />
    </View>
  );
}

/** 右上角的關卡印章：一次就對是金星 */
export function Stamps({ stamps, now, total }: { stamps: boolean[]; now: number; total: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 5 }}>
      {Array.from({ length: total }, (_, i) => {
        const s = stamps[i];
        return (
          <View key={i} style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
            backgroundColor: s === undefined ? 'transparent' : s ? '#D9A441' : 'rgba(255,255,255,0.3)', borderWidth: 1.5, borderColor: i === now ? '#D9A441' : s === undefined ? 'rgba(255,255,255,0.3)' : 'transparent' }}>
            {s === undefined ? null : <Ionicons name={s ? 'star' : 'checkmark'} size={13} color={s ? '#231A08' : '#FFFFFF'} />}
          </View>
        );
      })}
    </View>
  );
}

/** 看看按鈕：點到的那一塊是什麼、按了會怎樣 */
export function Info({ x, title, intro, source, tag, onStart }: {
  x?: { ja: string; kana: string; zh: string; does: string }; title: string; intro: string;
  /** 收藏時記的出處；tag 是點擊統計的前綴 */
  source: string; tag: string; onStart: () => void;
}) {
  const t = useTheme();
  return (
    <>
      {/* 高度固定：每點一顆面板就長高縮短的話，機器會跟著跳 */}
      <View style={{ height: 124 }}>
        {x ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: 22, lineHeight: 30, fontFamily: fonts.serif, color: t.heading }}>{x.ja}</Text>
                <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 17, fontFamily: fonts.serifRegular, color: t.faint }}>{x.kana !== x.ja ? x.kana : ' '}</Text>
              </View>
              <SaveButton ja={x.ja} kana={x.kana} zh={x.zh} source={source} compact />
              <RoundButton icon="volume-medium" size={40} bg={t.primarySoft} fg={t.primary} tapId={`${tag}・播放`} accessibilityLabel={`播放：${x.ja}`} onPress={() => speakWord(x.ja, x.kana)} />
            </View>
            <T variant="small" color={t.heading} style={{ marginTop: 4, fontWeight: '800' }}>{x.zh}</T>
            <T variant="small" numberOfLines={3} style={{ marginTop: 2 }}>{x.does}</T>
          </>
        ) : (
          <>
            <T variant="heading">{title}</T>
            <T variant="small" style={{ marginTop: 6 }}>{intro}</T>
          </>
        )}
      </View>
      <Button label="開始挑戰" icon="play" tapId={`${tag}・開始`} style={{ marginTop: space.sm }} onPress={onStart} />
    </>
  );
}
