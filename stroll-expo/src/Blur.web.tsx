import { memo } from 'react';
import { StyleSheet, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { watch } from './ui';

/** Same as Blur.tsx, but straight CSS: expo-blur adds a tint and a saturation boost on web. */
export const Blur = memo(({ px }: { px: () => number }) => {
  const live = watch(px), st = useAnimatedStyle(() => {
    void live;
    const v = px() < 0.15 ? 'none' : `blur(${px().toFixed(1)}px)`;
    return { backdropFilter: v } as ViewStyle;
  });
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, st]} />;
});
