import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode, Ref } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { css, type ViewRef } from '../../core/ui';
import { SwiftGlass } from './swift';

export const W = 360, H = 420;
export const colors = ['#FF5A2A', '#1B8CF8', '#C2EF45', '#111114', '#FFFFFF', '#A3123A'];
export const hasGlass = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

export interface GlassLook { variant?: 'regular' | 'clear' | 'none'; tint?: string; interactive?: boolean; radius?: number; animate?: boolean; label?: string; scheme?: 'light' | 'dark' }
/** `uikit` is expo-glass-effect, `swiftui` is glassEffect of @expo/ui. */
export type Route = 'uikit' | 'swiftui';

/** Vertical stripes with white lines across, larger than the stage when it has to scroll. */
export const Backdrop = ({ height = H }: { height?: number }) => (
  <View style={{ width: W, height, overflow: 'hidden', backgroundColor: '#FFFFFF' }}>
    {Array.from({ length: W / 24 }, (_, i) => <View key={i} style={{ position: 'absolute', left: i * 24, top: 0, width: 24, height, backgroundColor: colors[i % 6] }} />)}
    {Array.from({ length: Math.ceil((height - 30) / 60) }, (_, i) => <View key={i} style={{ position: 'absolute', left: 0, top: 30 + i * 60, width: W, height: 3, backgroundColor: '#FFFFFF' }} />)}
  </View>
);

export const Stage = ({ ref, children, backdrop = <Backdrop /> }: { ref?: Ref<ViewRef>; children?: ReactNode; backdrop?: ReactNode }) => (
  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
    <View ref={ref} collapsable={false} style={{ width: W, height: H, overflow: 'hidden' }}>{backdrop}{children}</View>
  </View>
);

const place: ViewStyle = { position: 'absolute', left: (W - 240) / 2, top: (H - 120) / 2, width: 240, height: 120 };

/** Where there is no liquid glass a see-through panel shows the choreography. It never counts as a result. */
const Panel = ({ style, children }: { style?: StyleProp<ViewStyle>; children?: ReactNode }) => <View style={[{ backgroundColor: '#FFFFFF99', borderWidth: 1, borderColor: '#FFFFFF' }, style]}>{children}</View>;

/** Glass by expo-glass-effect in the given box. */
export function UIGlass({ variant = 'regular', tint, interactive, radius = 32, animate, scheme, style, children }: GlassLook & { style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  if (!hasGlass) return variant === 'none' ? null : <Panel style={[{ borderRadius: radius }, style]}>{children}</Panel>;
  return (
    <GlassView glassEffectStyle={animate ? { style: variant, animate: true, animationDuration: 0.6 } : variant} tintColor={tint} isInteractive={interactive} colorScheme={scheme} style={[{ borderRadius: radius }, style]}>
      {children}
    </GlassView>
  );
}

/** The glass of the comparison tests, always in the same place. */
export function Glass({ route = 'uikit', ...look }: GlassLook & { route?: Route }) {
  return (
    <View style={place} collapsable={false}>
      {route === 'uikit' ? <UIGlass {...look} style={StyleSheet.absoluteFill} /> : <SwiftGlass radius={32} {...look} width={240} height={120} />}
    </View>
  );
}
export const layer = css.fill;
