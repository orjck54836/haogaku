import { ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Screen, Sheet, T, SectionTitle } from '../ui';
import { TopBar, WineCard } from '../ui/brand';
import TrialOrPlans from '../ui/TrialOrPlans';
import { PlanButton } from '../ui/PlanButton';
import RamenBowl from '../ui/RamenBowl';
import { Daruma } from '../ui/ToiletScene';
import { Pressable } from '../ui/Tap';
import { WordMapTile } from '../ui/WordMapStrip';
import { useTheme, space, radius, tintedShadow } from '../theme';
import { useData } from '../state/data';
import { wordMaps, FREE_MAP_COUNT } from '../content/wordMaps';
import { PHOTO_MAP_ON, PHOTO_SHOWN, SAMPLE_PHOTO } from '../content/photoMap';
import PhotoBlock from '../ui/PhotoBlock';
import { topicPhotos } from '../ui/images';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../state/auth';
import { track } from '../lib/analytics';
import type { RootStack } from '../navigation';

/**
 * 「會員精選」分頁。原本這一格是 AI 教練，AI 教練改由首頁功能一覽的「話」那格進去
 * （首頁本來就有那格，分頁和首頁兩個入口是重複的）。
 *
 * 放成分頁而不是首頁的一格：會員專區是付費的理由，要每次打開 App 都看得到，
 * 而且之後會員內容的種類變多時，這裡就是它們的家。
 *
 * 鎖住的圖鑑照樣排出來：付費多了什麼，用看得到的東西講最清楚。
 */
export default function MembersScreen() {
  const t = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const { isGuest } = useAuth();
  const d = useData();
  const member = d.member;
  const { width } = useWindowDimensions();
  // 兩欄：面板左右各 20pt、中間 12pt
  const tileW = Math.floor((width - space.xl * 2 - space.md) / 2);
  // 沒訂閱的人先看到能點的那兩張
  const list = member ? wordMaps : [...wordMaps].sort((a, b) => Number(!!b.free) - Number(!!a.free));

  return (
    <Screen shell padded={false}>
      <View style={{ paddingHorizontal: space.xl, paddingBottom: space.section }}>
        <TopBar right={<PlanButton />} />
        <WineCard style={{ marginTop: space.lg }}>
          <T variant="small" color="rgba(255,255,255,0.72)">メンバー限定</T>
          <T variant="title" color="#FFFFFF" style={{ marginTop: 2 }}>會員精選</T>
          <T variant="small" color="rgba(255,255,255,0.82)" style={{ marginTop: space.sm, lineHeight: 20 }}>
            {member
              ? `全部 ${wordMaps.length} 張單字圖鑑都開放了。點詞看例句和用法，考實戰測驗，再用情境對話開口說。`
              : `生活各領域的單字圖鑑，每張配一段情境對話，免費版可以看 ${FREE_MAP_COUNT} 張。標準版、高級版不管哪個方案，訂閱後會員精選全部開放。課程和讀物照樣全部免費。`}
          </T>
          {member ? null : (
            <TrialOrPlans from="members" variant="secondary" style={{ marginTop: space.lg }}
              tapId="會員精選・看方案" onPlans={() => { track('members_upgrade', { from: 'tab' }); nav.navigate('Plans'); }} />
          )}
        </WineCard>
      </View>

      <Sheet>
        {PHOTO_MAP_ON ? (
          <Pressable tapId="會員精選・拍照圖鑑" accessibilityRole="button" accessibilityLabel="拍照變圖鑑" onPress={() => nav.navigate('PhotoMaps')}
            style={({ pressed }) => ({ marginBottom: space.section, opacity: pressed ? 0.9 : 1 })}>
            <PhotoBlock photo={topicPhotos[SAMPLE_PHOTO]!} tint={t.shell} opacity={0.55} style={{ padding: space.xl, minHeight: 150, justifyContent: 'flex-end' }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.md }}>
                <View style={{ flex: 1 }}>
                  <T variant="title" color="#FFFFFF">拍照變圖鑑</T>
                  <T variant="small" color="rgba(255,255,255,0.88)" style={{ marginTop: 2 }}>拍你的早餐，變成 12 個日文詞</T>
                  <T variant="caption" color={t.gold} style={{ marginTop: space.xs, fontWeight: '700' }}>
                    {member ? `每月 ${PHOTO_SHOWN.memberMonthly} 張` : `免費先做 ${isGuest ? PHOTO_SHOWN.guest : PHOTO_SHOWN.free} 張`}
                  </T>
                </View>
                <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="camera" size={22} color={t.primary} />
                </View>
              </View>
            </PhotoBlock>
          </Pressable>
        ) : null}
        {/* SectionTitle 自帶區塊間距，放在面板頂端會多出一大段空白，用負邊距抵掉（和首頁同一招） */}
        <View style={{ marginTop: -space.section }}>
          <SectionTitle title="看懂日本" ja="つかいかた" right={<T variant="caption" color={t.faint}>免費</T>} />
        </View>
        <View style={{ flexDirection: 'row', gap: space.md, marginTop: -space.sm }}>
          <MachineTile w={tileW} title="拉麵店券売機" sub="按錯了，端上來的就不是你要的" played={d.progress.machines.ramen}
            tapId="會員精選・券売機" onPress={() => nav.navigate('TicketMachine')}>
            <RamenBowl got={['ramen', 'ajitama', 'nori']} width={tileW - space.lg * 2} />
          </MachineTile>
          <MachineTile w={tileW} title="免治馬桶" sub="按錯了，會被水沖飛" played={d.progress.machines.toilet}
            tapId="會員精選・免治馬桶" onPress={() => nav.navigate('Toilet')}>
            <Daruma w={Math.round((tileW - space.lg * 2) * 0.62)} mood="shock" />
          </MachineTile>
        </View>
        <View>
          <SectionTitle title="單字圖鑑" ja="ずかん"
            right={<T variant="caption" color={t.faint}>{member ? `${wordMaps.length} 張` : `免費 ${FREE_MAP_COUNT} 張・會員 ${wordMaps.length} 張`}</T>} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: -space.sm }}>
          {list.map(m => (
            <WordMapTile key={m.id} map={m} w={tileW} h={Math.round(tileW * 1.15)}
              locked={!member && !m.free} onPress={() => nav.navigate('WordMap', { mapId: m.id })} />
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}

/** 「看懂日本」的一台機器。和圖鑑磚同寬兩欄，圖用畫的，深色底和照片磚分得開 */
function MachineTile({ w, title, sub, played, tapId, onPress, children }: {
  w: number; title: string; sub: string; played?: { n: number; best: number }; tapId: string; onPress: () => void; children: ReactNode;
}) {
  const t = useTheme();
  return (
    <Pressable tapId={tapId} accessibilityRole="button" accessibilityLabel={title} onPress={onPress}
      style={({ pressed }) => [{ width: w, backgroundColor: t.shell, borderRadius: radius.xl, padding: space.lg, opacity: pressed ? 0.9 : 1 }, tintedShadow(t.shell, 'md')]}>
      <View style={{ height: Math.round((w - space.lg * 2) * 0.74), alignItems: 'center', justifyContent: 'center' }}>{children}</View>
      <T variant="heading" color="#FFFFFF" style={{ marginTop: space.sm }}>{title}</T>
      <T variant="caption" color="rgba(255,255,255,0.75)" style={{ marginTop: 2, minHeight: 34 }}>{sub}</T>
      <T variant="caption" color={t.gold} style={{ marginTop: space.xs, fontWeight: '700' }}>{played ? `最佳 ${played.best} / 5` : '開始玩'}</T>
    </Pressable>
  );
}
