import { memo, ReactNode } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewProps, ViewStyle } from 'react-native';
import Animated, { AnimatedProps, isSharedValue, SharedValue, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Ico } from './art';
import { Pose } from './world';

export const ink = '#111114', grey = '#8E8E96', lime = '#C2EF45', page = '#F1F1F5';
export const F = { 4: 'Inter_400Regular', 5: 'Inter_500Medium', 6: 'Inter_600SemiBold', 7: 'Inter_700Bold', 8: 'Inter_800ExtraBold', n: 'Nunito_900Black' } as const;
export const soft: ViewStyle = { boxShadow: '0px 2px 10px rgba(0,0,32,0.08)' };
export const fill = StyleSheet.absoluteFill;

export const T = memo(({ children, size, w = 5, c = ink, ls = 0, style }: { children: ReactNode; size: number; w?: keyof typeof F; c?: string; ls?: number; style?: StyleProp<TextStyle> }) => (
  <Text numberOfLines={1} selectable={false} style={[{ fontFamily: F[w], fontSize: size, lineHeight: size * 1.2, color: c, letterSpacing: ls }, style]}>{children}</Text>
));

// A drag that starts on a button must not also press it.
const drag = { on: false, end: 0 };
export const dragStart = () => { drag.on = true; };
export const dragEnd = () => { if (drag.on) drag.end = Date.now(); drag.on = false; };

export const dragged = () => drag.on || Date.now() - drag.end < 60;

/** Tap target with the little press-in the reference uses everywhere. */
export const Tap = ({ children, on, scale = 0.94, name, style }: { children?: ReactNode; on: () => void; scale?: number; name?: string; style?: StyleProp<ViewStyle> }) => {
  const s = useSharedValue(1), st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} style={style}
      onPressIn={() => { s.value = withTiming(scale, { duration: 90 }); }} onPressOut={() => { s.value = withSpring(1, { stiffness: 320, damping: 14, mass: 1 }); }}
      onPress={() => { if (!dragged()) on(); }}>
      <Animated.View style={[style ? { flex: 1 } : null, st]}>{children}</Animated.View>
    </Pressable>
  );
};
export const Round = ({ icon, on, size = 44, color = '#EDEDF1', ic = 22, shadow, name, children, ink: tint }: { icon: string; on: () => void; size?: number; color?: string; ic?: number; shadow?: boolean; name?: string; children?: ReactNode; ink?: string }) => (
  <Tap on={on} name={name ?? icon} scale={0.86}>
    <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }, shadow && soft]}>{children ?? <Ico name={icon} size={ic} color={tint} />}</View>
  </Tap>
);
export const Pill = memo(({ children, dark, size = 14.5, w = 6 }: { children: string; dark?: boolean; size?: number; w?: keyof typeof F }) => (
  <View style={[{ paddingHorizontal: size * 0.75, paddingVertical: size * 0.38, borderRadius: 40, backgroundColor: dark ? ink : '#fff' }, soft]}><T size={size} w={w} c={dark ? '#fff' : ink} ls={-0.2}>{children}</T></View>
));

/**
 * Reanimated re-runs a worklet when a shared value it closes over changes, but it
 * doesn't look inside other worklets it calls. Collect those values by hand and
 * mention the result inside the outer worklet.
 */
export const watch = (fn: unknown, seen = new Set<unknown>()): SharedValue<unknown>[] => {
  if (!fn || (typeof fn !== 'object' && typeof fn !== 'function') || seen.has(fn)) return [];
  seen.add(fn);
  if (isSharedValue(fn)) return [fn];
  const inner = typeof fn === 'function' ? (fn as { __closure?: object }).__closure : fn;
  return inner ? Object.values(inner).flatMap((v) => watch(v, seen)) : [];
};

/**
 * Places a square child at a pose. The child is laid out once at `base` and only
 * ever transformed; `base` should be the largest size it reaches so it stays crisp.
 */
export const Posed = ({ at, base, children, squash, z, pointer = 'box-none' }: { at: () => Pose; base: number; children: ReactNode; squash?: { value: number }; z?: boolean; pointer?: 'none' | 'box-none' | 'auto' }) => {
  const live = watch(at), st = useAnimatedStyle(() => {
    void live;
    const p = at(), k = Math.max(0.001, p.size / base), q = squash ? squash.value : 1, off = p.op < 0.01 || p.size < 1;
    return {
      opacity: Math.min(1, Math.max(0, p.op)), zIndex: z ? Math.round(p.z * 100) : undefined, pointerEvents: off || pointer === 'none' ? 'none' : 'auto',
      transform: [{ translateX: p.x - base / 2 }, { translateY: p.y - base / 2 + (1 - q) * p.size * 0.4 }, { perspective: 460 }, { rotateZ: `${p.rz}rad` }, { rotateY: `${p.ry}rad` }, { scaleX: k * (1 + (1 - q) * 0.55) }, { scaleY: k * q }],
    };
  });
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: base, height: base }, st]}>{children}</Animated.View>;
};
/** Zero-size anchor so children centre on a point. */
export const Centre = ({ children, style }: { children: ReactNode; style?: AnimatedProps<ViewProps>['style'] }) => (
  <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -200, top: -100, width: 400, height: 200, alignItems: 'center', justifyContent: 'center' }, style]}>{children}</Animated.View>
);
