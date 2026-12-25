import { useEffect, useState } from 'react';
import { AppState, Modal, View } from 'react-native';
import { T, Button } from './index';
import { Pressable } from './Tap';
import { ChatAvatar } from './ChatAvatar';
import { useTheme, space, radius } from '../theme';
import { checkStoreUpdate, markPrompted, openStore, StoreUpdate } from '../lib/appUpdate';
import { track } from '../lib/analytics';
import { claimPrompt, releasePrompt } from '../lib/promptGate';

/**
 * 商店有新版時的提醒（判斷在 lib/appUpdate.ts）。
 *
 * 上課、會話、測驗、付款時不跳，等他離開那頁：做到一半被叫去商店，回來那一頁就沒了。
 * 和ゆい的橫幅（YuiBanner）用同一份名單。
 * 更新說明取商店上那段的前幾行：只寫「有新版本」沒人想動，講得出多了什麼才會去按。
 * 漏斗：update_prompt_shown {from,to} → update_prompt_open {from,to}。
 */
const QUIET = new Set(['Lesson', 'ChapterReview', 'Chat', 'JlptQuiz', 'YuiQuiz', 'Review', 'Reading', 'Purchase', 'Plans', 'Omikuji', 'Battle', 'Placement', 'TicketMachine', 'Toilet', 'PhotoMaps']);

/** 比自動開籤的 0.7 秒久，籤要開的話會先換頁、把這次計時取消 */
const SETTLE_MS = 1500;

export default function UpdatePrompt({ route }: { route: string | null }) {
  const t = useTheme();
  const [found, setFound] = useState<StoreUpdate | null>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const run = () => { checkStoreUpdate().then(u => { if (u) setFound(u); }); };
    run();
    const sub = AppState.addEventListener('change', s => { if (s === 'active') run(); });
    return () => sub.remove();
  }, []);

  // 查到了也要等到「不在做事」的畫面才跳；route 是 null 代表 navigation 還沒準備好。
  // 而且要在同一頁停一下：每天第一次回首頁 0.7 秒後會自動開籤（lib/dailyOmikuji），
  // 立刻跳的話提醒蓋在首頁、籤又被推到提醒底下，兩個一起擋路（12/15 後台：更新提醒的點擊全記在籤的畫面）
  useEffect(() => {
    if (!found || show || !route || QUIET.has(route)) return;
    const timer = setTimeout(() => {
      if (!claimPrompt('update')) return;
      markPrompted(found.to);
      track('update_prompt_shown', { from: found.from, to: found.to });
      setShow(true);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [found, route]);

  function close() { setShow(false); setFound(null); releasePrompt('update'); }
  function update() {
    if (found) track('update_prompt_open', { from: found.from, to: found.to });
    openStore();
    close();
  }

  // 商店的更新說明可能很長，只取前四行；空的就不放
  const notes = (found?.notes ?? '').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 4);

  return (
    <Modal visible={show} transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'center', padding: space.xl, backgroundColor: 'rgba(20,10,12,0.45)' }}>
        <Pressable tapId="更新提醒・背景" accessibilityLabel="關閉" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={close} />
        <View style={{ backgroundColor: t.surface, borderRadius: radius.xl, padding: space.xl }}>
          <View style={{ alignItems: 'center' }}>
            <ChatAvatar who="yui" mood="idle" cheer={0} size={64} />
            <T style={{ marginTop: space.md, fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.3, textAlign: 'center' }}>
              {'有新版本了'}
            </T>
            <T variant="small" color={t.sub} style={{ marginTop: space.xs, textAlign: 'center', lineHeight: 20 }}>
              {`你現在是 ${found?.from ?? ''}，App Store 上已經有 ${found?.to ?? ''}。更新不會清掉你的紀錄。`}
            </T>
          </View>

          {notes.length ? (
            <View style={{ marginTop: space.lg, backgroundColor: t.surface2, borderRadius: radius.lg, padding: space.md }}>
              <T variant="eyebrow" color={t.primary} style={{ letterSpacing: 1 }}>{'這次更新'}</T>
              {notes.map((n, i) => (
                <T key={i} variant="small" style={{ marginTop: 4, lineHeight: 20 }} numberOfLines={2}>{n}</T>
              ))}
            </View>
          ) : null}

          <Button tapId="更新提醒・去更新" label="到 App Store 更新" icon="arrow-forward" style={{ marginTop: space.xl }} onPress={update} />
          <Button tapId="更新提醒・稍後" label="稍後再說" variant="ghost" style={{ marginTop: space.xs }} onPress={close} />
        </View>
      </View>
    </Modal>
  );
}
