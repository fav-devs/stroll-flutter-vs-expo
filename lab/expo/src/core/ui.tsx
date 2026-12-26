import type { ComponentRef, ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, useColorScheme, View, type ScrollView, type TextInput, type StyleProp, type TextProps, type ViewStyle } from 'react-native';

export const accent = '#5B3DF5';
export const light = { page: '#FFFFFF', group: '#F2F2F7', card: '#FFFFFF', ink: '#000000', dim: '#6B6B70', line: '#D8D8DC' };
export const dark = { page: '#000000', group: '#000000', card: '#1C1C1E', ink: '#FFFFFF', dim: '#A0A0A6', line: '#38383A' };
export type Colors = typeof light;
export const useColors = (): Colors => (useColorScheme() === 'dark' ? dark : light);

export const font = Platform.OS === 'web' ? { fontFamily: 'system-ui, -apple-system, sans-serif' } : {};
export function Txt({ size = 17, dim, bold, color, style, ...rest }: TextProps & { size?: number; dim?: boolean; bold?: boolean; color?: string }) {
  const c = useColors();
  return <Text {...rest} style={[{ fontSize: size, color: color ?? (dim ? c.dim : c.ink), fontWeight: bold ? '600' : '400' }, font, style]} />;
}

export function Btn({ children, onPress, quiet, style }: { children: string; onPress?: () => void; quiet?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [css.btn, { backgroundColor: quiet ? (c === dark ? '#3A3557' : '#E9E5FE') : accent, opacity: pressed ? 0.6 : 1 }, style]}>
      <Txt size={16} bold color={quiet ? (c === dark ? '#CFC6FF' : accent) : '#FFFFFF'}>{children}</Txt>
    </Pressable>
  );
}

export const Center = ({ children, gap = 16 }: { children?: ReactNode; gap?: number }) => <View style={[css.center, { gap }]}>{children}</View>;

export const css = StyleSheet.create({
  fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  btn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
});

export type ViewRef = ComponentRef<typeof View>;
export type ScrollRef = ComponentRef<typeof ScrollView>;
export type InputRef = ComponentRef<typeof TextInput>;
