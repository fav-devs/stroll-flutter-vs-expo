import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect } from 'react';
import { View } from 'react-native';
import { screens } from '../../core/bus';
import { Glass, Stage } from '../../tests/glass/Glass';

/** The stage of the glass tests on a screen of its own. */
export default function GlassScreen() {
  const bar = useHeaderHeight();
  useEffect(() => { screens.ready?.(); }, []);
  return <View style={{ flex: 1, paddingTop: bar }}><Stage ref={(view) => { screens.stage = view; }}><Glass /></Stage></View>;
}
