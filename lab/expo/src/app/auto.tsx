import { Stack } from 'expo-router';
import { View } from 'react-native';
import { stop, useLab } from '../core/lab';
import { byId } from '../core/model';
import { TestPage } from '../core/TestPage';
import { Btn, Txt } from '../core/ui';

/** The automatic run: one page after the other in the same screen. */
export default function Auto() {
  const { current, run } = useLab();
  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: current ? byId[current].title : 'Running', headerBackVisible: false }} />
      {current ? <TestPage key={current} id={current} auto /> : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
          <Txt dim>{run.tests.length} tests done</Txt>
          <Btn quiet onPress={stop}>Stop after this one</Btn>
        </View>
      )}
    </View>
  );
}
