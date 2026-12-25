import { useEffect, useRef, useState } from 'react';
import { Modal, View, Image, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T, Button } from './index';
import { Pressable } from './Tap';
import { ChatAvatar } from './ChatAvatar';
import BindCard from './BindCard';
import { useTheme, space, radius } from '../theme';
import { useData } from '../state/data';
import { useAuth } from '../state/auth';
import { onUpsell, UpsellReq } from '../lib/upsell';
import { track } from '../lib/analytics';
import { planById, guestLimits } from '../content/plans';
import { wordMaps, FREE_MAP_COUNT } from '../content/wordMaps';
import { topicPhotos } from './images';
import { PHOTO_SHOWN } from '../content/photoMap';

/**
 * 免費版額度用完時的面板（觸發見 lib/upsell.ts）。
 *
 * 三條規則：
 * 1. **先講明天會補滿、免費的照常免費**，再講訂閱。第一句就推銷的話，像是故意把他卡住來賣東西；
 *    而且 CLAUDE.md「付費」那條原則是免費的不收回——這裡要讓他放心。
 * 2. **AI 次數之外一定要講會員精選**。只講「多買次數」的話，訂閱聽起來像在買消耗品；
 *    圖鑑、例句、實戰測驗、情境對話是「訂了就多一整區可以看」，而且附三張照片，
 *    文字列表沒人讀，看得到圖才知道那是什麼。
 * 3. **會員不顯示**（他已經付了，再推是騷擾），回 false 讓呼叫端照舊跳原本的訊息。
 *
 * 訪客另外多一張綁定卡：綁定是免費的、而且次數直接從 5 變 10，比訂閱近得多；
 * 何況要買訂閱也得先綁定（verifyPurchase 擋匿名帳號）。
 *
 * 用 Modal 不用 navigation 的一頁：它要蓋在會話頁、小考頁上面，關掉之後原本的畫面還在。
 * 漏斗：quota_upsell_shown {kind} → quota_upsell_plans {kind}。
 */
export default function QuotaUpsell({ navigate }: { navigate: (name: string, params?: object) => void }) {
  const t = useTheme();
  const d = useData();
  const a = useAuth();
  const [req, setReq] = useState<UpsellReq | null>(null);
  // listener 是註冊一次的，讀最新的會員狀態要靠 ref
  const member = useRef(d.member);
  member.current = d.member;

  useEffect(() => onUpsell(r => {
    if (member.current) return false;
    track('quota_upsell_shown', { kind: r.kind });
    setReq(r);
    return true;
  }), []);

  const plus = planById('plus');
  const free = planById('free');
  const myAi = a.isGuest ? guestLimits.aiPerDay : free.aiPerDay;
  // 照片挑三張會員才有的：免費那幾張他可能已經看過，拿來當「多了什麼」沒說服力
  const shots = wordMaps.filter(m => !m.free && topicPhotos[m.photo]).slice(0, 3);
  const lockedCount = wordMaps.length - FREE_MAP_COUNT;

  const report = req?.kind === 'report';
  const photo = req?.kind === 'photo';
  const title = photo
    ? (a.isGuest ? `訪客的 ${PHOTO_SHOWN.guest} 張做完了` : `免費的 ${PHOTO_SHOWN.free} 張做完了`)
    : report
    ? (a.isGuest ? '這場記下來了，分析要綁定帳號才有' : '這場記下來了，今天的分析用完了')
    : '今天的 AI 次數用完了';
  const sub = photo
    ? `做過的圖鑑都還在，隨時可以看、可以考。${a.isGuest ? `綁定帳號之後免費張數變成 ${PHOTO_SHOWN.free} 張。` : ''}課程、讀物、單字複習照常免費。`
    : report
    ? 'XP 和完成紀錄照算。明天會自動補滿，課程、讀物、單字複習也都照常免費。'
    : `你今天用完了 ${myAi} 次。明天 00:00 自動補滿，課程、讀物、單字複習照常免費。`;

  function close() {
    const cb = req?.onClose;
    setReq(null);
    cb?.();
  }
  function toPlans() {
    track('quota_upsell_plans', { kind: req?.kind ?? '' });
    close();
    navigate('Plans');
  }

  // 直接到購買頁：試用幾天、之後扣多少、怎麼取消，都在那一頁講
  function toTrial() {
    if (!d.trialOffer) return;
    track('trial_offer_tap', { from: 'quota' });
    close();
    navigate('Purchase', { planId: d.trialOffer.planId });
  }

  return (
    <Modal visible={!!req} transparent animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,10,12,0.45)' }}>
        <Pressable tapId="額度面板・背景" accessibilityLabel="關閉" style={{ flex: 1 }} onPress={close} />
        <View style={{ backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: '88%' }}>
          <ScrollView contentContainerStyle={{ padding: space.xl, paddingBottom: space.xxl }} bounces={false}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <ChatAvatar who="yui" mood="idle" cheer={0} size={56} />
              <View style={{ flex: 1 }}>
                <T style={{ fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.3 }}>{title}</T>
              </View>
            </View>
            <T variant="small" color={t.sub} style={{ marginTop: space.sm, lineHeight: 20 }}>{sub}</T>

            {a.isGuest ? <BindCard placement="quota" style={{ marginTop: space.lg }} /> : null}

            <T variant="eyebrow" color={t.primary} style={{ marginTop: space.xl, letterSpacing: 1 }}>{'訂閱後多的'}</T>

            {photo ? <Perk icon="camera" title={`拍照變圖鑑每月 ${PHOTO_SHOWN.memberMonthly} 張`} body="大約每天都能把身邊的東西變成一張圖鑑" /> : null}
            <Perk icon="chatbubbles" title={`AI 每天 ${plus.aiPerDay} 次`}
              body={`現在是 ${myAi} 次。大約 4〜6 場完整會話，分析每天 ${plus.reportsPerDay} 份`} />

            {/* 會員精選：一定要有圖。照片寬高給死（CLAUDE.md：鋪底 Image 要給 width/height） */}
            <View style={{ marginTop: space.lg, backgroundColor: t.surface2, borderRadius: radius.lg, padding: space.md }}>
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                {shots.map(m => (
                  <View key={m.id} style={{ flex: 1, aspectRatio: 1, borderRadius: radius.md, overflow: 'hidden' }}>
                    <Image source={topicPhotos[m.photo]!} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" />
                    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)', paddingVertical: 4 }}>
                      <T numberOfLines={1} style={{ fontSize: 11, fontWeight: '800', textAlign: 'center' }} color="#FFFFFF">{m.title}</T>
                    </View>
                  </View>
                ))}
              </View>
              <T style={{ marginTop: space.md, fontSize: 16, fontWeight: '800' }}>{`會員精選：再開 ${lockedCount} 張單字圖鑑`}</T>
              <T variant="small" color={t.sub} style={{ marginTop: 2, lineHeight: 20 }}>
                {'每張 18 個生活單字，點開有用法提醒和兩句例句；還有實戰測驗（看中文說日文）和情境對話，練完自動記進你的紀錄。'}
              </T>
            </View>

            <Perk icon="volume-high" title={`雲端朗讀每月約 ${Math.round(plus.ttsCharsPerMonth / 30).toLocaleString()} 句`}
              body="自然的真人音色，單字、例句、會話都能一直播" />

            {/* 還沒試過的人先給試用：剛撞到上限的這一刻，現在就能繼續用比看價錢有用 */}
            {d.trialOffer ? (
              <Button tapId="額度面板・試用" label={`免費試用會員 ${d.trialOffer.days} 天`} icon="arrow-forward" style={{ marginTop: space.xl }} onPress={toTrial} />
            ) : null}
            <Button tapId="額度面板・看方案" label="看訂閱方案" variant={d.trialOffer ? 'outline' : undefined}
              icon="arrow-forward" style={{ marginTop: d.trialOffer ? space.sm : space.xl }} onPress={toPlans} />
            <Button tapId="額度面板・明天再來" label={photo ? '先不用' : '明天再來'} variant="ghost" style={{ marginTop: space.xs }} onPress={close} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Perk({ icon, title, body }: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg, alignItems: 'flex-start' }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={18} color={t.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <T style={{ fontSize: 16, fontWeight: '800' }}>{title}</T>
        <T variant="small" color={t.sub} style={{ marginTop: 2, lineHeight: 20 }}>{body}</T>
      </View>
    </View>
  );
}
