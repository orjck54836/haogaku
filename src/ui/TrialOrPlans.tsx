import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button } from './index';
import { useData } from '../state/data';
import { track } from '../lib/analytics';
import type { RootStack } from '../navigation';

/**
 * 會員內容鎖住時的那顆主按鈕：這個 Apple ID 還能免費試用就直接給試用，否則是「看方案」。
 * 集中在這裡，不然每個鎖住的畫面各寫一次判斷，漏一個就有人看不到自己還能試用。
 */
export default function TrialOrPlans({ from, tapId, variant, style, onPlans }: {
  from: string; tapId: string; variant?: 'secondary'; style?: object; onPlans: () => void;
}) {
  const { trialOffer } = useData();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  return trialOffer
    ? <Button label={`免費試用 ${trialOffer.days} 天`} variant={variant} style={style} tapId={`${tapId}（試用）`}
        onPress={() => { track('trial_offer_tap', { from }); nav.navigate('Purchase', { planId: trialOffer.planId }); }} />
    : <Button label="看方案" variant={variant} style={style} tapId={tapId} onPress={onPlans} />;
}
