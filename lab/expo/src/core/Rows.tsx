import { useEffect, useRef } from 'react';
import { ScrollView, View } from 'react-native';
import { screens } from './bus';
import { css, Txt, useColors, type ScrollRef } from './ui';

export const tints = ['#FF5A2A', '#1B8CF8', '#7BA814', '#A3123A', '#5B3DF5', '#C27A00'];

/** Forty plain rows for the tab bar and the navigation bar to lie over. */
export function Rows({ listens = true }: { listens?: boolean }) {
  const ref = useRef<ScrollRef>(null), c = useColors();
  useEffect(() => {
    if (!listens) return;
    screens.scrollTo = (y) => ref.current?.scrollTo({ y, animated: true });
    screens.ready?.();
    return () => { screens.scrollTo = undefined; };
  }, [listens]);
  return (
    <ScrollView ref={ref} style={{ backgroundColor: c.page }} contentInsetAdjustmentBehavior="automatic">
      {Array.from({ length: 40 }, (_, i) => (
        <View key={i} style={[css.row, { gap: 14, paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 0.5, borderColor: c.line }]}>
          <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: tints[i % tints.length] }} />
          <View><Txt>Row {i + 1}</Txt><Txt size={13} dim>Something to scroll</Txt></View>
        </View>
      ))}
    </ScrollView>
  );
}
