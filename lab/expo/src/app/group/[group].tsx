import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { runAll, useLab } from '../../core/lab';
import { entries, groups } from '../../core/model';
import { statusColor, statusWord } from '../../core/TestPage';
import { Btn, css, Txt, useColors } from '../../core/ui';

export default function Group() {
  const { group } = useLocalSearchParams<{ group: string }>(), { badges } = useLab(), c = useColors();
  const list = entries.filter((e) => e.group === group);
  return (
    <ScrollView style={{ backgroundColor: c.group }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, gap: 16 }}>
      <Stack.Screen options={{ title: groups[group] ?? group }} />
      <Btn onPress={() => void runAll(list.map((e) => e.id))}>Run a group</Btn>
      <View style={{ backgroundColor: c.card, borderRadius: 16, overflow: 'hidden' }}>
        {list.map((e, i) => (
          <Pressable key={e.id} accessibilityRole="button" disabled={e.by === 'runner'} onPress={() => router.push(`/test/${e.id}`)}
            style={[css.row, { padding: 14, gap: 10, borderTopWidth: i ? 0.5 : 0, borderColor: c.line }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt>{e.title}</Txt>
              <Txt size={13} dim>{e.by === 'runner' ? 'Measured from outside' : e.does}</Txt>
            </View>
            <Txt size={13} bold color={statusColor[badges[e.id] ?? 'none']}>{statusWord[badges[e.id] ?? 'none']}</Txt>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}
