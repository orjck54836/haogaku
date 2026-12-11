import { useEffect } from 'react';
import { View } from 'react-native';
import { T, Card, Button } from '.';
import { useTheme, space, radius, fonts } from '../theme';
import { ChatAvatar } from './ChatAvatar';
import { track } from '../lib/analytics';
import { PracticePhrase } from '../lib/practice';

/**
 * 課程完成頁的「跟ゆい演一次」（理由見 lib/practice.ts）。
 *
 * 排在完成頁所有卡片的最上面：它是這一頁唯一「接著做」的東西，其他是資訊和回饋。
 * 但按鈕不放進底部那排——「下一堂」仍然是主路線，這張是邀請，不是必經的一步。
 *
 * 秀出前兩句剛學的說法：只寫「用剛學的練習」他不知道要練什麼，
 * 看到「温めてください」才想得起來剛剛那堂在學什麼、自己說不說得出口。
 */
export default function PracticeCard({ lessonId, role, phrases, onStart }: {
  lessonId: string; role: string; phrases: PracticePhrase[]; onStart: () => void;
}) {
  const t = useTheme();
  useEffect(() => { track('practice_shown', { lesson: lessonId }); }, []);
  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <ChatAvatar who="yui" mood="idle" cheer={0} size={52} />
        <View style={{ flex: 1 }}>
          <T variant="caption" color={t.sub} style={{ fontWeight: '700' }}>ゆい</T>
          <T variant="heading" style={{ letterSpacing: -0.3, lineHeight: 26 }}>{'剛學的，我們來演一次？'}</T>
        </View>
      </View>
      <T variant="small" color={t.sub} style={{ lineHeight: 21 }}>
        {/* 「交朋友」那個主題的角色就是ゆい本人，寫「我當ゆい」很怪 */}
        {`${role.includes('ゆい') ? '我們就聊聊天' : `我當${role}`}，你用剛學的句子回我。說不出來就點提示，打中文也可以。`}
      </T>
      <View style={{ gap: space.xs, backgroundColor: t.surface2, borderRadius: radius.lg, padding: space.md }}>
        {phrases.slice(0, 2).map(p => (
          <View key={p.ja}>
            <T style={{ fontSize: 16, lineHeight: 24, fontFamily: fonts.serifMedium }} color={t.heading}>{p.ja}</T>
            <T variant="caption" color={t.sub}>{p.zh}</T>
          </View>
        ))}
      </View>
      {/* 墨色不用酒紅：底部「下一堂」已經是酒紅，一個畫面只留一塊飽和色，主路線才看得出是哪一條 */}
      <Button label="跟ゆい演一次" icon="chatbubbles" variant="dark" size="md" tapId="跟ゆい演一次"
        onPress={() => { track('practice_open', { lesson: lessonId }); onStart(); }} />
    </Card>
  );
}
