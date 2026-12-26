import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { runAll, setAddress, useLab } from '../core/lab';
import { entries, groups, type Status } from '../core/model';
import { shareRun } from '../core/keep';
import { statusColor, statusWord } from '../core/TestPage';
import { Btn, css, font, Txt, useColors } from '../core/ui';

const order: Status[] = ['pass', 'look', 'fail', 'unsupported', 'skip'];

export default function Home() {
  const { address, online, saved, badges, run } = useLab(), c = useColors();
  const [text, setText] = useState(address);
  return (
    <ScrollView style={{ backgroundColor: c.group }} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 16 }}>
      <View style={{ gap: 10 }}>
        <Btn onPress={() => void runAll(entries.map((e) => e.id))}>Run all</Btn>
        <Btn quiet onPress={() => void shareRun(run)}>Share data</Btn>
      </View>
      <View style={{ backgroundColor: c.card, borderRadius: 16, padding: 14, gap: 6 }}>
        <Txt size={13} dim>Collector</Txt>
        <TextInput value={text} onChangeText={setText} onSubmitEditing={() => void setAddress(text)} onBlur={() => void setAddress(text)} accessibilityLabel="Address of the collector"
          placeholder="http://192.168.0.10:8790" placeholderTextColor={c.dim} autoCapitalize="none" autoCorrect={false} keyboardType="url" returnKeyType="done" style={[{ fontSize: 17, color: c.ink, paddingVertical: 6 }, font]} />
        <Txt size={13} dim>{online ? 'Connected' : 'Not connected, the app works on its own'} · {saved} results saved</Txt>
      </View>
      <View style={{ backgroundColor: c.card, borderRadius: 16, overflow: 'hidden' }}>
        {Object.entries(groups).map(([id, name], i) => {
          const list = entries.filter((e) => e.group === id), counts = order.map((s) => [s, list.filter((e) => badges[e.id] === s).length] as const);
          return (
            <Pressable key={id} accessibilityRole="button" onPress={() => router.push(`/group/${id}`)} style={[css.row, { padding: 14, gap: 8, borderTopWidth: i ? 0.5 : 0, borderColor: c.line }]}>
              <View style={{ flex: 1 }}>
                <Txt>{name}</Txt>
                <View style={[css.row, { gap: 8, flexWrap: 'wrap' }]}>
                  {counts.filter(([, n]) => n).map(([s, n]) => <Txt key={s} size={13} color={statusColor[s]}>{n} {statusWord[s]}</Txt>)}
                  {counts.every(([, n]) => !n) && <Txt size={13} dim>not run</Txt>}
                </View>
              </View>
              <Txt dim>{list.length}</Txt>
            </Pressable>
          );
        })}
      </View>
      <Txt size={13} dim>{run.framework}, {run.mode}. {run.device}, {run.os}.</Txt>
    </ScrollView>
  );
}
