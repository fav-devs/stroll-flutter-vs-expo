import { useState, type ComponentType } from 'react';
import { View } from 'react-native';

export interface Size { w: number; h: number }
/** Gives a page the size of the test area. The page starts when it is known. */
export function sized(Page: ComponentType<Size>) {
  return function Sized() {
    const [size, setSize] = useState<Size>();
    return (
      <View style={{ flex: 1 }} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setSize((old) => old ?? { w, h }); }}>
        {size && <Page {...size} />}
      </View>
    );
  };
}
