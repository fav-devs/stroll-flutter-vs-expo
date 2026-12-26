import { Button, GlassEffectContainer, Host, HStack, Namespace, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { Animation, animation, buttonStyle, font, frame, glassEffect, glassEffectId, offset } from '@expo/ui/swift-ui/modifiers';
import { useId } from 'react';
import { StyleSheet } from 'react-native';
import type { GlassLook } from './Glass';

/** The same glass by SwiftUI's glassEffect. It fills its parent. */
export function SwiftGlass({ width, height, radius, variant = 'regular', tint, interactive, animate, label }: GlassLook & { width: number; height: number }) {
  const size = frame({ width, height });
  const glass = glassEffect({ glass: { variant: variant === 'none' ? 'identity' : variant, tint, interactive }, shape: 'roundedRectangle', cornerRadius: radius });
  return (
    <Host style={{ width, height }}>
      <VStack modifiers={[size, glass, ...(animate ? [animation(Animation.easeInOut({ duration: 0.6 }), variant === 'none')] : [])]}>
        <Spacer />
        {label ? <Text modifiers={[font({ size: 22, weight: 'semibold' })]}>{label}</Text> : null}
        <Spacer />
      </VStack>
    </Host>
  );
}

export function SwiftMerge({ gap }: { gap: number }) {
  const circle = (x: number) => <VStack modifiers={[frame({ width: 100, height: 100 }), glassEffect({ glass: { variant: 'regular' }, shape: 'circle' }), offset({ x })]}><Spacer /></VStack>;
  return (
    <Host style={StyleSheet.absoluteFill}>
      <GlassEffectContainer spacing={40}><ZStack modifiers={[frame({ width: 360, height: 420 })]}>{circle(-gap / 2)}{circle(gap / 2)}</ZStack></GlassEffectContainer>
    </Host>
  );
}

export function SwiftMorph({ wide }: { wide: boolean }) {
  const id = useId();
  const glass = [glassEffect({ glass: { variant: 'regular' }, shape: 'capsule' }), glassEffectId('bar', id)];
  return (
    <Host style={StyleSheet.absoluteFill}>
      <Namespace id={id}>
        <GlassEffectContainer spacing={20} modifiers={[frame({ width: 360, height: 420 }), animation(Animation.spring({ response: 0.5, dampingFraction: 0.8 }), wide)]}>
          {wide ? (
            <HStack spacing={12} modifiers={[frame({ width: 300, height: 64 }), ...glass]}>
              {['One', 'Two', 'Three'].map((x) => <Button key={x} label={x} onPress={() => {}} modifiers={[buttonStyle('plain'), frame({ width: 80 })]} />)}
            </HStack>
          ) : <VStack modifiers={[frame({ width: 64, height: 64 }), ...glass]}><Spacer /></VStack>}
        </GlassEffectContainer>
      </Namespace>
    </Host>
  );
}
