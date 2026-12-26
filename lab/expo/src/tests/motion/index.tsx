import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, FadeOut, getStaticFeatureFlag, interpolateColor, LinearTransition, useAnimatedProps, useAnimatedReaction, useAnimatedStyle, useFrameCallback, useSharedValue, withDecay, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { ios, v, web } from '../../core/facts';
import { lazySkia } from '../../core/lazySkia';
import type { Defs } from '../../core/model';
import { generator } from '../../core/random';
import { tints } from '../../core/Rows';
import { sized } from '../../core/sized';
import { useScript, useT } from '../../core/T';
import { accent, Center, font, Txt, useColors } from '../../core/ui';
import { List } from './List';
import { orbits, type Orbit } from './orbit';
import { Spinner } from './Spinner';

/** `commit` adds a style that Reanimated can't set on the view itself, so the whole style goes through React Native's shadow tree. */
function Square({ o, commit }: { o: Orbit; commit: boolean }) {
  const { clock } = useT(), { x, y, r, speed, from } = o;
  const style = useAnimatedStyle(() => { const a = from + clock.value * speed; const transform = [{ translateX: x - 6 + Math.cos(a) * r }, { translateY: y - 6 + Math.sin(a) * r }]; return commit ? { transform, zIndex: 0 } : { transform }; });
  return <Animated.View style={[styles.square, { backgroundColor: o.color }, style]} />;
}
const Views = sized(function Views({ w, h }) {
  const [n, setN] = useState(100), [commit, setCommit] = useState(false);
  useScript(async (t) => {
    const all = async () => {
      for (const count of [100, 400, 1000, 2500]) {
        setN(count);
        await t.sleep(800);
        await t.play(2000, String(count));
        if (count === 1000) { await t.hold(1); await t.shot('1000'); }
      }
    };
    await all();
    if (!web) await t.second('commit', 'drawn', `The same with a style that has to go through the shadow tree of React Native, the way all styles go when IOS_SYNCHRONOUSLY_UPDATE_UI_PROPS is left off as ${rea} comes`, () => { setCommit(true); return all(); });
  });
  return <View style={{ flex: 1 }}>{orbits(n, w, h).map((o, i) => <Square key={`${n} ${i} ${commit}`} o={o} commit={commit} />)}</View>;
});

function Chaser({ i, tx, ty, still }: { i: number; tx: SharedValue<number>; ty: SharedValue<number>; still: SharedValue<boolean> }) {
  const x = useSharedValue(tx.value), y = useSharedValue(ty.value), a = i * 2.399963, far = 6 * Math.sqrt(i), dx = Math.cos(a) * far, dy = Math.sin(a) * far;
  const spring = { stiffness: 60 + i * 5, damping: 9 + (i % 7), mass: 1 };
  useAnimatedReaction(() => [tx.value, ty.value, still.value ? 1 : 0], ([gx, gy, stop]) => {
    if (stop) { cancelAnimation(x); cancelAnimation(y); return; }
    x.value = withSpring(gx + dx, spring); y.value = withSpring(gy + dy, spring);
  });
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value - 14 }, { translateY: y.value - 14 }] }));
  return <Animated.View style={[styles.circle, { backgroundColor: tints[i % 6] }, style]} />;
}
const Springs = sized(function Springs({ w, h }) {
  const { clock } = useT(), tx = useSharedValue(w / 2), ty = useSharedValue(h / 2), still = useSharedValue(false);
  const [spots] = useState(() => { const next = generator(); return Array.from({ length: 12 }, () => [50 + next() % Math.floor(w - 100), 50 + next() % Math.floor(h - 100)]); });
  useAnimatedReaction(() => Math.floor(clock.value / 0.4), (k, before) => {
    if (k === before) return;
    const [x, y] = spots[k % 12];
    tx.value = x; ty.value = y;
  });
  useScript(async (t) => {
    await t.sleep(300);
    await t.play(4000);
    clock.value = 4.5; await t.sleep(170); still.value = true;
    await t.shot('middle');
  });
  return <View style={{ flex: 1 }}>{Array.from({ length: 60 }, (_, i) => <Chaser key={i} i={i} tx={tx} ty={ty} still={still} />)}</View>;
});

const half = () => { 'worklet'; return 0.5; };
const sizes = (() => { const next = generator(); return Array.from({ length: 30 }, () => ({ width: 44 + (next() % 5) * 14, height: 44 + (next() % 3) * 14 })); })();
function Layout() {
  const [ids, setIds] = useState(() => sizes.map((_, i) => i)), [slow, setSlow] = useState(false);
  useScript(async (t) => {
    const next = generator();
    const shuffle = (list: number[]) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = next() % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    await t.sleep(300);
    const run = t.play(4 * 900 + 300);
    await t.sleep(300);
    let now = sizes.map((_, i) => i);
    for (let i = 0; i < 4; i++) { now = shuffle(now).slice(1); setIds(now); await t.sleep(900); }
    await run;
    setSlow(true); await t.rest();
    setIds(shuffle(now).slice(1));
    await t.sleep(web ? 1900 : 500);
    await t.shot('middle');
    await t.sleep(web ? 2400 : 100);
  });
  const layout = slow ? (web ? LinearTransition.duration(4000) : LinearTransition.duration(4000).easing(half)) : LinearTransition.springify().dampingRatio(0.8);
  return (
    <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 16, alignContent: 'flex-start' }}>
      {ids.map((id) => <Animated.View key={id} layout={layout} exiting={FadeOut.duration(250)} style={{ ...sizes[id], borderRadius: 12, backgroundColor: tints[id % 6], alignItems: 'center', justifyContent: 'center' }}><Txt bold color="#FFFFFF">{id + 1}</Txt></Animated.View>)}
    </View>
  );
}

const Combine = sized(function Combine({ w, h }) {
  const { clock } = useT(), x = useSharedValue(0), y = useSharedValue(0), turn = useSharedValue(0), size = useSharedValue(1), hue = useSharedValue(0), round = useSharedValue(24), still = useSharedValue(false);
  const [aims] = useState(() => { const next = generator(), part = () => (next() % 1000) / 1000; return Array.from({ length: 12 }, () => ({ x: (part() - 0.5) * (w - 220), y: (part() - 0.5) * (h - 260), turn: (part() - 0.5) * 240, size: 0.6 + part() * 0.8, hue: next() % 4, round: part() * 80 })); });
  useAnimatedReaction(() => (still.value ? -1 : Math.floor(clock.value / 0.5)), (k, before) => {
    if (k === before) return;
    if (k < 0) { for (const s of [x, y, turn, size, hue, round]) cancelAnimation(s); return; }
    const to = aims[k % 12];
    x.value = withSpring(to.x, { stiffness: 90, damping: 12 });
    y.value = withSpring(to.y, { stiffness: 140, damping: 11 });
    turn.value = withSpring(to.turn, { stiffness: 60, damping: 8 });
    size.value = withSpring(to.size, { stiffness: 200, damping: 10 });
    hue.value = withSpring(to.hue, { stiffness: 80, damping: 20 });
    round.value = withSpring(to.round, { stiffness: 120, damping: 14 });
  });
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { rotate: `${turn.value}deg` }, { scale: size.value }],
    backgroundColor: interpolateColor(hue.value, [0, 1, 2, 3], ['#FF5A2A', '#1B8CF8', '#7BA814', '#5B3DF5']), borderRadius: Math.max(0, round.value),
  }));
  useScript(async (t) => {
    await t.sleep(300);
    await t.play(4000);
    clock.value = 4.6; await t.sleep(180); still.value = true;
    await t.shot('middle');
  });
  return <Center><Animated.View style={[{ width: 180, height: 180, alignItems: 'center', justifyContent: 'center' }, style]}><Txt size={24} bold color="#FFFFFF">Card</Txt></Animated.View></Center>;
});

function Busy() {
  useScript(async (t) => {
    await t.sleep(300);
    const run = t.play(4000);
    const timer = setInterval(() => { const end = performance.now() + 30; while (performance.now() < end); }, 100);
    await run.finally(() => clearInterval(timer));
  });
  return <Spinner>The code is busy for 30 of every 100 ms.</Spinner>;
}

const Field = Animated.createAnimatedComponent(TextInput);
Animated.addWhitelistedNativeProps({ text: true });
function Count({ i }: { i: number }) {
  const { clock } = useT(), c = useColors();
  const props = useAnimatedProps(() => { const text = String(Math.floor(clock.value * (900 + i * 7)) + i); return { text, defaultValue: text } as object; });
  return <Field editable={false} underlineColorAndroid="transparent" animatedProps={props} style={[{ width: '12.5%', height: 22, padding: 0, borderWidth: 0, fontSize: 13, textAlign: 'center', color: c.ink, fontVariant: ['tabular-nums'], backgroundColor: 'transparent' }, font]} />;
}
const Digits = lazySkia('Digits');
const inputs = `The text of 200 TextInputs set by useAnimatedProps of ${v('react-native-reanimated')}, the usual way to change a text without React. Each frame lays them all out again`;
function Texts() {
  const [drawn, setDrawn] = useState(!web);
  useScript(async (t) => {
    const all = async () => { await t.sleep(700); await t.play(3000); await t.hold(1.5); await t.shot('middle'); };
    await all();
    if (!web) await t.second('textinput', 'drawn', inputs, () => { setDrawn(false); return all(); });
  });
  if (drawn) return <Digits />;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', padding: 8, pointerEvents: 'none' }}>{Array.from({ length: 200 }, (_, i) => <Count key={i} i={i} />)}</View>;
}

/** In a browser the first frame callback after an event comes before the picture is painted, on the phone after it. */
const SHOWN = web ? 2 : 1;
function Finger() {
  const t = useT(), x = useSharedValue(0), y = useSharedValue(0), down = useSharedValue(false), touched = useSharedValue(0), ticks = useSharedValue(0), pointer = useSharedValue(0), lags = useSharedValue<number[]>([]), gaps = useSharedValue<number[]>([]);
  const [said, setSaid] = useState('Drag the card and throw it.');
  const over = (lag: number[], gap: number[]) => {
    if (lag.length < 10) { setSaid('Drag it for a little longer.'); return; }
    lag.forEach((ms) => t.sample('lag_ms', ms));
    t.frames.all = gap;
    setSaid('Thank you.');
    t.finish('pass');
  };
  useFrameCallback(({ timeSincePreviousFrame: dt }) => {
    if (touched.value && ++ticks.value === SHOWN) { lags.value.push(performance.now() - touched.value); touched.value = 0; }
    if (down.value && dt) gaps.value.push(dt);
  });
  const pan = Gesture.Pan()
    .onBegin(() => { cancelAnimation(x); cancelAnimation(y); down.value = true; })
    .onChange((e) => { x.value += e.changeX; y.value += e.changeY; if (!touched.value) { ticks.value = 0; touched.value = pointer.value || performance.now(); } })
    .onEnd((e) => {
      x.value = withDecay({ velocity: e.velocityX, clamp: [-120, 120], rubberBandEffect: true });
      y.value = withDecay({ velocity: e.velocityY, clamp: [-200, 200], rubberBandEffect: true });
      down.value = false;
      scheduleOnRN(over, lags.value.slice(), gaps.value.slice());
    });
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: withSpring(down.value ? 1.06 : 1) }] }));
  useEffect(() => {
    t.note(web ? 'From the time stamp of the pointer event to the frame after the one that moved the card' : 'From the call of the gesture handler to the next beat of the display. The way from the glass to the app and from the app to the glass is not in it');
    if (!web) return;
    const hear = (e: PointerEvent) => { if (!touched.value) pointer.value = e.timeStamp; };
    window.addEventListener('pointermove', hear, true);
    return () => window.removeEventListener('pointermove', hear, true);
  }, [t, touched, pointer]);
  return (
    <Center>
      <Txt dim>{said}</Txt>
      <GestureDetector gesture={pan}><Animated.View style={[{ width: 160, height: 200, borderRadius: 28, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }, style]}><Txt bold color="#FFFFFF">Throw me</Txt></Animated.View></GestureDetector>
    </Center>
  );
}

const styles = StyleSheet.create({
  square: { position: 'absolute', left: 0, top: 0, width: 12, height: 12, borderRadius: 3 },
  circle: { position: 'absolute', left: 0, top: 0, width: 28, height: 28, borderRadius: 14 },
});

const rea = v('react-native-reanimated'), skia = v('@shopify/react-native-skia');
/** Read from the build itself, since a flag in package.json counts only when Reanimated is built from source. */
const direct = !web && getStaticFeatureFlag(ios ? 'IOS_SYNCHRONOUSLY_UPDATE_UI_PROPS' : 'ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS');
const drawn = web ? 'WebAssembly and WebGL' : 'Metal, driven from the UI thread';
export const motion: Defs = {
  'motion.views': { how: 'drawn', Page: Views, notes: `Animated.View with one useAnimatedStyle each, ${rea}${web ? '' : `. Its build flag IOS_SYNCHRONOUSLY_UPDATE_UI_PROPS is ${direct ? 'on, as its guide advises for many animations at once: transforms, opacity and colors go straight to the views' : 'off'}`}` },
  'motion.canvas': { how: 'library', Page: lazySkia('Canvas'), notes: `One Atlas of ${skia}: ${drawn}` },
  'motion.springs': { how: 'drawn', Page: Springs, notes: `withSpring of ${rea} on 60 Animated.Views. The last jump was stopped after 0.17 s for the picture` },
  'motion.list': { how: 'library', Page: List, notes: `${v('@shopify/flash-list')}, scrolled on the UI thread with scrollTo of ${rea}. A frame is blank when a row in sight was not yet committed by React. A committed row can still be a moment later on the screen` },
  'motion.layout': { how: 'drawn', Page: Layout, notes: `LinearTransition and FadeOut of ${rea}.${web ? ' For the picture one more shuffle runs over 4 s; it can’t be held in a browser' : ' For the picture one more shuffle is held half way by its easing'}` },
  'motion.merge': { how: 'library', Page: lazySkia('Merge'), notes: `Blur and a color matrix over five circles in ${skia}: ${drawn}` },
  'motion.combine': { how: 'drawn', Page: Combine, notes: `Six withSpring values of ${rea} on one Animated.View. The last change was stopped after 0.18 s for the picture` },
  'motion.path': { how: 'library', Page: lazySkia('Morph'), notes: `A path with 200 points built anew for every frame in ${skia}: ${drawn}` },
  'motion.busy': { how: 'drawn', Page: Busy, notes: `The square is moved by ${rea}${web ? ', which in a browser runs on the only thread there is' : ' on the UI thread, the work runs on the JavaScript thread: frames_js shows that thread'}` },
  'motion.text': { how: web ? 'drawn' : 'library', Page: Texts, notes: web ? inputs : `One picture of ${skia}, written anew in a worklet for every frame: ${drawn}` },
  'motion.gesture': { how: 'drawn', Page: Finger, notes: `${v('react-native-gesture-handler')} and ${rea}` },
};
