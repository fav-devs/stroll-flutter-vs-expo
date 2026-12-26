import { Image } from 'expo-image';
import { Link, router, type LinkProps } from 'expo-router';
import { useEffect, useState, type Ref } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedStyle, useFrameCallback, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { screens, useArrival } from '../core/bus';
import { ios, iosVersion, v, web } from '../core/facts';
import type { Defs } from '../core/model';
import { sized, type Size } from '../core/sized';
import { useScript } from '../core/T';
import { tiles } from '../core/tiles';
import { css, Txt, useColors } from '../core/ui';
import { within } from '../core/wait';
import { leave } from './ui/shared';

const Picture = Animated.createAnimatedComponent(Image);
const spring = { duration: 550, dampingRatio: 0.86 };
interface Box { x: number; y: number; width: number; height: number }

const cell = (i: number, w: number): Box => { const s = (w - 64) / 3; return { x: 20 + (i % 3) * (s + 12), y: 20 + Math.floor(i / 3) * (s + 12), width: s, height: s }; };

/** The grid, the page over it, and one picture that belongs to both. `p` goes from 0, the tile, to 1, the header. */
function Scene({ w, h, p }: Size & { p: SharedValue<number> }) {
  const c = useColors(), from = cell(4, w), high = Math.min(w * 0.9, h * 0.6);
  const hero = useAnimatedStyle(() => {
    const k = p.value;
    return { left: from.x * (1 - k), top: from.y * (1 - k), width: from.width + (w - from.width) * k, height: from.height + (high - from.height) * k, borderRadius: Math.max(0, 16 * (1 - k)) };
  });
  const page = useAnimatedStyle(() => ({ opacity: p.value }));
  return (
    <View style={{ flex: 1 }}>
      {tiles.map((t, i) => { const b = cell(i, w); return i === 4 ? null : <Image key={i} source={t} style={{ position: 'absolute', left: b.x, top: b.y, width: b.width, height: b.height, borderRadius: 16 }} />; })}
      <Animated.View style={[css.fill, { backgroundColor: c.page, paddingTop: high + 20, paddingHorizontal: 20, gap: 8 }, page]} pointerEvents="none">
        <Txt size={28} bold>Picture 5</Txt>
        <Txt dim>The same view that was a tile in the grid is now the header of this page.</Txt>
      </Animated.View>
      <Picture source={tiles[4]} style={[{ position: 'absolute' }, hero]} />
    </View>
  );
}

const Hero = sized(function Hero({ w, h }) {
  const p = useSharedValue(0);
  useScript(async (t) => {
    await t.shot('start');
    const run = t.play(3 * 1500 + 300);
    await t.sleep(300);
    for (let i = 0; i < 3; i++) {
      p.value = withSpring(1, spring); await t.sleep(750);
      p.value = withSpring(0, spring); await t.sleep(750);
    }
    await run;
    p.value = 0.45; await t.shot('middle');
    p.value = 1; await t.shot('end');
    p.value = 0;
  });
  return <Scene w={w} h={h} p={p} />;
});

const Interrupt = sized(function Interrupt({ w, h }) {
  const p = useSharedValue(0), going = useSharedValue(false), turned = useSharedValue(0);
  const last = useSharedValue(-1), speed = useSharedValue(0), moving = useSharedValue(0), jump = useSharedValue(0);
  const from = cell(4, w), high = Math.min(w * 0.9, h * 0.6);
  const dx = w / 2 - from.x - from.width / 2, dy = high / 2 - from.y - from.height / 2, way = Math.hypot(dx, dy);
  useAnimatedReaction(() => going.value && p.value >= 0.4, (now) => {
    if (!now) return;
    going.value = false; turned.value += 1;
    p.value = withSpring(0, spring);
  });
  useFrameCallback(({ timeSincePreviousFrame: dt }) => {
    const at = p.value * way;
    if (last.value !== -1 && dt) {
      const step = Math.abs(at - last.value);
      if (step > 0.01) moving.value += 1;
      if (moving.value > 1) jump.value = Math.max(jump.value, step - speed.value * dt);
      speed.value = step / dt;
    }
    last.value = at;
  });
  useScript(async (t) => {
    await t.sleep(300);
    const run = t.play(5 * 1100 + 300);
    await t.sleep(300);
    for (let i = 0; i < 5; i++) {
      jump.value = 0; moving.value = 0; speed.value = 0;
      await t.sleep(40);
      going.value = true;
      p.value = withSpring(1, spring);
      await t.sleep(1060);
      t.sample('jump_pt', jump.value);
    }
    await run;
    if (turned.value !== 5) throw new Error(`the transition was turned ${turned.value} times, not 5`);
  });
  return <Scene w={w} h={h} p={p} />;
});

/** Squares stay squares, so a transform is enough and nothing has to be laid out again. */
function Flyer({ i, w, p }: { i: number; w: number; p: SharedValue<number> }) {
  const a = cell(i, w), b = { x: i % 2 ? w - 68 : 20, y: 16 + i * 46, s: 40 };
  const style = useAnimatedStyle(() => {
    const k = p.value, s = 1 + (b.s / a.width - 1) * k;
    return { transform: [{ translateX: a.x + (b.x - a.x) * k }, { translateY: a.y + (b.y - a.y) * k }, { scale: s }], borderRadius: Math.max(0, 16 + 4 * k) / s };
  });
  return <Picture source={tiles[i]} style={[{ position: 'absolute', left: 0, top: 0, width: a.width, height: a.width, transformOrigin: 'top left' }, style]} />;
}
const Many = sized(function Many({ w }) {
  const p = useSharedValue(0);
  useScript(async (t) => {
    await t.sleep(300);
    const run = t.play(3 * 1500 + 300);
    await t.sleep(300);
    for (let i = 0; i < 3; i++) {
      p.value = withSpring(1, spring); await t.sleep(750);
      p.value = withSpring(0, spring); await t.sleep(750);
    }
    await run;
    p.value = withTiming(0.5, { duration: 100 }); await t.sleep(150); await t.shot('middle');
    p.value = 0;
  });
  return <View style={{ flex: 1 }}>{tiles.map((_, i) => <Flyer key={i} i={i} w={w} p={p} />)}</View>;
});

/** What the page before waits for. */
const here: { again?: () => void } = {};
const backAgain = () => here.again?.();
/** Resolves when the system says that a screen has arrived. A browser has no such moment. */
const arrival = (what: string, wait: (done: () => void) => void) => (web ? new Promise<void>((done) => setTimeout(done, 500)) : within(4000, new Promise<void>(wait), what));

const Push = sized(function Push({ w }) {
  useArrival(backAgain);
  useScript(async (t) => {
    await t.sleep(300);
    const run = t.play(5 * 1500);
    let took = 0;
    for (let i = 0; i < 5; i++) {
      const start = performance.now();
      const there = arrival('the push', (done) => { screens.there = done; }); router.push('/x/next'); await there;
      const back = arrival('going back', (done) => { here.again = done; }); router.back(); await back;
      took += performance.now() - start;
    }
    await t.sleep(Math.max(0, 5 * 1500 - took));
    await run;
    screens.there = undefined; here.again = undefined;
    router.push('/x/next');
    await t.sleep(60);
    await t.shot('middle', 'window', true);
    await t.sleep(900);
    router.back();
    await t.sleep(800);
  });
  return <View style={{ flex: 1 }}>{tiles.map((t, i) => { const b = cell(i, w); return <Image key={i} source={t} style={{ position: 'absolute', left: b.x, top: b.y, width: b.width, height: b.height, borderRadius: 16 }} />; })}</View>;
});

type Press = NonNullable<LinkProps['onPress']>;
/** The link hands its press on to its child, which passes it to the script. */
function Tile({ take, onPress, ref, ...rest }: { take: (press: () => void) => void; onPress?: Press; ref?: Ref<React.ComponentRef<typeof Pressable>> }) {
  useEffect(() => {
    take(() => onPress?.({ preventDefault() {}, isDefaultPrevented: () => false, defaultPrevented: false } as unknown as Parameters<Press>[0]));
  }, [take, onPress]);
  return <Pressable ref={ref} {...rest} onPress={onPress} style={{ width: 140, height: 140 }}><Image source={tiles[4]} style={{ width: 140, height: 140, borderRadius: 24 }} /></Pressable>;
}
function Zoom() {
  const [hand] = useState<{ press?: () => void }>(() => ({}));
  const [take] = useState(() => (press: () => void) => { hand.press = press; });
  useScript(async (t) => {
    if (!hand.press) throw new Error('the link has no press');
    await t.sleep(300);
    const run = t.play(3000);
    const ready = new Promise<void>((done) => { screens.ready = done; });
    hand.press();
    const middle = t.shot('middle', 'window', true);
    await within(5000, ready, 'the screen');
    screens.ready = undefined;
    await middle;
    await run;
    await t.shot('end', 'window');
    await leave(t);
  });
  return (
    <View style={[css.center, { justifyContent: 'flex-end', alignItems: 'flex-start' }]}>
      <Link href="/x/zoom" asChild><Link.AppleZoom><Tile take={take} /></Link.AppleZoom></Link>
    </View>
  );
}

const overlay = `One view moved by ${v('react-native-reanimated')} between two measured places. Reanimated's own shared transitions are experimental and switched off by a build flag (ENABLE_SHARED_ELEMENT_TRANSITIONS) in this version`;
const system = `UINavigationController through ${v('react-native-screens')} and ${v('expo-router')}`;

export const share: Defs = {
  'share.hero': { how: 'drawn', Page: Hero, notes: `${overlay}. The size itself is animated, so the picture is cropped, not stretched` },
  'share.zoom': {
    how: 'system', Page: Zoom,
    notes: `preferredTransition zoom of UIKit through Link.AppleZoom of ${v('expo-router')}. The system owns this motion, so it can't be held still: "middle" is asked for at the press. A camera that needs longer than the half second of the motion shows the end`,
    unsupported: !ios ? 'the zoom transition is part of UIKit from iOS 18' : iosVersion < 18 ? `the zoom transition needs iOS 18, this is ${iosVersion}` : undefined,
  },
  'share.push': {
    how: web ? 'none' : 'system', Page: Push,
    notes: web ? `${v('expo-router')} changes screens in a browser without any motion, so the frames only show the cost of changing` : `${system}. The system owns this motion, so it can't be held still: "middle" is asked for right after the push. A camera that needs longer than the half second of the motion shows the end`,
  },
  'share.many': { how: 'drawn', Page: Many, notes: `${overlay}. The squares are moved and scaled by transform` },
  'share.interrupt': { how: 'drawn', Page: Interrupt, notes: `${overlay}. withSpring takes over place and speed when it is sent back. jump_pt is the largest of (step of the centre) - (speed in the frame before) x (time of this frame), without the first moving frame` },
};
