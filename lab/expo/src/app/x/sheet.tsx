import { Stack, useNavigation } from 'expo-router';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import type { SheetCommands } from 'react-native-screens';
import { screens } from '../../core/bus';
import { Btn, Txt } from '../../core/ui';

export default function Sheet() {
  const navigation = useNavigation(), sheet = useRef<SheetCommands>(null);
  useEffect(() => {
    screens.detent = (i) => sheet.current?.selectDetent(i);
    screens.ready?.();
    return () => { screens.detent = undefined; };
  }, []);
  return (
    <View style={{ padding: 24, paddingTop: 40, gap: 12 }}>
      <Stack.Screen options={{ unstable_nativeProps: { sheetRef: sheet } }} />
      <Txt size={22} bold>A system sheet</Txt>
      <Txt dim>Drag it up to the large stop, or down to close it.</Txt>
      <Btn onPress={() => navigation.goBack()}>Close</Btn>
    </View>
  );
}
