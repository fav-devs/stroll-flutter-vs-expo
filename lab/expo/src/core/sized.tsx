import { useState, type ComponentType } from 'react';
import { View } from 'react-native';

export interface Size { w: number; h: number }
/** Gives a page the size of the test area. The page starts when it is known. The height of the navigation bar is only a guess at first, so the size may still change in the first moments. */
export function sized(Page: ComponentType<Size>) {
  return function Sized() {
    const [size, setSize] = useState<Size>(), [born] = useState(() => performance.now());
    return (
      <View style={{ flex: 1 }} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (!size || performance.now() - born < 500) setSize({ w, h }); }}>
        {size && <Page {...size} />}
      </View>
    );
  };
}
