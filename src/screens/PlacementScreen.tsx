import { Screen } from '../ui';
import PlacementTest from '../ui/PlacementTest';
import { useData } from '../state/data';
import { StackProps } from '../navigation';

/** 程度測驗。入口在日檢專區頂端和「我的」；新手設定那一步用的是同一個元件包在 Modal 裡 */
export default function PlacementScreen({ route, navigation }: StackProps<'Placement'>) {
  const d = useData();
  return (
    <Screen edges={['bottom']}>
      <PlacementTest level={d.profile.startLevel} from={route.params?.from ?? 'unknown'}
        onApplyLevel={lv => d.setProfile({ startLevel: lv })}
        onClose={() => navigation.goBack()} />
    </Screen>
  );
}
