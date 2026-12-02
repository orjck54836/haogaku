import { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { Pressable } from './Tap';
import { Ionicons } from '@expo/vector-icons';
import { T } from './index';
import { useTheme, space, radius, fonts } from '../theme';
import { InboxMsg, inboxTime, inboxVisible, INBOX_TTL_MS, YUI_SCENARIO } from '../lib/inbox';
import { track } from '../lib/analytics';
import { useData } from '../state/data';

/**
 * 按了「稍後」的那幾則，只在這次開 App 期間藏起來，不刪掉。
 *
 * 「稍後」的意思是現在不想回，不是不要這則：刪掉的話晚上那則通知也跟著沒了，
 * 而通知才是他真的有空的時候。首頁、AI 教練頁和分頁上的紅點共用這一份，
 * 在首頁按掉之後切到 AI 教練頁不該又看到同一則。
 */
const hidden = new Set<string>();
const listeners = new Set<() => void>();

/** 現在該顯示的那則（已送達、沒過期、沒按稍後），沒有就是 null */
/**
 * 點她的訊息要去哪。小考邀請進小考，其他的進「交朋友」那場對話、以她那句開場。
 * 五個入口（首頁卡、AI 教練頁卡、橫幅、浮標、推播）共用這一份：
 * 各寫各的話，新增一種訊息就得記得改五個地方，漏一個那個入口就點錯地方。
 */
export function openYui(navigate: ((name: string, params?: object) => void) | undefined, m: InboxMsg | null, via: string) {
  if (!navigate) return;
  if (m?.kind === 'quiz') navigate('YuiQuiz', { via, fromInbox: true });
  else if (m) navigate('Chat', { scenarioId: YUI_SCENARIO, opener: { ja: m.ja, zh: m.zh } });
  else navigate('Chat', { scenarioId: YUI_SCENARIO });
}

export function useYuiInbox() {
  const d = useData();
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump(n => n + 1);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  const m = d.progress.inbox;
  /**
   * 到送達（和過期）那一刻自己重畫一次。
   * 可見與否是拿 Date.now() 算的，沒有東西觸發重畫的話，40 秒後「送達」的那則
   * 要等到他碰了別的東西才冒出來——像訊息卡在伺服器上，通知感就沒了。
   */
  const deliverAt = m?.deliverAt ?? 0;
  useEffect(() => {
    if (!deliverAt) return;
    const now = Date.now();
    const next = now < deliverAt ? deliverAt : deliverAt + INBOX_TTL_MS;
    // setTimeout 超過約 24.8 天會溢位立刻觸發；過期最多 4 天，這裡只是保險
    if (next <= now || next - now > 2 ** 31 - 1) return;
    const id = setTimeout(() => bump(n => n + 1), next - now + 50);
    return () => clearTimeout(id);
  }, [deliverAt]);
  return {
    msg: inboxVisible(m) && !hidden.has(m.id) ? m : null,
    hide: () => { if (m) { hidden.add(m.id); listeners.forEach(f => f()); } },
  };
}

/**
 * ゆい傳來的訊息，長得像手機上的聊天通知。
 *
 * 刻意做成通知的樣子，不做成又一張功能卡：首頁的卡片都是「App 叫你做的事」，
 * 看多了會自動略過；一則有名字、有時間、有未讀點的訊息，大家的反射動作是點開。
 *
 * 放在深色殼上、酒紅大卡的上面，白底大圓角——深底上的白塊是整頁最先被看到的東西，
 * 而且不會跟「一個畫面只有一塊飽和色」打架。
 *
 * 整張都能點，點了直接進對話；「稍後」只是收掉這一則，不是關掉功能。
 */
export default function YuiMessage({ msg, where, onOpen, onDismiss, compact }: {
  msg: InboxMsg;
  /** 分析用：首頁還是 AI 教練頁 */
  where: 'home' | 'ai';
  onOpen: () => void;
  onDismiss: () => void;
  /**
   * 一行的通知橫幅。首頁用：完整版約 210pt 高，疊在酒紅卡上面會把功能一覽整個推到第二屏。
   * 手機的通知橫幅本來就只露一行，「有人傳訊息給你」的感覺不會因此變弱
   */
  compact?: boolean;
}) {
  const t = useTheme();

  // 同一則在同一頁只記一次曝光；換了一則才再記
  useEffect(() => { track('inbox_shown', { kind: msg.kind, where }); }, [msg.id, where]);

  const open = () => { track('inbox_open', { via: where, kind: msg.kind }); onOpen(); };

  if (compact) return (
    <Pressable tapId="ゆい訊息" accessibilityRole="button" accessibilityLabel={`ゆい傳來訊息：${msg.zh || msg.ja}。點一下回覆`}
      onPress={open}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: space.md,
        paddingVertical: space.sm, paddingLeft: space.sm, paddingRight: space.md,
        borderRadius: radius.pill, backgroundColor: t.surface, opacity: pressed ? 0.85 : 1,
      })}>
      <View style={{ width: 40, height: 40, borderRadius: radius.pill, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: fonts.serifMedium, fontSize: 18, color: t.primary }}>ゆ</Text>
        <View style={{ position: 'absolute', top: 0, right: 0, width: 10, height: 10, borderRadius: 5,
          backgroundColor: t.primary, borderWidth: 2, borderColor: t.surface }} />
      </View>
      <View style={{ flex: 1 }}>
        <T variant="caption" color={t.faint}>{`ゆい・${inboxTime(msg.deliverAt)}`}</T>
        <Text numberOfLines={1} style={{ fontFamily: fonts.serifMedium, fontSize: 15, color: t.ink, marginTop: 1 }}>{msg.ja}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 12,
        borderRadius: radius.pill, backgroundColor: t.primary }}>
        <Ionicons name="chatbubble" size={12} color={t.onPrimary} />
        <T variant="small" color={t.onPrimary} style={{ fontWeight: '800' }}>回覆</T>
      </View>
      {/* 沒有「稍後」：一行放不下兩個動作。不想回就不點，訊息四天後自己過期，AI 分頁的紅點也還在 */}
    </Pressable>
  );

  return (
    <Pressable tapId="ゆい訊息" accessibilityRole="button" accessibilityLabel={`ゆい傳來訊息：${msg.zh || msg.ja}。點一下回覆`}
      onPress={open}
      style={({ pressed }) => ({
        flexDirection: 'row', gap: space.md,
        padding: space.lg, borderRadius: radius.lg, backgroundColor: t.surface,
        opacity: pressed ? 0.85 : 1,
      })}>
      {/* 頭像用名字的第一個假名，不用照片：照片會是一張可辨識的人臉（見 CREDITS.md 的規則） */}
      <View style={{ width: 44, height: 44, borderRadius: radius.pill, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: fonts.serifMedium, fontSize: 20, color: t.primary }}>ゆ</Text>
      </View>

      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
          <T variant="heading" style={{ fontWeight: '800' }}>ゆい</T>
          <T variant="caption" color={t.faint}>日本朋友</T>
          <View style={{ flex: 1 }} />
          <T variant="caption" color={t.faint}>{inboxTime(msg.deliverAt)}</T>
          {/* 未讀點：一看就知道這是「還沒看的訊息」，不是一張說明卡 */}
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.primary, marginLeft: 2 }} />
        </View>

        <Text numberOfLines={2} style={{ fontFamily: fonts.serifMedium, fontSize: 16, lineHeight: 24, color: t.ink, marginTop: 4 }}>
          {msg.ja}
        </Text>
        {msg.zh ? <T variant="caption" color={t.sub} numberOfLines={1} style={{ marginTop: 2 }}>{msg.zh}</T> : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md }}>
          <View style={{
            flexDirection: 'row', alignItems: 'center', gap: 6,
            paddingVertical: 7, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: t.primary,
          }}>
            <Ionicons name="chatbubble" size={13} color={t.onPrimary} />
            <T variant="small" color={t.onPrimary} style={{ fontWeight: '800' }}>回覆</T>
          </View>
          <View style={{ flex: 1 }} />
          <Pressable accessibilityRole="button" accessibilityLabel="稍後再回" hitSlop={10}
            onPress={() => { track('inbox_dismiss', { kind: msg.kind, where }); onDismiss(); }}>
            <T variant="small" color={t.faint}>稍後</T>
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}
