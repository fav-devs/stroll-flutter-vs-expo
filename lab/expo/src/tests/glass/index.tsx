import { GlassContainer } from 'expo-glass-effect';
import { useRef, useState, type ReactNode } from 'react';
import { PlatformColor, Pressable, View, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedStyle, useSharedValue, withDecay, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { ios, iosVersion, v } from '../../core/facts';
import type { Defs } from '../../core/model';
import { useScript, useT, type T } from '../../core/T';
import { accent, Txt, type ViewRef } from '../../core/ui';
import { Backdrop, colors, Glass, H, hasGlass, layer, Stage, UIGlass, W, type Route } from './Glass';
import { SwiftGlass, SwiftMerge, SwiftMorph } from './swift';
import { useWays, ways } from './ways';

/** The stage, its place for pictures, and which of the two ways to glass is on it. */
function useStage() {
  const ref = useRef<ViewRef>(null), [route, setRoute] = useState<Route>('uikit'), { way, play } = useWays(ref);
  /** The further ways to lose the glass, once the others are done. While one runs, `way` stands in for the page. */
  const more = async (t: T, which: keyof typeof ways) => { if (hasGlass) await play(t, ways[which]); };
  /** Runs the pictures twice: first as the catalogue names them, then with SwiftUI as an entry of its own. */
  const both = async (t: T, script: (shot: (phase: string) => Promise<void>) => Promise<void>, notes = swift) => {
    const shot = (phase: string) => t.shot(phase, ref.current);
    await script(shot);
    if (!hasGlass) return;
    await t.second('swiftui', 'system', notes, async () => {
      setRoute('swiftui');
      await t.sleep(700);
      await script(shot);
    });
  };
  const shot = (t: T, phase: string) => t.shot(phase, ref.current);
  return { ref, route, both, shot, more, way };
}
const swift = `glassEffect of ${v('@expo/ui')}, in a Host inside the same React Native views`;
const ease = { duration: 600, easing: Easing.inOut(Easing.quad) };

function Still() {
  const { ref, route, both } = useStage(), [look, setLook] = useState<'none' | 'regular' | 'clear' | 'tinted'>('none');
  useScript((t) => both(t, async (shot) => {
    for (const phase of ['none', 'regular', 'clear', 'tinted'] as const) { setLook(phase); await t.sleep(700); await shot(phase); }
  }));
  return <Stage ref={ref}>{look !== 'none' && <Glass key={look} route={route} variant={look === 'clear' ? 'clear' : 'regular'} tint={look === 'tinted' ? accent : undefined} />}</Stage>;
}

function Move() {
  const { ref, shot, more, way } = useStage(), x = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  useScript(async (t) => {
    await t.sleep(500);
    await shot(t, 'before');
    const s = { duration: 600, dampingRatio: 0.6 };
    x.value = withSequence(withSpring(120, s), withSpring(-120, s), withSpring(120, s), withSpring(0, s));
    await t.play(3000);
    x.value = 120;
    await shot(t, 'middle');
    x.value = withSpring(0, s);
    await t.sleep(1200);
    x.value = 0;
    await shot(t, 'after');
    await more(t, 'move');
  });
  return way ?? <Stage ref={ref}><Animated.View style={[layer, style]}><Glass /></Animated.View></Stage>;
}

/** Scrolls up at 200 points a second. The pattern repeats every 60. */
function Scrolling({ clock }: { clock: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -((clock.value * 200) % 60) }] }));
  return <Animated.View style={style}><Backdrop height={H + 60} /></Animated.View>;
}
function Under() {
  const t = useT(), { ref, shot } = useStage();
  useScript(async () => { await t.sleep(400); await t.play(3000); await t.hold(1.6); await shot(t, 'middle'); });
  return <Stage ref={ref} backdrop={<Scrolling clock={t.clock} />}><Glass /></Stage>;
}

function Scale() {
  const { ref, shot, more, way } = useStage(), s = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  useScript(async (t) => {
    await t.sleep(400);
    s.value = withSequence(withTiming(1.6, ease), withTiming(1, ease), withTiming(0.6, ease), withTiming(1, ease));
    await t.play(2400);
    s.value = withTiming(1.6, ease); await t.sleep(700); await shot(t, 'big');
    s.value = withTiming(0.6, ease); await t.sleep(700); await shot(t, 'small');
    s.value = withTiming(1, ease); await t.sleep(700); await shot(t, 'after');
    await more(t, 'scale');
  });
  return way ?? <Stage ref={ref}><Animated.View style={[layer, style]}><Glass /></Animated.View></Stage>;
}

function Fade({ to, phase }: { to: number; phase: string }) {
  const { ref, route, both, more, way } = useStage(), o = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  useScript(async (t) => {
    await both(t, async (shot) => {
      await t.sleep(400);
      await shot('before');
      o.value = withTiming(to, ease); await t.sleep(700); await shot(phase);
      o.value = withTiming(1, ease); await t.sleep(1200); await shot('after');
    });
    if (to === 0) await more(t, 'fade');
  });
  return way ?? <Stage ref={ref}><Animated.View style={[layer, style]}><Glass key={route} route={route} /></Animated.View></Stage>;
}
const FadeHalf = () => <Fade to={0.5} phase="half" />;
const FadeOut = () => <Fade to={0} phase="gone" />;
const FadeFloor = () => <Fade to={0.02} phase="gone" />;

function FadeEffect() {
  const { ref, route, both } = useStage(), [on, setOn] = useState(true);
  useScript((t) => both(t, async (shot) => {
    await t.sleep(400);
    await shot('before');
    setOn(false); await t.sleep(900); await shot('gone');
    setOn(true); await t.sleep(1200); await shot('after');
  }));
  return <Stage ref={ref}><Glass key={route} route={route} animate variant={on ? 'regular' : 'none'} /></Stage>;
}

function MountFaded() {
  const { ref, route, both, more, way } = useStage(), [on, setOn] = useState(false), o = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  useScript(async (t) => {
    await both(t, async (shot) => {
      o.value = 0; setOn(false); await t.sleep(300);
      setOn(true); await t.sleep(200);
      o.value = withTiming(1, ease); await t.sleep(1200); await shot('after');
    });
    await more(t, 'mount');
  });
  return way ?? <Stage ref={ref}>{on && <Animated.View style={[layer, style]}><Glass key={route} route={route} /></Animated.View>}</Stage>;
}

function Remount() {
  const { ref, route, both, more, way } = useStage(), [near, setNear] = useState(true), [on, setOn] = useState(true);
  useScript(async (t) => {
    await both(t, async (shot) => {
      setNear(false); setOn(true); await t.sleep(500);
      await shot('before');
      for (let i = 0; i < 5; i++) {
        setNear(true); await t.sleep(200);
        setNear(false); await t.sleep(100);
        setOn(false); await t.sleep(150);
        setOn(true); await t.sleep(250);
      }
      await t.sleep(600);
      await shot('after');
    });
    await more(t, 'remount');
  });
  return way ?? (
    <Stage ref={ref}>
      {near && <View collapsable={false} style={{ position: 'absolute', left: 20, top: 20, width: 120, height: 60 }}><UIGlass radius={16} style={layer} /></View>}
      {on && <Glass key={route} route={route} />}
    </Stage>
  );
}

function Carried() {
  const { ref, shot, more, way } = useStage(), x = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const drag = Gesture.Pan().onUpdate((e) => { x.value = e.translationX; }).onEnd((e) => { x.value = withDecay({ velocity: e.velocityX, clamp: [-W, W] }, () => { x.value = withSpring(0); }); });
  useScript(async (t) => {
    await t.sleep(500);
    await shot(t, 'before');
    x.value = withSequence(withTiming(150, { duration: 500 }), withSpring(W, { duration: 500, dampingRatio: 1 }), withTiming(W, { duration: 200 }), withSpring(0, { duration: 700, dampingRatio: 0.9 }));
    await t.play(2600);
    x.value = 150; await shot(t, 'middle');
    x.value = withSpring(0); await t.sleep(900); x.value = 0;
    await shot(t, 'after');
    await more(t, 'screen');
  });
  return way ?? (
    <Stage ref={ref} backdrop={<View style={[layer, { backgroundColor: '#8E8E93' }]} />}>
      <GestureDetector gesture={drag}><Animated.View style={[{ width: W, height: H }, style]}><Backdrop /><Glass /></Animated.View></GestureDetector>
    </Stage>
  );
}

function OwnSheet() {
  const { ref, shot } = useStage(), y = useSharedValue(300);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const drag = Gesture.Pan().onUpdate((e) => { y.value = Math.max(0, e.translationY); }).onEnd(() => { y.value = withSpring(0); });
  useScript(async (t) => {
    await t.sleep(300);
    y.value = withSequence(withSpring(0, { duration: 600, dampingRatio: 0.85 }), withTiming(150, { duration: 600 }), withSpring(0, { duration: 600, dampingRatio: 0.85 }));
    await t.play(2600);
    y.value = withTiming(150, { duration: 400 }); await t.sleep(500); await shot(t, 'middle');
    y.value = withSpring(0); await t.sleep(900); y.value = 0;
    await shot(t, 'after');
  });
  return (
    <Stage ref={ref}>
      <GestureDetector gesture={drag}>
        <Animated.View style={[{ position: 'absolute', left: 0, top: 120, width: W, height: 300, borderRadius: 28, backgroundColor: '#FFFFFF59' }, style]}>
          <View style={{ position: 'absolute', left: 0, top: -120, width: W, height: H }} pointerEvents="none"><Glass /></View>
        </Animated.View>
      </GestureDetector>
    </Stage>
  );
}

const ROW = 88;
function Scroll() {
  const t = useT(), { clock } = t, { ref, shot } = useStage(), list = useAnimatedRef<Animated.ScrollView>();
  useAnimatedReaction(() => clock.value, (s) => { scrollTo(list, 0, Math.min(3000, s * 1000), false); });
  useScript(async () => {
    await t.sleep(500);
    await t.play(3000);
    await t.hold(1.5); await shot(t, 'middle');
    await t.hold(0); await t.sleep(400); await shot(t, 'after');
  });
  return (
    <Stage ref={ref}>
      <Animated.ScrollView ref={list} style={layer} showsVerticalScrollIndicator={false}>
        {Array.from({ length: 40 }, (_, i) => (
          <View key={i} style={{ height: ROW, alignItems: 'center', justifyContent: 'center' }}>
            <UIGlass radius={28} style={{ width: 280, height: 56, alignItems: 'center', justifyContent: 'center' }}><Txt bold color="#111114">Row {i + 1}</Txt></UIGlass>
          </View>
        ))}
      </Animated.ScrollView>
    </Stage>
  );
}

function Clip() {
  const { ref, route, both } = useStage();
  useScript((t) => both(t, async (shot) => { await t.sleep(600); await shot('show'); }));
  return (
    <Stage ref={ref}>
      <View style={{ position: 'absolute', left: 80, top: 160, width: 200, height: 100, borderRadius: 50, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: -80, top: -160, width: W, height: H }}><Glass key={route} route={route} /></View>
      </View>
    </Stage>
  );
}

function Merge() {
  const { ref, shot } = useStage(), gap = useSharedValue(180), [swift, setSwift] = useState<number | null>(null);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: -gap.value / 2 }] }));
  const b = useAnimatedStyle(() => ({ transform: [{ translateX: gap.value / 2 }] }));
  const spot: ViewStyle = { position: 'absolute', left: 130, top: 160, width: 100, height: 100 };
  useScript(async (t) => {
    await t.sleep(400);
    gap.value = withSequence(withTiming(30, { duration: 1300 }), withTiming(180, { duration: 1300 }));
    await t.play(2700);
    for (const [phase, x] of [['apart', 180], ['touching', 108], ['one', 30]] as const) { gap.value = withTiming(x, { duration: 400 }); await t.sleep(800); await shot(t, phase); }
    if (!hasGlass) return;
    await t.second('swiftui', 'system', `GlassEffectContainer of ${v('@expo/ui')}, spacing 40, at three distances`, async () => {
      for (const [phase, x] of [['apart', 180], ['touching', 108], ['one', 30]] as const) { setSwift(x); await t.sleep(700); await shot(t, phase); }
    });
  });
  return (
    <Stage ref={ref}>
      {swift === null ? (
        <GlassContainer spacing={40} style={layer}>
          <Animated.View style={[spot, a]}><UIGlass radius={50} style={layer} /></Animated.View>
          <Animated.View style={[spot, b]}><UIGlass radius={50} style={layer} /></Animated.View>
        </GlassContainer>
      ) : <SwiftMerge gap={swift} />}
    </Stage>
  );
}

function Morph() {
  const { ref, shot } = useStage(), p = useSharedValue(0), [swift, setSwift] = useState<'off' | 'small' | 'wide'>('off');
  const box = useAnimatedStyle(() => ({ width: 64 + 236 * p.value, left: W / 2 - 32 - 118 * p.value }));
  const words = useAnimatedStyle(() => ({ opacity: Math.max(0, p.value * 2 - 1) }));
  useScript(async (t) => {
    await t.sleep(400); await shot(t, 'small');
    p.value = withSpring(1); await t.sleep(1200); p.value = withSpring(0); await t.sleep(1200);
    p.value = withTiming(0.5, { duration: 300 }); await t.sleep(400); await shot(t, 'middle');
    p.value = withSpring(1); await t.sleep(1200); await shot(t, 'wide');
    if (!hasGlass) return;
    await t.second('swiftui', 'system', `glassEffectId of ${v('@expo/ui')}. SwiftUI owns this motion, so it can’t be held still and "middle" is only roughly the middle`, async () => {
      setSwift('small'); await t.sleep(700); await shot(t, 'small');
      setSwift('wide'); await t.sleep(250); await shot(t, 'middle');
      await t.sleep(900); await shot(t, 'wide');
    });
  });
  return (
    <Stage ref={ref}>
      {swift === 'off' ? (
        <Animated.View style={[{ position: 'absolute', top: 178, height: 64 }, box]}>
          <UIGlass radius={32} style={[layer, { overflow: 'hidden' }]}>
            <Animated.View style={[{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' }, words]}>
              {['One', 'Two', 'Three'].map((w) => <Pressable key={w} accessibilityRole="button"><Txt bold numberOfLines={1} color="#111114">{w}</Txt></Pressable>)}
            </Animated.View>
          </UIGlass>
        </Animated.View>
      ) : <SwiftMorph wide={swift === 'wide'} />}
    </Stage>
  );
}

function Drag({ top, children }: { top: number; children: ReactNode }) {
  const x = useSharedValue(0), y = useSharedValue(0), t = useT();
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }] }));
  const done = () => t.finish('pass');
  const pan = Gesture.Pan().onUpdate((e) => { x.value = e.translationX; y.value = e.translationY; }).onEnd(() => { x.value = withSpring(0); y.value = withSpring(0); scheduleOnRN(done); });
  return <GestureDetector gesture={pan}><Animated.View style={[{ position: 'absolute', left: 60, top, width: 240, height: 120 }, style]}>{children}</Animated.View></GestureDetector>;
}
const Touch = () => (
  <Stage>
    <Drag top={50}><UIGlass interactive style={[layer, { alignItems: 'center', justifyContent: 'center' }]}><Txt bold color="#111114">expo-glass-effect</Txt></UIGlass></Drag>
    <Drag top={240}><SwiftGlass interactive radius={32} width={240} height={120} label="SwiftUI" /></Drag>
  </Stage>
);

function Many() {
  const t = useT(), { ref, shot } = useStage(), [n, setN] = useState(4);
  useScript(async () => {
    for (const count of [4, 16, 36]) { setN(count); await t.sleep(700); await t.play(2000, String(count)); }
    await t.hold(1.6); await shot(t, '36');
  });
  const side = Math.sqrt(n), w = W / side, h = H / side;
  return (
    <Stage ref={ref} backdrop={<Scrolling clock={t.clock} />}>
      {Array.from({ length: n }, (_, i) => <UIGlass key={`${n} ${i}`} radius={14} style={{ position: 'absolute', left: (i % side) * w + 4, top: Math.floor(i / side) * h + 4, width: w - 8, height: h - 8 }} />)}
    </Stage>
  );
}

function DarkGlass() {
  const { ref, route, both } = useStage(), [night, setNight] = useState(true);
  useScript((t) => both(t, async (shot) => {
    setNight(true); await t.sleep(900); await shot('dark');
    setNight(false); await t.sleep(900); await shot('light');
  }, `${swift}. The text is SwiftUI’s`));
  const ink = ios ? PlatformColor('label') : '#111114';
  return (
    <Stage ref={ref} backdrop={<View style={[layer, { backgroundColor: night ? '#0B0B10' : '#F4F4F8' }]}>{colors.slice(0, 3).map((c, i) => <View key={c} style={{ position: 'absolute', left: 60 + i * 90, top: 130 + i * 30, width: 60, height: 60, borderRadius: 30, backgroundColor: c, opacity: 0.6 }} />)}</View>}>
      {route === 'uikit' ? (
        <View style={{ position: 'absolute', left: 60, top: 150, width: 240, height: 120 }}>
          <UIGlass style={[layer, { alignItems: 'center', justifyContent: 'center' }]}><Txt size={22} bold style={{ color: ink }}>Can you read me?</Txt></UIGlass>
        </View>
      ) : <Glass route="swiftui" label="Can you read me?" />}
    </Stage>
  );
}

const pack = `UIVisualEffectView with UIGlassEffect through ${v('expo-glass-effect')}`;
const how = 'system' as const;
const unsupported = !ios ? 'liquid glass exists only in iOS 26 and later: GlassView is a plain View here'
  : !hasGlass ? `liquid glass needs iOS 26, this is ${iosVersion}` : undefined;
const def = (Page: () => ReactNode, notes = pack) => ({ how, Page, notes: unsupported ? 'Opened by hand, the page shows the motion with plain see-through panels' : notes, unsupported });

export const glass: Defs = {
  'glass.still': def(Still),
  'glass.move': def(Move, `${pack}. The parent moves with withSpring of Reanimated`),
  'glass.under': def(Under),
  'glass.scale': def(Scale),
  'glass.fade-half': def(FadeHalf, `${pack}. Reanimated fades the parent. UIKit turns the glass off only when the opacity of all parents together is about 0.01 or lower, so half is safe`),
  'glass.fade-out': def(FadeOut, `${pack}. Reanimated fades the parent. This package puts the effect on once, when the view is first visible (it waits for more than 0.02, PR 48994) and takes it off when the view leaves the window (PR 52000). Nothing in it looks again when a parent of glass that is already there reaches 0 and comes back (issue 50097), so this shows whether UIKit keeps the effect by itself`),
  'glass.fade-floor': def(FadeFloor, `${pack}. The parent never goes below 0.02, which is above the level at which UIKit drops the glass`),
  'glass.fade-effect': def(FadeEffect, `${pack}. glassEffectStyle goes to none and back with animate: true, so no opacity changes`),
  'glass.mount-faded': def(MountFaded, `${pack}. GlassView looks at the opacity of its parents every frame and puts the effect on once it is above 0.02 (PR 48994)`),
  'glass.remount': def(Remount, `${pack}. The neighbour has glass of its own, so React Native can hand its views on to the next glass (issues 51575 and 50097, PR 52000 clears the effect when the view leaves the window)`),
  'glass.screen': def(Carried),
  'glass.sheet': def(OwnSheet, `${pack}. The sheet is white at 35 %, so the backdrop stays visible through it`),
  'glass.scroll': def(Scroll, `${pack}. ScrollView with all 40 rows, scrolled by scrollTo on the UI thread. "after" is taken back at the top`),
  'glass.clip': def(Clip),
  'glass.merge': def(Merge, `UIGlassContainerEffect through GlassContainer of ${v('expo-glass-effect')}, spacing 40, moved by Reanimated`),
  'glass.morph': def(Morph, `${pack}: the width of the view is animated`),
  'glass.touch': def(Touch, `${pack}, and below it glassEffect of ${v('@expo/ui')}`),
  'glass.many': def(Many, `${pack}, one view per tile, without a GlassContainer`),
  'glass.dark': def(DarkGlass, `${pack}. The text is React Native’s in PlatformColor label`),
};
