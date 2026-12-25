import { useEffect, useState } from 'react';
import { Alert, AppState, Image, Linking, Modal, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T, Button } from './index';
import { Pressable } from './Tap';
import { ChatAvatar } from './ChatAvatar';
import BindCard from './BindCard';
import { useTheme, space, radius } from '../theme';
import { useData } from '../state/data';
import { useAuth } from '../state/auth';
import { track } from '../lib/analytics';
import { claimPrompt, releasePrompt } from '../lib/promptGate';
import { TrialPrompt, duePrompt, markPrompt } from '../lib/trial';
import { planById } from '../content/plans';
import { wordMaps, FREE_MAP_COUNT } from '../content/wordMaps';
import { topicPhotos } from './images';

/**
 * 免費試用的引導（規則在 lib/trial.ts）。三個樣子：邀請、扣款前提醒、沒續訂的結束。
 *
 * - **會自動扣款這件事和「免費」寫在同一句**，價錢也寫出來：Apple 審查在看，
 *   而且沒講清楚的人之後會去退款、給一星。
 * - 這裡不付款，按了到 PurchaseScreen：Apple 要求的付款條件都在那一頁。
 * - 扣款前提醒附「管理訂閱」，直接開 Apple 的取消頁。
 * - 只在底部分頁停一下才跳，不打斷上課和會話。1.5 秒是更新提醒，0.7 秒是自動開籤，
 *   這裡排最後：那兩個換頁或先搶到，這次就不跳。
 *
 * 漏斗：trial_offer_shown → trial_offer_tap {from} → trial_start（購買頁）→ trial_ending_shown → trial_manage／trial_ended_shown。
 */
const TABS = new Set(['Home', 'Course', 'Readings', 'Members', 'Words', 'Me']);
const SETTLE_MS = 2200;
export default function TrialSheet({ route, navigate }: { route: string | null; navigate: (name: string, params?: object) => void }) {
  const t = useTheme();
  const d = useData();
  const a = useAuth();
  const [mode, setMode] = useState<TrialPrompt | null>(null);
  const [wake, setWake] = useState(0);
  const uid = a.user?.uid;
  const ent = d.entitlement;
  const offer = d.trialOffer;

  // 綁定換了帳號時整個導覽會重建，不放掉的話更新提醒這次開 App 都跳不出來
  useEffect(() => () => releasePrompt('trial'), []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', s => { if (s === 'active') setWake(n => n + 1); });
    return () => sub.remove();
  }, []);

  // 邀請開著時綁定，可能登入回一個已經訂閱的帳號：沒有試用可以給了就收起來
  useEffect(() => { if (mode === 'offer' && !offer) close(); }, [mode, offer]);

  useEffect(() => {
    if (!uid || mode || !route || !TABS.has(route)) return;
    let off = false;
    const timer = setTimeout(async () => {
      const due = await duePrompt(uid, {
        offer: !!offer, trialActive: d.trialActive, member: d.member, expiresAt: ent.expiresAt,
        renews: ent.nextPlan !== 'free', completed: d.progress.completed.length,
      });
      if (off || !due || !claimPrompt('trial')) return;
      void markPrompt(uid, due);
      track(`trial_${due}_shown`, { from: 'auto' });
      setMode(due);
    }, SETTLE_MS);
    return () => { off = true; clearTimeout(timer); };
  }, [uid, route, wake, mode, offer, d.trialActive, d.member, ent.expiresAt, ent.nextPlan, d.progress.completed.length]);

  function close() { setMode(null); releasePrompt('trial'); }
  function go(name: string, params?: object) { close(); navigate(name, params); }
  function toPurchase() {
    if (!offer) return;
    track('trial_offer_tap', { from: 'auto' });
    go('Purchase', { planId: offer.planId });
  }
  function manage() {
    track('trial_manage', {});
    close();
    Linking.openURL('https://apps.apple.com/account/subscriptions').catch(() =>
      Alert.alert('打不開訂閱管理', '請到「設定 → Apple 帳號 → 訂閱」管理。'));
  }

  // 試用哪個方案就列哪個方案的數字
  const plus = planById(mode === 'offer' && offer ? offer.planId : ent.plan !== 'free' ? ent.plan : 'plus');
  const free = planById('free');
  const day = (ms: number) => { const x = new Date(ms); return `${x.getMonth() + 1}/${x.getDate()}`; };
  const at = (ms: number) => { const x = new Date(ms); return `${day(ms)} ${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`; };
  // 取消期限是結束前 24 小時；已經過了就不要叫他趕一個來不及的時間
  const cancelBy = ent.expiresAt - 86400_000;
  // 快到期時講他自己用過的，不重講一次功能表
  const usedMaps = wordMaps.filter(m => !m.free && (d.progress.mapQuiz[m.id] || d.progress.mapTalk[m.id])).length;
  const shots = wordMaps.filter(m => !m.free && topicPhotos[m.photo]).slice(0, 3);
  const lockedCount = wordMaps.length - FREE_MAP_COUNT;

  const copy: Record<TrialPrompt, { title: string; sub: string }> = {
    offer: {
      title: `免費試用會員 ${offer?.days ?? ''} 天`,
      sub: `試用期間不收費，之後每月 ${offer?.price ?? ''} 自動扣款。試用結束前至少 24 小時取消，就不會扣款。`,
    },
    ending: {
      title: `免費試用到 ${day(ent.expiresAt)}，之後開始扣款`,
      sub: `${usedMaps ? `你已經練過 ${usedMaps} 張會員圖鑑。` : ''}想繼續用不用做任何事。`
        + (cancelBy > Date.now() ? `不想續訂的話，請在 ${at(cancelBy)} 前取消。` : '不想續訂的話，請現在就取消。'),
    },
    ended: {
      title: '免費試用結束了',
      sub: `現在是免費版。單字本、XP 和練習紀錄都還在，課程和讀物照常免費，AI 每天 ${free.aiPerDay} 次。`,
    },
  };
  const c = mode ? copy[mode] : null;

  return (
    <Modal visible={!!mode} transparent animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,10,12,0.45)' }}>
        <Pressable tapId="試用面板・背景" accessibilityLabel="關閉" style={{ flex: 1 }} onPress={close} />
        <View style={{ backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: '88%' }}>
          <ScrollView contentContainerStyle={{ padding: space.xl, paddingBottom: space.xxl }} bounces={false}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <ChatAvatar who="yui" mood="idle" cheer={0} size={56} />
              <T style={{ flex: 1, fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.3 }} color={t.heading}>{c?.title ?? ''}</T>
            </View>
            <T variant="small" color={t.sub} style={{ marginTop: space.sm, lineHeight: 20 }}>{c?.sub ?? ''}</T>

            {mode === 'ended' ? null : (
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
                <Line icon="images" text={`會員精選多 ${lockedCount} 張單字圖鑑，附例句、測驗和情境對話`} />
                <Line icon="chatbubbles" text={`AI 每天 ${plus.aiPerDay} 次（免費版 ${free.aiPerDay} 次）`} />
                <Line icon="bar-chart" text={`會話分析每天 ${plus.reportsPerDay} 份（免費版 ${free.reportsPerDay} 份）`} />
              </View>
            )}

            {mode === 'offer' && a.isGuest ? (
              // 訪客不能訂閱（verifyPurchase 擋匿名帳號）；綁完這張卡自己消失，換成下面那顆鈕
              <BindCard placement="trial" style={{ marginTop: space.lg }} />
            ) : null}
            {mode === 'offer' && !a.isGuest ? (
              <Button tapId="試用面板・開始" label={`免費試用 ${offer?.days ?? ''} 天`} icon="arrow-forward" style={{ marginTop: space.xl }} onPress={toPurchase} />
            ) : null}
            {mode === 'ending' ? (
              <Button tapId="試用面板・管理訂閱" label="管理或取消訂閱" variant="outline" style={{ marginTop: space.xl }} onPress={manage} />
            ) : null}
            {mode === 'ended' ? (
              <Button tapId="試用面板・看方案" label="看訂閱方案" icon="arrow-forward" style={{ marginTop: space.xl }} onPress={() => go('Plans')} />
            ) : null}
            <Button tapId="試用面板・關閉" variant="ghost" style={{ marginTop: space.xs }} onPress={close}
              label={mode === 'offer' ? '先不用' : mode === 'ended' ? '繼續用免費版' : '知道了'} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Line({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md, alignItems: 'center' }}>
      <Ionicons name={icon} size={18} color={t.primary} />
      <T variant="small" style={{ flex: 1, lineHeight: 20 }}>{text}</T>
    </View>
  );
}
