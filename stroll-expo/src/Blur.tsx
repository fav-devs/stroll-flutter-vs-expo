import { BlurView } from 'expo-blur';
import { memo } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedProps } from 'react-native-reanimated';
import { watch } from './ui';

const ABlur = Animated.createAnimatedComponent(BlurView);
/** Blurs whatever is behind it by `px()` points. */
export const Blur = memo(({ px }: { px: () => number }) => {
  const live = watch(px), p = useAnimatedProps(() => { void live; return { intensity: Math.min(100, px() * 5) }; });
  return <ABlur tint="default" animatedProps={p} pointerEvents="none" style={StyleSheet.absoluteFill} />;
});
