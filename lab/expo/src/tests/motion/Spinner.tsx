import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useT } from '../../core/T';
import { accent, Center, Txt } from '../../core/ui';

/** Turns half a turn each second, by the clock of the test. */
export function Spinner({ children }: { children?: string }) {
  const { clock } = useT();
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${clock.value * Math.PI}rad` }] }));
  return (
    <Center gap={48}>
      <Animated.View style={[{ width: 120, height: 120, borderRadius: 24, backgroundColor: accent, padding: 14 }, style]}><View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF' }} /></Animated.View>
      {children ? <Txt dim style={{ textAlign: 'center' }}>{children}</Txt> : null}
    </Center>
  );
}
