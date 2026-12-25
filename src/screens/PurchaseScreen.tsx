import { useEffect, useState } from 'react';
import { View, Alert, Linking, Image, ActivityIndicator, Share } from 'react-native';
import { Pressable } from '../ui/Tap';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T, Card, Button, Pill, Rule, RoundButton } from '../ui';
import { Seal } from '../ui/seal';
import { useTheme, space, radius, fonts } from '../theme';
import { useData } from '../state/data';
import { planById, yearlySaving, yearlyPerMonth, YEARLY_AVAILABLE, IAP_AVAILABLE, PlanId } from '../content/plans';
import { topicPhotos } from '../ui/images';
import { legalLinks } from '../content/links';
import { track } from '../lib/analytics';
import { iapSupported, fetchPrices, purchaseSubscription, restoreSubscription, recoverPurchase, VerifyFailed, PurchaseScheduled, VerifyResult } from '../lib/iap';
import { iapLogText, ilog, errText } from '../lib/iaplog';
import { reportLog } from '../lib/errlog';
import { useAuth } from '../state/auth';
import { StackProps } from '../navigation';

type Cycle = 'monthly' | 'yearly';

/** 和方案比較頁用同一組照片，從那一頁點進來才接得起來 */
const planPhoto: Record<PlanId, number> = {
  free: topicPhotos.hanami!, plus: topicPhotos.shinkansen!, pro: topicPhotos.matsuri!,
};

/** 自繪頂欄的高度：上 padding ＋ 內容 44 ＋ 下 padding。內容要讓開這麼多 */
const HEADER_H = space.sm + 44 + 6;

/**
 * 購買頁。
 *
 * 和方案比較頁（PlansScreen）分開：那一頁回答「我該買哪個」，
 * 這一頁回答「我要付多少、什麼時候扣、怎麼取消」。混在一起的話，
 * 比較的資訊會把付款條件擠掉，而付款條件正是審查在看的東西。
 *
 * ## 版面是照 App Store 審查要求排的
 *
 * Guideline 3.1.2 要求自動續訂訂閱在**購買當下**就看得到這五件事，
 * 不能藏在另一個頁面裡：
 *   1. 訂閱名稱　2. 期間長度　3. 每期價格　4. 服務條款　5. 隱私權政策
 * 這裡全部排在按鈕上方同一個畫面，不用捲動也看得到前三項。
 * 少一項就是退件，所以不要為了版面好看把它們拿掉。
 *
 * ## 金流
 *
 * 購買走 `src/lib/iap.ts`（expo-iap／StoreKit 2），拿到 transactionId 之後送到
 * Cloud Functions 的 `verifyPurchase`，**由後端跟 Apple 查證後寫 entitlements/{uid}**。
 * 這裡絕對不要把 `setProfile({ plan })` 當成「買到了」——profile.plan 存在手機上，
 * 前端說了不算，它只是驗證成功之後順手更新的顯示值。
 *
 * 目前只賣月繳（見 plans.ts 的 YEARLY_AVAILABLE）。
 *
 * 價格以 App Store 回的 displayPrice 為準，問不到才退回 plans.ts 的數字：
 * 別的國家看到的是當地幣別和當地定價，寫死 NT$ 會變成價格標示不實。
 */
/**
 * 到期／生效時間的文字。**一天之內的要連時間一起講。**
 *
 * 原本只寫日期，於是「這一期再 3 分鐘就結束」被印成今天的日期——看起來像
 * 「排到今天卻沒生效」，實際上只是還沒到。沙盒一期約 5 分鐘，測試時每一次
 * 降級都會撞到；正式環境也有同一個情境（續訂永遠發生在到期前 24 小時內）。
 */
function whenText(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  const soon = ms - Date.now() < 24 * 60 * 60 * 1000;
  return soon
    ? d.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('zh-TW');
}

/** 扣款日要講得出是哪一天，不能像 whenText 那樣只給時刻 */
function dayText(ms: number): string {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export default function PurchaseScreen({ route, navigation }: StackProps<'Purchase'>) {
  const t = useTheme();
  const d = useData();
  const a = useAuth();
  const plan = planById(route.params.planId);
  // 年繳還沒開放（見 plans.ts 的 YEARLY_AVAILABLE），只能是月繳
  const [cycle, setCycle] = useState<Cycle>(YEARLY_AVAILABLE ? (route.params.cycle ?? 'monthly') : 'monthly');
  const [busy, setBusy] = useState(false);
  /**
   * 商店回的售價，和這台手機到底買不買得到。
   *
   * **在 effect 裡問一次存進 state**，不要寫在 render 的判斷式裡：
   * iap.ts 要載原生模組，在 render 裡丟錯是整頁白掉（見 CLAUDE.md）。
   * null 代表還在問，'' 代表問不到（Expo Go、離線、或商品還沒在 ASC 建好）。
   */
  const [storePrice, setStorePrice] = useState<string | null>(null);
  const [canBuy, setCanBuy] = useState<boolean | null>(null);
  /**
   * 這台手機有沒有 StoreKit，**和「現在買不買得到」是兩件事**。
   *
   * 「還原購買」要跟著這個值出現，不能跟著 `canBuy`：商品還沒在 ASC 核准、
   * 或查價那一刻剛好離線時 `canBuy` 是 false，整個購買區會換成一段說明——
   * 要是還原入口也跟著消失，一個已經付過錢的人就沒有任何自助的路。
   * 訂閱型 App 少了還原入口本身就是退件理由（而且送審備註裡才剛跟審查員說
   * 「還原購買在購買頁最下面」）。
   */
  const [supported, setSupported] = useState(false);

  /**
   * 已經在用這個方案：按鈕要鎖住，不是讓他按了被 StoreKit 擋。
   *
   * **用後端的 entitlement，不要用 `profile.plan`。** 同一個訂閱群組裡降級是排程的：
   * 按下標準版之後這一期結束前 Apple 仍然認為他是高級版，兩個值會不一樣，
   * 拿本機那個去判斷就會放他按下去，然後被 StoreKit 回「你已經訂閱這個項目」。
   */
  const owned = d.entitlement.plan === plan.id && plan.monthly > 0;
  /**
   * 已經排好、還沒生效的方案變更。
   *
   * 降級（高級→標準）和取消都只會改 `nextPlan`，`plan` 要到這一期結束才跟著變。
   * 這件事一定要寫在畫面上：使用者記得自己按過標準版，畫面卻一直說他是高級版，
   * 再按一次高級版還會被擋——不解釋的話就是「這個 App 壞了」。
   */
  const ent = d.entitlement;
  const pending = ent.plan !== 'free' && ent.nextPlan !== ent.plan ? ent.nextPlan : null;
  /**
   * 這一頁的方案**已經排定**要換過來了。
   *
   * 降級是排程的，所以這時候 `owned` 還是 false（他現在是舊方案），按鈕因此
   * 照常可以按——但再按一次只是把同一件事重排一次，或者被 StoreKit 擋成
   * 「你已經訂閱這個項目」。上面的黃色提示已經說了「不用重新購買」，
   * 按鈕卻還是亮的，等於自己打自己的臉。
   */
  const alreadyScheduled = pending === plan.id;
  const pendingDate = whenText(ent.expiresAt);
  const yearly = YEARLY_AVAILABLE && cycle === 'yearly';
  const total = yearly ? plan.yearly : plan.monthly;
  const periodLabel = yearly ? '年' : '月';
  // 只有商店說「這個 Apple ID 還能試用這個方案」才寫免費，不然他會被當場扣款
  const trial = !yearly && d.trialOffer?.planId === plan.id ? d.trialOffer.days : 0;
  const sku = plan.productId?.[yearly ? 'yearly' : 'monthly'];
  /** 畫面上的價格一律用這個：商店問得到就用商店的，問不到才退回我們寫死的 */
  const priceText = storePrice || `NT$${total}`;

  useEffect(() => {
    let alive = true;
    (async () => {
      // 原生模組在不在是「還原購買」唯一的前提，和查不查得到價錢無關
      const hasStoreKit = IAP_AVAILABLE && iapSupported();
      if (alive) setSupported(hasStoreKit);
      if (!hasStoreKit || !sku) {
        if (alive) { setCanBuy(false); setStorePrice(''); }
        return;
      }
      try {
        const prices = await fetchPrices([sku]);
        if (!alive) return;
        const hit = prices.find(x => x.productId === sku);
        // 商品還沒在 App Store Connect 建好時會查無此商品，這時不該讓人按下去
        setStorePrice(hit?.price ?? '');
        setCanBuy(!!hit);
      } catch {
        if (alive) { setStorePrice(''); setCanBuy(false); }
      }
    })();
    return () => { alive = false; };
  }, [sku]);

  /**
   * 掏錢之前再對一次資格：**不要讓人買已經有的東西**。
   *
   * 訂閱屬於 Apple ID，不屬於我們的帳號，所以「後端說免費、Apple 名下其實有」
   * 是日常（換帳號登入、重裝、一人兩個帳號）。那份對帳只在冷啟動和回前景各跑
   * 一次，中間失手就沒有第二次機會——實際踩到的是用 Apple 帳號買過高級版、
   * 改用 Google 登入：畫面是免費版，按下標準版才被 StoreKit 回
   * 「你已經訂閱這個項目」。對完之後 `owned`／`pending` 會自己把按鈕鎖住。
   *
   * 只在顯示值是免費時問，而且不 await：這一頁的轉圈要留給真正的購買動作。
   */
  useEffect(() => {
    if (d.entitlement.plan !== 'free' || !IAP_AVAILABLE || !iapSupported()) return;
    void d.refreshPlan().then(() => d.refreshQuota()).catch(() => {});
    // 只在進頁面時問一次：entitlement 進了 deps 會在對帳回來那一刻再觸發一輪
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * 開通成功之後的收尾。
   *
   * `setProfile` 只是先把畫面跟上，**再 `refreshPlan()` 重讀一次 entitlements**：
   * 權威在後端，而且這樣才蓋得掉「本地顯示值和後端不一致」的情況——
   * 之前只做 setProfile，一旦那一步沒跑到（例如走了錯誤分支），
   * 首頁右上角就會一直停在免費版，重開 App 才會好。
   */
  function done(nextPlan: PlanId, inTrial = false, until = 0) {
    d.setProfile({ plan: nextPlan });
    track('purchase_done', { plan: nextPlan, cycle });
    /**
     * 重讀**不要 await**。
     *
     * 到這一行後端已經驗過、方案已經開通了，剩下的只是把顯示值補齊。
     * 原本 `await` 這兩支，於是它們成了轉圈的一部分：refreshPlan 會走到
     * Firestore 的 getDoc 和 StoreKit，網路一爛就卡在那裡不 resolve，
     * 按鈕的 `finally { setBusy(false) }` 永遠跑不到——明明買成功了，
     * 畫面卻是一顆轉不停的鈕。（refreshQuota 是為了讓右上角吃到
     * resetQuotaOnUpgrade 歸零後的次數，晚個一兩秒到沒有差。）
     */
    void d.refreshPlan().then(() => d.refreshQuota()).catch(() => {});
    if (inTrial) {
      track('trial_start', { from: plan.id });
      Alert.alert('免費試用開始了',
        `${planById(nextPlan).name}已經開通。${until ? `${dayText(until)} ` : '試用結束時'}會開始扣款，每${periodLabel} ${priceText}。不想續訂的話，請在那之前至少 24 小時取消。`,
        [{ text: '開始用', onPress: () => navigation.goBack() }]);
      return;
    }
    Alert.alert('訂閱完成', `${planById(nextPlan).name}已經開通，AI 和語音額度立刻生效。`,
      [{ text: '開始用', onPress: () => navigation.goBack() }]);
  }

  /**
   * 變更排到下一期的收尾。
   *
   * **不要說「已經開通」**：他現在拿到的還是舊方案的額度，說開通了他會馬上
   * 去用高級版的次數然後撞牆。也不要說失敗——錢的部分 Apple 已經安排好了，
   * 再買一次只會被擋成「你已經訂閱這個項目」。
   */
  function scheduled(res: VerifyResult) {
    track('purchase_scheduled', { plan: plan.id, from: res.plan });
    void d.refreshPlan().then(() => d.refreshQuota()).catch(() => {});
    const when = res.expiresAt ? `${whenText(res.expiresAt)} ` : '這一期結束後';
    Alert.alert('已排定變更',
      `Apple 把這次變更排在下一期：${when}起改成${plan.name}，在那之前你還是${planById(res.plan).name}。`
      + '不用重新購買，也不會重複扣款。',
      [{ text: '知道了', onPress: () => navigation.goBack() }]);
  }

  /**
   * Apple 成交了，但後端查到的方案**不是他剛買的那個**，也沒有排程。
   *
   * 走到這裡的是「訂閱狀態還沒反映出這筆新交易」：`res.plan` 和 `nextPlan` 都還是
   * 舊方案，補救問一次也一樣。**絕對不能丟給 `done()`**——那句「標準方案已經開通」
   * 對一個剛按下高級方案的人是錯的，他會收起手機以為買到了，下次打開才發現沒有。
   *
   * 但顯示值還是要跟上後端：他現在真的就是這個方案（多半是本來就有的那個），
   * 停在免費版的話連自己原本有什麼都看不到。
   */
  function mismatch(res: VerifyResult) {
    d.setProfile({ plan: res.plan });
    void d.refreshPlan().then(() => d.refreshQuota()).catch(() => {});
    track('purchase_mismatch', { plan: plan.id, got: res.plan });
    reportLog('purchase', `付款完成但方案對不上：買 ${plan.id}，後端回 ${res.plan}`, iapLogText());
    Alert.alert('付款完成了，但還沒開通',
      `你的付款已經送出，但 Apple 目前回報的還是${planById(res.plan).name}。`
      + '不要重複購買——通常過幾分鐘就會生效，重開 App 或按「還原購買」會自動開通。',
      [{ text: '診斷紀錄', onPress: showLog }, { text: '知道了', style: 'cancel' }]);
  }

  async function purchase() {
    if (!sku || owned) return;
    // 訪客帳號換一台手機就沒了，訂閱綁在上面等於買了會不見。後端也會再擋一次
    if (a.isGuest) {
      Alert.alert('請先綁定帳號',
        '訂閱會綁在你的帳號上。先用 Apple 或 Google 綁定，換手機或重裝才找得回來。',
        [{ text: '知道了' }]);
      return;
    }
    setBusy(true);
    try {
      // 漏斗的最後一步：這裡和實際成交的差距就是流失。
      // **一定要在 try 裡面**：放在 setBusy(true) 和 try 之間的話，這行同步丟錯
      // （佇列、AsyncStorage）就跳過了 finally，按鈕永遠停在「處理中」
      track('purchase_tap', { plan: plan.id, cycle, price: total });
      const res = await purchaseSubscription(sku, plan.id);
      if (!res.active) { ilog('後端說這不是有效訂閱'); throw new Error('verify-inactive'); }
      // Apple 把變更排到下一期時，回來的方案是**舊的那個**，不是他剛買的
      if (res.plan !== plan.id) {
        /**
         * **`nextPlan` 真的是他剛買的那個，才叫「排到下一期」。**
         *
         * 只比 `res.plan` 的話，還有一種情況會落進來：Apple 的訂閱狀態端點
         * 還沒反映出這筆新交易，後端回的是舊方案、`nextPlan` 也還是舊方案。
         * 這時候跳「已排定改成高級版、X 日生效」是**憑空捏造**的——什麼都沒排，
         * 而他會因為這句話不再重試，等到下一期發現沒變才回來。
         *
         * 包成 VerifyFailed（非 final）往下丟，走和其他「Apple 成交、我們沒接到」
         * 一樣的路：先 recoverPurchase() 問一次真正的現況，問不到才說
         * 「付款完成了，但還沒開通」。那句話對這個情況是對的。
         */
        if (res.nextPlan === plan.id) { scheduled(res); return; }
        ilog(`後端回 plan=${res.plan} next=${res.nextPlan}，都不是 ${plan.id}`);
        throw new VerifyFailed(new Error('plan-mismatch'));
      }
      done(res.plan, !!res.trial, res.expiresAt);
    } catch (e: any) {
      // 在 Apple 的付款表單上按取消不是錯誤，不要跳視窗罵他
      const code = String(e?.code ?? e?.message ?? '');
      ilog(`購買中斷 ${errText(e)}`);
      if (/cancel/i.test(code)) return;
      // 排到下一期不是錯誤，只是沒有新交易可以等（見 iap.ts 的 PurchaseScheduled）
      if (e instanceof PurchaseScheduled) { scheduled(e.result); return; }
      /**
       * 等核准不是失敗。
       *
       * Ask to Buy（兒童帳號）和銀行二次驗證會讓交易停在 pending：表單關了、
       * 錢還沒扣、訂閱還沒生效。原本會落到下面那句「沒有扣款」——對一個
       * 正在等家長按同意的人，那句話會讓他以為要重買一次，於是排出第二筆交易。
       */
      /**
       * StoreKit 說「你已經訂閱這個項目」。
       *
       * 多半是排程中的降級還沒生效：他按過標準版，但這一期還是高級版，
       * 所以再買高級版會被擋。這不是失敗，而且**他要的東西已經在手上了**——
       * 重讀一次資格再把實際狀況講給他聽，不要丟一句「購買沒有完成」。
       */
      if (/already[-\s]?owned|already.*subscri/i.test(code)) {
        // 讀不回來也要把話講完，不然這個分支會變成另一條「卡在轉圈」的路
        const before = d.entitlement.plan;
        const now = await Promise.race([
          d.refreshPlan(),
          new Promise<PlanId>(r => setTimeout(() => r(d.entitlement.plan), 8_000)),
        ]);
        /**
         * 「資格剛剛才接過來」和「排程中的降級」要說不一樣的話。
         *
         * 上面那次 refreshPlan 會把 Apple 名下的訂閱驗一遍，後端順手把
         * `subscriptionClaims` 交接到現在這個帳號（見 functions 的 verifyPurchase）。
         * 也就是說走到這裡的人常常是「換帳號登入、資格這一秒才長回來」——
         * 對他講「如果你剛改過方案」是答非所問，他要知道的是訂閱回到這個帳號了。
         */
        const moved = before === 'free' && now !== 'free';
        Alert.alert(moved ? '這組 Apple ID 已經有訂閱了' : '你已經有這個訂閱了',
          moved
            ? `已經把${planById(now).name}接回你現在登入的帳號，不用重新購買。`
              + '（同一份訂閱同時只能給一個帳號，之前那個帳號會變回免費版。）'
            : `這組 Apple ID 目前是${planById(now).name}。如果你剛改過方案，變更會在這一期結束後生效，不用重新購買。`,
          [{ text: '知道了', onPress: () => navigation.goBack() }]);
        return;
      }
      if (/pending|deferred/i.test(code)) {
        Alert.alert('等待核准',
          '這筆訂閱需要核准（例如家長同意或銀行驗證）。核准完成後方案會自動開通，不用重新購買。',
          [{ text: '知道了' }]);
        return;
      }
      /**
       * 後端給的是最終答案，**不要再走補救**。
       *
       * recoverPurchase 會再問一次同一個後端、拿到同一個錯，白花 45 秒；
       * 而且最後跳的是「付款完成了，但還沒開通」——那句話對
       * 「這筆訂閱綁在別的帳號上」是錯的：重開 App 和還原購買都救不了，
       * 他需要知道要換回哪一個帳號。
       */
      // 走到這裡才是真的出事（取消、排程、已訂閱、等核准都在上面處理掉了）。
      // 把整段步驟紀錄送回後端：那段紀錄只在這台手機的記憶體裡，
      // 之後他來問「我付了錢沒開通」時，我們手上才有 StoreKit 那一半的經過。
      // 放在補救之前送——補救可能要再等 45 秒，中間 app 被關掉就什麼都沒留下
      reportLog('purchase', `購買失敗 ${plan.id} ${errText(e)}`, iapLogText());
      if (e instanceof VerifyFailed && e.final) { finalFail(e); return; }
      console.warn('purchase failed', e);
      /**
       * 失敗不代表沒成交。
       *
       * 監聽逾時、驗證時斷線、交易被延後——這幾種情況 Apple 那邊都可能已經扣了款。
       * 先問一次 StoreKit 名下有沒有有效訂閱，有就當成買到了，
       * 不然使用者會看到 Apple 說成功、我們說失敗，而且方案標記一直是免費版。
       */
      const saved = await recoverPurchase();
      if (saved?.active) {
        // 補救撿回來的也可能是「排程中」那一種：方案還是舊的、下一期才換
        if (saved.plan !== plan.id && saved.nextPlan === plan.id) { scheduled(saved); return; }
        // 撿回來的不是他買的那個，也沒排程：不能說「開通了」（見 mismatch）
        if (saved.plan !== plan.id) { mismatch(saved); return; }
        done(saved.plan);
        return;
      }
      /**
       * 驗證那一步失敗 ≠ 沒有扣款。
       *
       * Apple 的付款已經完成、交易也還留在佇列裡（沒驗過就不會 finishTransaction），
       * 卡住的是我們跟 Apple 查證那一段。這時候說「沒有扣款」是錯的，
       * 而且會讓他再買一次——實際踩過的是後端的 App Store 金鑰被回 401。
       * 交易留著，之後冷啟動或按「還原購買」會自動補驗，不用重買。
       */
      if (e instanceof VerifyFailed) {
        Alert.alert('付款完成了，但還沒開通',
          '你的付款已經送出，是我們這邊確認訂閱時出了問題。不要重複購買——修好之後重開 App 或按「還原購買」就會自動開通。',
          [{ text: '知道了' }]);
        return;
      }
      Alert.alert('購買沒有完成',
        '沒有扣款。如果你確定已經付過，請按「還原購買」，或稍後再試一次。',
        [{ text: '知道了' }]);
    } finally {
      setBusy(false);
    }
  }

  /**
   * 把整段流程交出去。
   *
   * 用 `Share` 而不是剪貼簿：`expo-clipboard` 是原生模組，為了一個診斷入口
   * 多裝一個套件就要重 build dev client（見 CLAUDE.md）。Share 是 RN 內建的，
   * 而且使用者可以直接送到 LINE 給我們。
   */
  function showLog() {
    const text = iapLogText();
    Alert.alert('購買診斷紀錄', text || '這次還沒有紀錄。',
      [
        { text: '傳給我們', onPress: () => { void Share.share({ message: text }).catch(() => {}); } },
        { text: '關閉', style: 'cancel' },
      ]);
  }

  /**
   * 後端明確拒絕時的說明。
   *
   * 每一種都要講出**他下一步該做什麼**，不要只說失敗——這幾種錯重試都沒有用，
   * 一句「請稍後再試」會讓他一直按同一顆按鈕。
   */
  function finalFail(e: VerifyFailed) {
    const msg: Record<string, [string, string]> = {
      'permission-denied': ['這個訂閱屬於另一個帳號',
        '這組 Apple ID 的訂閱已經綁在你另一個皓學日語帳號上。請登出後改用那個帳號登入，'
        + '就會自動恢復。Apple 不會重複扣款，如果你不記得是哪一個帳號，請從「我的 → 技術支援」聯絡我們。'],
      'failed-precondition': ['請先綁定帳號',
        '訂閱要綁在正式帳號上。先用 Apple 或 Google 綁定，再回來訂閱。'],
      'unauthenticated': ['請先登入', '登入之後再訂閱，訂閱才找得回來。'],
      'invalid-argument': ['這筆交易無法確認',
        '請按「還原購買」再試一次。如果還是不行，請從「我的 → 技術支援」聯絡我們。'],
    };
    const [title, body] = msg[e.code] ?? ['購買沒有完成', '請稍後再試一次。'];
    track('purchase_rejected', { plan: plan.id, reason: e.code });
    Alert.alert(title, body, [
      { text: '診斷紀錄', onPress: showLog },
      { text: '知道了', style: 'cancel' },
    ]);
  }

  async function restore() {
    setBusy(true);
    try {
      const res = await restoreSubscription();
      if (res) {
        d.setProfile({ plan: res.plan });
        // 同 done()：補齊顯示值不該擋住按鈕的 loading
        void d.refreshPlan().then(() => d.refreshQuota()).catch(() => {});
        Alert.alert('已還原', `找回了${planById(res.plan).name}。`,
          [{ text: '好', onPress: () => navigation.goBack() }]);
      } else {
        Alert.alert('沒有可以還原的訂閱',
          '這組 Apple ID 名下沒有有效的訂閱。如果你用的是另一組 Apple ID，請先到「設定」切換。');
      }
    } catch (e) {
      console.warn('restore failed', e);
      reportLog('purchase', `還原失敗 ${errText(e)}`, iapLogText());
      /**
       * 後端的最終答案在這裡也要講清楚，**不要都說成「稍後再試」**。
       *
       * 最常見的是 `permission-denied`（這組 Apple ID 的訂閱綁在他另一個帳號上）：
       * 那個錯重試一百次都一樣，而「還原購買」正是他會一直按的那顆按鈕。
       * 購買流程已經為這幾個碼寫好了說明，還原共用同一份。
       */
      if (e instanceof VerifyFailed && e.final) { finalFail(e); return; }
      Alert.alert('還原失敗', e instanceof VerifyFailed
        ? '找得到你的訂閱，但確認的時候出了問題。稍後再試一次，或聯絡我們。'
        : '請確認網路之後再試一次。');
    } finally {
      setBusy(false);
    }
  }

  const open = (url: string) => Linking.openURL(url).catch(() => {
    Alert.alert('打不開連結', url);
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['bottom']}>
      {/* 頂欄壓在內容上方。
          這裡**不能**用 safe-area 的 top inset：modal 本來就從狀態列底下一段距離開始，
          再加一次 inset 會在標題上方多出一條空的深色帶。 */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10,
        backgroundColor: t.shell, paddingTop: space.sm, paddingHorizontal: space.md, paddingBottom: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 44 }}>
          <RoundButton icon="close" size={36} bg="rgba(255,255,255,0.14)" fg="#FFFFFF"
            accessibilityLabel="關閉" onPress={() => navigation.goBack()} />
          <T variant="heading" color="#FFFFFF" style={{ flex: 1 }}>訂閱{plan.name}</T>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: space.xl, paddingTop: HEADER_H + space.xl,
        paddingBottom: space.section }} showsVerticalScrollIndicator={false}>

        {/* 1. 訂閱名稱。照片橫幅：整頁都是條款和數字，沒有一張圖會像一份表單 */}
        <View style={{ height: 136, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: t.shell }}>
          <Image source={planPhoto[plan.id]} resizeMode="cover"
            style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />
          <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: t.shell, opacity: 0.8 }} />
          <View style={{ flex: 1, justifyContent: 'center', gap: space.md, paddingHorizontal: space.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
              <View style={{ flex: 1 }}>
                <T variant="title" style={{ fontSize: 23 }} color="#FFFFFF">{plan.name}</T>
                <T style={{ fontSize: 12, fontFamily: fonts.serifRegular, letterSpacing: 1, marginTop: 1 }} color="rgba(255,255,255,0.7)">
                  {plan.kana}
                </T>
              </View>
            </View>
            <T variant="small" color="rgba(255,255,255,0.82)">{plan.tagline}</T>
          </View>
        </View>

        {/* 2. 期間長度 ＋ 3. 每期價格。兩個選項並排，差價一眼看得出來 */}
        <View style={{ gap: space.md, marginTop: space.xl }}>
          <CycleOption label="月繳" sub={`${priceText} / 月`} note="隨時取消"
            on={!yearly} onPress={() => setCycle('monthly')} />
          {/* 年繳的格子留著但不能點：直接拿掉的話，之後上線會像憑空多出一個選項，
              現在先讓人知道有這條路，只是還沒開 */}
          {YEARLY_AVAILABLE ? (
            <CycleOption label="年繳" sub={`NT$${plan.yearly} / 年`} note={`約每月 NT$${yearlyPerMonth(plan)}`}
              badge={`省 ${yearlySaving(plan)}%`} on={yearly} onPress={() => setCycle('yearly')} />
          ) : (
            <CycleOption label="年繳" sub="日後推出" note="先以月繳為主" on={false} disabled />
          )}
        </View>

        {/* 這個方案買到什麼 */}
        <Card tone="soft" style={{ marginTop: space.xl }}>
          <T variant="caption" color={t.faint}>方案包含</T>
          <View style={{ gap: 7, marginTop: space.md }}>
            {plan.perks.map(x => (
              <View key={x} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
                <Ionicons name="checkmark" size={15} color={t.primary} style={{ marginTop: 3 }} />
                <T variant="small" color={t.ink} style={{ flex: 1, lineHeight: 20 }}>{x}</T>
              </View>
            ))}
          </View>
        </Card>

        {/* 總計：付款當下最重要的一行，獨立出來放大 */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between',
          marginTop: space.xl, paddingTop: space.lg, borderTopWidth: 1, borderTopColor: t.line }}>
          <View>
            <T variant="caption" color={t.sub}>
              {/* 沒有試用期了，就要說得出「現在就扣」——說「立即開始」容易被讀成
                  「先用了再說」，而付款條件寫得不清楚正是審查在看的地方 */}
              {trial ? `${trial} 天後開始收費` : '確認後立即扣款'}
            </T>
            <T variant="heading" style={{ marginTop: 2 }}>每{periodLabel}扣款</T>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3 }}>
            {/* displayPrice 本身就含幣別（NT$150、US$4.99、¥700），
                不要再自己在前面拼一個 NT$ */}
            <T style={{ fontSize: 32, fontWeight: '800', letterSpacing: -1.2 }} color={t.ink}>{priceText}</T>
            <T variant="caption" color={t.sub}>/{periodLabel}</T>
          </View>
        </View>

        {trial ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.md,
            backgroundColor: t.goldSoft, borderRadius: radius.lg, padding: space.md }}>
            <Ionicons name="gift-outline" size={18} color={t.warning} />
            <T variant="small" color={t.warning} style={{ flex: 1, lineHeight: 20 }}>
              {`前 ${trial} 天免費，之後每${periodLabel} ${priceText} 自動扣款。試用結束前至少 24 小時取消就不會扣款。`}
            </T>
          </View>
        ) : null}

        {/*
          付款動作只在「真的買得到」的時候出現。

          買不到的情況有三種，但對使用者來說只有一句話的差別，所以共用一個說明框：
            - Expo Go（沒有 ExpoIap 原生模組）
            - 商品還沒在 App Store Connect 建好，或還在審核中
            - 離線

          **不要在買不到的時候留一顆按得下去的訂閱鈕。** 有完整的訂閱介面、
          按下去卻跳一個錯誤，審查會當成未完成的功能退件（Guideline 2.1）。

          但「還原購買」**不跟著收**（見 supported 的說明）：買不到不等於沒買過，
          而已經付過錢的人就只有這一條自助的路。它排在這整塊的後面，
          不管上面長成哪一種樣子都在同一個位置。
        */}
        {/* 排程中的變更：講清楚現在是什麼、什麼時候換、以及「再按一次沒有用」 */}
        {pending ? (
          <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start',
            backgroundColor: t.goldSoft, borderRadius: radius.lg, padding: space.lg, marginTop: space.xl }}>
            <Ionicons name="time-outline" size={18} color={t.warning} style={{ marginTop: 1 }} />
            <T variant="small" color={t.warning} style={{ flex: 1, lineHeight: 20 }}>
              {pending === 'free'
                ? `已經取消自動續訂。${planById(ent.plan).name}可以用到 ${pendingDate}。`
                : `已經排定改成${planById(pending).name}，${pendingDate} 生效。在那之前你還是${planById(ent.plan).name}，不用重新購買。`}
            </T>
          </View>
        ) : null}

        {owned ? (
          /* 從別處（例如還原購買完）繞回這一頁時，方案可能已經是這個了。
             再讓他按下去只會被 StoreKit 當重複訂閱擋掉 */
          <Button label={pending && pending !== ent.plan ? '使用中（已排定變更）' : '使用中'}
            variant="secondary" size="lg" disabled onPress={() => {}} />
        ) : alreadyScheduled ? (
          /* 已經排定換成這個方案：日期寫在按鈕上，他才知道要等到什麼時候 */
          <Button label={`${pendingDate} 起生效`} variant="secondary" size="lg" disabled onPress={() => {}} />
        ) : canBuy === null ? (
          <View style={{ alignItems: 'center', paddingVertical: space.xl, marginTop: space.md }}>
            <ActivityIndicator color={t.primary} />
          </View>
        ) : canBuy ? <>
          <Button tapId={trial ? '開始免費試用' : '訂閱'} label={busy ? '處理中' : trial ? `開始 ${trial} 天免費試用` : `訂閱 ${priceText}/${periodLabel}`}
            variant={plan.id === 'pro' ? 'gold' : 'primary'} loading={busy} disabled={busy}
            style={{ marginTop: space.xl }} onPress={purchase} />
        </> : (
          <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center',
            backgroundColor: t.surface2, borderRadius: radius.lg, padding: space.lg, marginTop: space.xl }}>
            <Ionicons name="time-outline" size={18} color={t.sub} />
            <T variant="small" color={t.sub} style={{ flex: 1, lineHeight: 20 }}>
              {'這個版本暫時無法購買。課程、讀物與每日免費 AI 額度都照常使用，稍後再回來看看。'}
            </T>
          </View>
        )}

        {/*
          「還原購買」：只要這台手機有 StoreKit 就一定看得到。

          換手機、重裝、驗證那一步剛好斷線的人靠這一顆把方案找回來，
          而那幾種情況都可能同時伴隨「查不到商品」。綁在 canBuy 上等於
          在最需要它的時候把它藏起來。
        */}
        {supported ? (
          <Pressable accessibilityRole="button" onPress={busy ? undefined : restore} hitSlop={10}
            style={({ pressed }) => ({ alignSelf: 'center', paddingVertical: space.md,
              marginTop: canBuy ? 0 : space.sm, opacity: pressed ? 0.6 : 1 })}>
            <T variant="small" color={t.primary} style={{ fontWeight: '600' }}>還原購買</T>
          </Pressable>
        ) : null}

        {/* 4. 服務條款 ＋ 5. 隱私權政策。審查要求「可以點而且真的打得開」 */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, marginTop: space.sm }}>
          <Pressable accessibilityRole="link" onPress={() => open(legalLinks.terms)} hitSlop={8}>
            <T variant="caption" color={t.sub} style={{ textDecorationLine: 'underline' }}>服務條款</T>
          </Pressable>
          <T variant="caption" color={t.faint}>·</T>
          <Pressable accessibilityRole="link" onPress={() => open(legalLinks.privacy)} hitSlop={8}>
            <T variant="caption" color={t.sub} style={{ textDecorationLine: 'underline' }}>隱私權政策</T>
          </Pressable>
        </View>

        {/* 自動續訂的揭露文字。這段是 Apple 明列要寫的，不要縮短 */}
        <T variant="caption" color={t.faint} style={{ marginTop: space.lg, lineHeight: 18 }}>
          {`訂閱會自動續訂。除非在當期結束前至少 24 小時取消，否則系統會在到期前 24 小時內以 ${priceText} 扣款。`}
        </T>
        <T variant="caption" color={t.faint} style={{ marginTop: 6, lineHeight: 18 }}>
          {'付款會在確認購買時由你的 Apple ID 帳戶收取。購買後可以在「設定 → Apple ID → 訂閱」管理或取消訂閱。'}
        </T>
        {trial ? (
          <T variant="caption" color={t.faint} style={{ marginTop: 6, lineHeight: 18 }}>
            {'免費試用每組 Apple ID 限一次。在試用結束前至少 24 小時取消，不會產生任何費用。'}
          </T>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

/** 計費週期的選項列。整列可點，不用去瞄一個小圓鈕 */
function CycleOption({ label, sub, note, badge, on, onPress, disabled }: {
  label: string; sub: string; note?: string; badge?: string; on: boolean; onPress?: () => void; disabled?: boolean;
}) {
  const t = useTheme();
  return (
    <Pressable tapId={`選方案 ${label}`} accessibilityRole="radio" accessibilityState={{ selected: on, disabled }}
      accessibilityLabel={`${label}，${sub}`} onPress={onPress} disabled={disabled}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: space.md,
        borderRadius: radius.lg, padding: space.lg,
        borderWidth: 2, borderColor: on ? t.primary : t.line,
        backgroundColor: on ? t.primarySoft : 'transparent',
        opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
      })}>
      <Ionicons name={disabled ? 'time-outline' : on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? t.primary : t.faint} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T variant="heading">{label}</T>
          {badge ? <Pill label={badge} color="#231A08" bg={t.gold} /> : null}
        </View>
        <T variant="small" color={t.ink} style={{ marginTop: 2 }}>{sub}</T>
      </View>
      {note ? <T variant="caption" color={t.sub}>{note}</T> : null}
    </Pressable>
  );
}
