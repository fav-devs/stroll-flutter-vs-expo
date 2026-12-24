import { LinearGradient } from 'expo-linear-gradient';
import { memo, ReactNode, useEffect, useState } from 'react';
import { Platform, Pressable, View, ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, interpolateColor, makeMutable, SharedValue, useAnimatedProps, useAnimatedReaction, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { APath, book, Ico, Picture, Sticker } from './art';
import { usePins } from './pages';
import { dragEnd, dragged, dragStart, fill, grey, ink, Posed, Round, T, Tap, watch } from './ui';
import {
  b, Badge, badgePose, badges, c, c01, CALLUM, chatTop, closeChat, closeSheet, cycleMode, g, goTab, inputY, lerp, mix, Msg, NONE, openChat, openKeys, openSheet, people, pick, pose, press, primary,
  secondary, send, sheetTop, shuffle, snapBadge, suggest, suggestions, tapBadge, useStore, wrap, zoom,
} from './world';

const abs = (left: number, top: number, rest: ViewStyle = {}): ViewStyle => ({ position: 'absolute', left, top, ...rest });
type N = SharedValue<number>;

/** Smoothed speed of a value, in units per second. */
const useSpeed = (v: N, out: N) => {
  const t = useSharedValue(0);
  useAnimatedReaction(() => v.value, (now, was) => {
    const at = performance.now(), dt = Math.max(0.004, (at - t.value) / 1000);
    t.value = at;
    out.value = now === was || was === null ? 0 : out.value * 0.8 + 0.2 * Math.max(-9, Math.min(9, (now - was) / dt));
  });
};
/** Grab handle that bends in the direction it is being thrown. */
const Handle = ({ bend }: { bend: () => number }) => {
  const live = watch(bend), p = useAnimatedProps(() => { void live; const k = Math.max(-7, Math.min(7, bend() * -1.6)) / 2; return { d: `M3 ${6 - k}L19 ${6 + k}L35 ${6 - k}` }; });
  return <Svg width={38} height={12}><APath animatedProps={p} fill="none" stroke="#D0D0D6" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
};

/** Front and back of a badge; whichever faces us is shown. */
export const TwoSided = ({ info, shiny, turn }: { info: Badge; shiny?: boolean; turn: () => number }) => {
  const live = watch(turn);
  const front = useAnimatedStyle(() => { void live; return { opacity: Math.cos(turn()) < -0.02 ? 0 : 1 }; });
  const rear = useAnimatedStyle(() => { void live; return { opacity: Math.cos(turn()) < -0.02 ? 1 : 0 }; });
  return (
    <>
      <Animated.View style={[fill, front]}><Sticker art={book.badges[info.id]} shiny={shiny} /></Animated.View>
      <Animated.View pointerEvents="none" style={[fill, { transform: [{ scaleX: -1 }] }, rear]}><BadgeBack info={info} /></Animated.View>
    </>
  );
};
const BadgeBack = memo(({ info }: { info: Badge }) => {
  const parts = (info.date ?? '').split(' with ');
  return (
    // laid out on a 200pt square, then fitted to the badge's 214
    <View style={{ width: 200, height: 200, transform: [{ scale: 1.07 }], transformOrigin: '0% 0%' }}>
      <Sticker art={book.badgeBack} />
      <View style={abs(50, 22, { width: 100, height: 100 })}><Sticker art={book.heads[(parts[1] ?? 'you').toLowerCase()]} /></View>
      <View style={abs(41, 117, { right: 41, height: 40, borderRadius: 5, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' })}>
        <T size={15} w={7} ls={-0.4}>{parts[1] ? `with ${parts[1]}` : 'on your own'}</T><T size={11} c={grey}>{parts[0]}</T>
      </View>
    </View>
  );
});

// ───────── badge sheet
const speed = makeMutable(0);
/** How far the closed strip is pushed off screen when we're on another tab. */
const hid = () => { 'worklet'; return (1 - Math.max(c01(g.w[1].value), c01(b.s.value))) * 260; };
const top = () => { 'worklet'; return sheetTop(b.s.value, b.H.value) + hid(); };

const BadgeActor = memo(({ i }: { i: number }) => {
  const info = badges[i], hot = useStore((s) => s.sheet && s.badge === i) && !!info.date;
  return (
    <Posed base={214} z at={() => { 'worklet'; const p = badgePose(b, i), k = c01(b.s.value); return { ...p, y: p.y + hid() * (1 - k), op: c01(g.w[1].value) + k > 0.02 ? p.op : 0 }; }}>
      <Tap name={`Badge ${info.title}`} on={() => tapBadge(i)} scale={1} style={{ flex: 1 }}>
        {hot ? <TwoSided info={info} shiny turn={() => { 'worklet'; return b.spin.value; }} /> : <Sticker art={book.badges[info.id]} />}
      </Tap>
    </Posed>
  );
});
const Detail = memo(({ i, H }: { i: number; H: number }) => {
  const q = badges[i];
  const st = useAnimatedStyle(() => {
    const d = wrap(i - b.bf.value), det = c01((b.s.value - 0.55) / 0.45) * c01(b.det.value) * c01(1 - 2.3 * Math.abs(d));
    return { opacity: det, transform: [{ translateX: d * 210 }, { translateY: sheetTop(b.s.value, b.H.value) - 108 + (1 - b.det.value) * 34 }] };
  });
  const bar = useAnimatedStyle(() => ({ transform: [{ translateX: -192 + Math.max(7, 192 * q.p * c01(1 - Math.abs(wrap(i - b.bf.value)) * 1.4)) }] }));
  return (
    <Animated.View pointerEvents="none" style={[abs(0, 518 + (H - 874) * 0.35, { width: 402, alignItems: 'center' }), st]}>
      <T size={34} w={8} ls={-1.5}>{q.title}</T>
      <T size={16.5} w={4} c={grey} ls={-0.1} style={{ marginTop: 7, marginBottom: 14 }}>{q.sub}</T>
      {q.date ? <T size={16} ls={-0.2}>{q.date}</T> : (
        <>
          <View style={{ width: 192, height: 7, borderRadius: 4, backgroundColor: '#ECECF0', overflow: 'hidden', marginBottom: 12 }}><Animated.View style={[{ width: 192, height: 7, borderRadius: 4, backgroundColor: book.badges[q.id].accent }, bar]} /></View>
          <T size={15.5} ls={-0.2}>{q.note}</T>
        </>
      )}
    </Animated.View>
  );
});

/** The layout button: nine dots that rearrange into ring / grid / arc. */
const seq = Array.from({ length: 9 }, (_, i) => i);
const SETS = [
  seq.map((i) => [11 + 8.5 * Math.sin(i * 0.698), 11 + 6.3 * Math.cos(i * 0.698), 1 + 1.5 * Math.max(0, Math.cos(i * 0.698))]),
  seq.map((i) => [4.5 + 6.5 * (i % 3), 4 + 6.2 * Math.floor(i / 3) + (i % 3 === 1 ? 3 : 0), 1.8]),
  [[11, 6, 3.4], [5, 11, 2.2], [17, 11, 2.2], [2.5, 16.5, 1.4], [19.5, 16.5, 1.4], [11, 6, 3], [11, 6, 3], [5, 11, 2], [17, 11, 2]],
];
const ACircle = Animated.createAnimatedComponent(Circle);
const ModeDot = ({ i, mode, t }: { i: number; mode: number; t: N }) => {
  const from = SETS[(mode + 2) % 3][i], to = SETS[mode][i];
  const p = useAnimatedProps(() => ({ cx: lerp(from[0], to[0], t.value), cy: lerp(from[1], to[1], t.value), r: Math.max(0, lerp(from[2], to[2], t.value)) }));
  return <ACircle animatedProps={p} fill={ink} />;
};
const ModeDots = () => {
  const mode = useStore((s) => s.mode), t = useSharedValue(1);
  useEffect(() => { t.value = 0; t.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.back(1.7)) }); }, [mode, t]);
  return <Svg width={22} height={22}>{seq.map((i) => <ModeDot key={i} i={i} mode={mode} t={t} />)}</Svg>;
};

const PALS = [5, 4, 0, 3, 1, 7, 6];
const Pal = ({ i, n, H }: { i: number; n: number; H: number }) => {
  const spot = (p: number) => { 'worklet'; return pose(201 + (n - 3) * 48.5 * p, 811 + H - 874, 52 * c01(p * 1.5), { op: c01(p * 2 - 0.2), rz: (1 - p) * (n - 3) * 0.3 }); };
  return (
    <Posed base={80} at={() => { 'worklet'; return spot(pick.value); }}>
      <Tap name={`Send to ${people[i].name}`} scale={1.35} on={() => openChat(i, spot(pick.value), true)} style={{ flex: 1 }}><Sticker art={book.heads[people[i].id]} /></Tap>
    </Posed>
  );
};
const Buttons = ({ H }: { H: number }) => {
  const info = useStore((s) => badges[s.badge]), off = useStore((s) => s.worn) === info.id, picking = useStore((s) => s.picking), [seen, see] = useState(false);
  if (picking && !seen) see(true);
  const got = !!info.date, label = got ? (off ? 'Take it off' : 'Wear it') : 'Find someone', second = got ? 'Show a friend' : 'How far';
  const rise = (k: number) => { 'worklet'; const t = b.s.value; return { opacity: c01((t - 0.3) / 0.4) * c01(b.det.value), transform: [{ translateY: k * ((1 - c01(t)) * 60 + (1 - b.det.value) * 34) }] }; };
  const live = watch(rise), one = useAnimatedStyle(() => { void live; return rise(1); }), two = useAnimatedStyle(() => { void live; return rise(1.4); }), text = useAnimatedStyle(() => ({ opacity: c01(1 - pick.value * 2.5) }));
  const usable = useStore((s) => s.sheet && s.mode !== 1);
  const bar: ViewStyle = { flex: 1, borderRadius: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 };
  return (
    <>
      <Animated.View pointerEvents={usable ? 'box-none' : 'none'} style={[abs(29, 717 + H - 874, { right: 29, height: 56 }), one]}>
        <Tap name={label} on={primary} scale={0.97} style={{ flex: 1 }}><View style={[bar, { backgroundColor: ink }]}><View style={{ transform: [{ rotate: off ? '-0.3rad' : '0rad' }] }}><Ico name={got ? 'hat' : 'pin'} size={21} color="#fff" /></View><T size={16.5} w={6} c="#fff" ls={-0.2}>{label}</T></View></Tap>
      </Animated.View>
      <Animated.View pointerEvents={usable ? 'box-none' : 'none'} style={[abs(29, 784 + H - 874, { right: 29, height: 55 }), two]}>
        <Tap name={second} on={secondary} scale={0.97} style={{ flex: 1 }}><View style={{ flex: 1, borderRadius: 28, backgroundColor: '#EFEFF2' }}><Animated.View style={[bar, text]}><Ico name={got ? 'friend' : 'ring'} size={22} /><T size={16.5} w={6} ls={-0.2}>{second}</T></Animated.View></View></Tap>
      </Animated.View>
      {seen && <View pointerEvents={picking ? 'box-none' : 'none'} style={fill}>{PALS.map((i, n) => <Pal key={i} i={i} n={n} H={H} />)}</View>}
    </>
  );
};

const Title = memo(() => {
  const name = useAnimatedStyle(() => { const k = c01(b.s.value); return { transform: [{ translateX: lerp(33, 117, k) }, { translateY: top() + lerp(20, 23, k) + speed.value * 1.2 }, { scale: lerp(18.5 / 22, 1, k) }] }; });
  const count = useAnimatedStyle(() => { const k = c01(b.s.value); return { transform: [{ translateX: lerp(327, 118, k * k * (3 - 2 * k)) }, { translateY: top() + lerp(22, 49, k) + speed.value * 2.2 }] }; });
  const live = watch(top), grab = useAnimatedStyle(() => { void live; return { transform: [{ translateX: 182 }, { translateY: top() + 6 }] }; });
  const tools = useAnimatedStyle(() => ({ opacity: c01(c01(b.s.value) * 2 - 1), transform: [{ translateY: top() + 21 }] }));
  const open = useStore((s) => s.sheet);
  return (
    <>
      <Animated.View pointerEvents="none" style={[abs(0, 0), grab]}><Handle bend={() => { 'worklet'; return speed.value; }} /></Animated.View>
      <Animated.View pointerEvents="none" style={[abs(0, 0, { transformOrigin: '0% 0%' }), name]}><T size={22} w={7} ls={-0.6}>Badges</T></Animated.View>
      <Animated.View pointerEvents="none" style={[abs(0, 0), count]}><T size={15.5} w={4} c={grey}>4 of 9</T></Animated.View>
      <Animated.View pointerEvents={open ? 'box-none' : 'none'} style={[{ position: 'absolute', right: 21, top: 0, flexDirection: 'row', gap: 8 }, tools]}>
        <Round icon="" name="Change layout" on={cycleMode}><ModeDots /></Round><Round icon="down" name="Close badges" on={() => closeSheet()} />
      </Animated.View>
    </>
  );
});

export const BadgeSheet = memo(({ H }: { H: number }) => {
  const axis = useSharedValue(0), // 1 sideways, 2 up/down, 3 exploring the honeycomb
    on = useStore((s) => s.tab === 1 || s.sheet);
  useSpeed(b.s, speed);
  // e.x is already in design points on native; the web build reports screen pixels.
  const touch = (x: number, y: number) => {
    'worklet';
    if (b.mode.value !== 1 || b.s.value < 0.9) return false;
    const k = Platform.OS === 'web' ? zoom.value : 1;
    if (y / k < top() + 80) return false;
    b.tx.value = x / k; b.ty.value = y / k - (sheetTop(b.s.value, b.H.value) - 108);
    if (b.touch.value === 0) b.touch.value = withSpring(1, { stiffness: 160, damping: 18, mass: 1 });
    return true;
  };
  // One ancestor pan, so drags work over badges and buttons alike.
  const pan = usePanGesture({
    minDistance: 6,
    onBegin: (e) => { 'worklet'; b.touch.value = 0; axis.value = touch(e.x, e.y) ? 3 : 0; },
    onActivate: () => { 'worklet'; scheduleOnRN(dragStart); },
    onUpdate: (e) => {
      'worklet';
      const dx = e.changeX / zoom.value, dy = e.changeY / zoom.value;
      touch(e.x, e.y);
      // translation restarts from zero on activation, so wait for the first real move
      if (!axis.value && (e.translationX || e.translationY)) {
        axis.value = Math.abs(e.translationX) > Math.abs(e.translationY) ? 1 : 2;
        if (axis.value === 2 && b.s.value < 0.02) b.bf.value = b.badge.value;
      }
      if (axis.value === 2) b.s.value = Math.min(1.04, Math.max(-0.03, b.s.value - dy / (529 + b.H.value - 874)));
      else if (axis.value === 1 && b.s.value < 0.5) b.strip.value = Math.min(330, Math.max(-30, b.strip.value - dx));
      else if (axis.value === 1 && b.mode.value !== 1) b.bf.value -= dx / (b.mode.value === 0 ? 118 : 132);
    },
    onDeactivate: (e) => {
      'worklet';
      const vx = e.velocityX / zoom.value, v = -e.velocityY / zoom.value / 529;
      if (!axis.value || axis.value === 3) return;
      if (axis.value === 2) { if (b.s.value + v * 0.18 > 0.5) scheduleOnRN(openSheet, undefined, v); else scheduleOnRN(closeSheet, v); }
      else if (b.s.value < 0.5) b.strip.value = withSpring(Math.min(303, Math.max(0, b.strip.value - vx * 0.2)), { stiffness: 90, damping: 17, mass: 1, velocity: -vx });
      else if (b.mode.value !== 1) scheduleOnRN(snapBadge, -vx / 125);
    },
    onFinalize: () => { 'worklet'; b.touch.value = withSpring(0, { stiffness: 160, damping: 18, mass: 1 }); scheduleOnRN(dragEnd); },
  });
  const card = useAnimatedStyle(() => {
    const k = c01(b.s.value), l = lerp(10, 0, k);
    return { left: l, right: l, height: lerp(133, b.H.value - 68, b.s.value), borderRadius: lerp(38, 42, k), transform: [{ translateY: top() }] };
  });
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} pointerEvents={on ? 'box-none' : 'none'} style={fill}>
        <Animated.View style={[abs(0, 0, { backgroundColor: '#FDFDFE' }), card]}><Pressable accessibilityLabel="Badges" style={fill} onPress={() => { if (b.s.value < 0.5 && !dragged()) openSheet(); }} /></Animated.View>
        <Title />
        <View pointerEvents="box-none" style={[fill, { zIndex: 0 }]}>{badges.map((_, i) => <BadgeActor key={i} i={i} />)}</View>
        {badges.map((_, i) => <Detail key={i} i={i} H={H} />)}
        <Buttons H={H} />
      </View>
    </GestureDetector>
  );
});

// ───────── chat
const Caret = () => {
  const t = useSharedValue(0);
  useEffect(() => { t.value = withRepeat(withTiming(1, { duration: 1050, easing: Easing.linear }), -1); }, [t]);
  const st = useAnimatedStyle(() => ({ opacity: t.value < 0.55 && c.kb.value > 0.5 ? 1 : 0 }));
  return <Animated.View style={[{ width: 2, height: 21, marginHorizontal: 1, backgroundColor: '#1B8CF8' }, st]} />;
};
const TypeDot = ({ i, t }: { i: number; t: N }) => (
  <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, marginHorizontal: 2.2 }, useAnimatedStyle(() => {
    const s = Math.max(0, Math.sin((t.value - i * 0.16) * 2 * Math.PI));
    return { transform: [{ translateY: -4 * s }], backgroundColor: interpolateColor(s, [0, 1], ['#CFCFD5', '#8E8E96']) };
  })]} />
);
const Typing = () => {
  const t = useSharedValue(0);
  useEffect(() => { t.value = withRepeat(withTiming(1, { duration: 1000, easing: Easing.linear }), -1); }, [t]);
  return <View style={{ width: 67, height: 41, borderRadius: 21, borderBottomLeftRadius: 6, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>{[0, 1, 2].map((i) => <TypeDot key={i} i={i} t={t} />)}</View>;
};

const Photo = ({ i, front }: { i: number; front: boolean }) => {
  const s = i === 0 ? -1 : 1;
  // tapping throws the photos apart sideways; they swap places mid-flight
  const st = useAnimatedStyle(() => { const out = Math.sin(c01(c.swap.value) * Math.PI); return { transform: [{ translateX: s * out * 34 }, { rotate: `${(i === 0 ? -0.1 : 0.08) + s * out * 0.1}rad` }, { scale: front ? 1 : 0.97 }] }; });
  return (
    <Animated.View style={[abs(i === 0 ? 6 : 106, 8, { width: 154, height: 193, padding: 3, borderRadius: 20, backgroundColor: '#fff', zIndex: front ? 2 : 1, boxShadow: '0px 5px 14px rgba(0,0,32,0.13)' }), st]}>
      <View style={{ flex: 1, borderRadius: 17, overflow: 'hidden' }}>
        <Picture art={book.photos[i === 0 ? 'bite' : 'tin']} />
        <View style={abs(26, 38, { width: 104, height: 104, transform: [{ rotate: i === 0 ? '0.06rad' : '-0.05rad' }] })}><Sticker bare art={book.heads.callum} mood={i === 0 ? 'happy' : 'n'} /></View>
      </View>
    </Animated.View>
  );
};
const Photos = () => {
  const front = useStore((s) => s.photoTop);
  return <Tap name="Photos" on={shuffle} scale={0.98} style={{ width: 270, height: 214 }}><Photo i={0} front={front === 0} /><Photo i={1} front={front === 1} /></Tap>;
};
const Words = ({ m }: { m: Msg }) => (
  <View style={{ height: 41, paddingHorizontal: 15, justifyContent: 'center', borderRadius: 21, ...(m.me ? { borderBottomRightRadius: 6, backgroundColor: '#1B8CF8' } : { borderBottomLeftRadius: 6, backgroundColor: '#fff' }) }}><T size={16.5} w={4} c={m.me ? '#fff' : ink} ls={-0.25}>{m.text}</T></View>
);
const SentBadge = ({ m, last }: { m: Msg; last: boolean }) => {
  const st = useAnimatedStyle(() => ({ opacity: !last || c.badgeIn.value === 1 ? 1 : 0 }));
  return <View style={{ width: 126, alignItems: 'center', gap: 6 }}><Animated.View style={[{ width: 126, height: 126 }, st]}><Sticker art={book.badges[m.badge!]} shiny /></Animated.View><T size={14} w={6} ls={-0.2}>{m.text}</T></View>;
};
const Row = memo(({ m, who, last }: { m: Msg; who: number; last: boolean }) => {
  const calm = m.kind === 'photos' || m.kind === 'note';
  const st = useAnimatedStyle(() => { const s = Math.max(0.01, m.pop.value); return { opacity: c01(m.pop.value * (calm ? 1.5 : 2)), transform: [{ translateY: -m.y.value }, { scale: calm ? 0.6 + 0.4 * s : 0.35 + 0.65 * s }] }; });
  const body: Record<Msg['kind'], () => ReactNode> = {
    note: () => <T size={13} w={4} c="#A6A6AE" style={{ lineHeight: 40 }}>{m.text}</T>,
    text: () => <Words m={m} />, typing: () => <Typing />, photos: () => <Photos />, badge: () => <SentBadge m={m} last={last} />,
    head: () => <View style={{ width: 130, height: 130, marginLeft: 4 }}><Sticker art={book.heads[people[who].id]} mood="happy" /></View>,
  };
  return <Animated.View pointerEvents="box-none" style={[{ position: 'absolute', left: 16, right: 15, bottom: 2, alignItems: m.kind === 'note' ? 'center' : m.me ? 'flex-end' : 'flex-start', transformOrigin: m.me ? '100% 100%' : '0% 100%' }, st]}>{body[m.kind]()}</Animated.View>;
});

const keys = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const Key = memo(({ x, y, w, name, send: out, children }: { x: number; y: number; w: number; name: string; send: string; children?: ReactNode }) => (
  <Tap name={`Key ${name}`} scale={0.9} on={() => press(out)} style={abs(x, y, { width: w, height: 44 })}><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: '#fff', boxShadow: '0px 1px 0px rgba(0,0,32,0.1)' }}>{children}</View></Tap>
));
const Keyboard = memo(({ H }: { H: number }) => {
  const caps = useStore((s) => s.caps), draft = useStore((s) => s.draft), list = useStore((s) => s.threads[s.who] ?? NONE);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - c.kb.value) * 330 + (1 - c.cs.value) * 460 }] }));
  return (
    <Animated.View style={[abs(0, H - 325, { right: 0, height: 400, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: '#E9EAF0' }), st]}>
      {suggestions(draft, list).map((s, i) => <Tap key={i} name={`Suggest ${s}`} on={() => suggest(s)} style={abs(4 + i * 131, 8, { width: 131, height: 40 })}><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><T size={16.5} w={4} ls={-0.2}>{s}</T></View></Tap>)}
      {[135, 266].map((x) => <View key={x} style={abs(x, 18, { width: 1, height: 21, backgroundColor: '#CACBD3' })} />)}
      {keys.map((r, n) => [...r].map((ch, i) => <Key key={ch} name={ch} send={ch} x={[7.5, 27, 66][n] + i * 39.3} y={54 + n * 52} w={33.4}><T size={22} w={4}>{caps ? ch.toUpperCase() : ch}</T></Key>))}
      <Key name="shift" send="⇧" x={7.5} y={158} w={42}><Ico name={caps ? 'shiftOn' : 'shift'} size={22} /></Key>
      <Key name="delete" send="⌫" x={351} y={158} w={43}><Ico name="del" size={23} /></Key>
      <Key name="123" send="?" x={7.5} y={210} w={78}><T size={16} w={4}>123</T></Key>
      <Key name="space" send=" " x={91.5} y={210} w={217} />
      <Key name="return" send="⏎" x={315} y={210} w={79}><Ico name="ret" size={22} /></Key>
      <View style={abs(34, 268)}><Ico name="smile" size={27} /></View><View style={abs(341, 268)}><Ico name="mic" size={27} /></View>
    </Animated.View>
  );
});

/** The caret already shows focus here, so drop the browser's ring. */
const noRing = (Platform.OS === 'web' ? { outlineStyle: 'none' } : null) as ViewStyle | null;
const Composer = () => {
  const draft = useStore((s) => s.draft), who = useStore((s) => s.who), pins = usePins(), has = !!draft;
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: inputY(c) - 23 }] }));
  return (
    <Animated.View pointerEvents="box-none" style={[abs(16, 0, { right: 15, height: 47, flexDirection: 'row', gap: 8 }), st]}>
      <Round icon="pin" name="Share place" size={47} color="#fff" ic={23} on={() => { closeChat(); goTab(0); }} />
      <Pressable accessibilityLabel="Message" onPress={openKeys} style={{ flex: 1, borderRadius: 24, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', paddingLeft: 18, ...noRing }}>
        {has && <T size={16.5} w={4} ls={-0.2} style={{ ...(Platform.OS === 'web' ? { whiteSpace: 'pre' } : null) } as object}>{draft}</T>}
        <Caret />
        {!has && <T size={16.5} w={4} c="#A3A3AB" ls={-0.2}>{`Message ${people[who].name}`}</T>}
        {!has && <View style={{ position: 'absolute', right: 53, top: 12 }}><Ico name="clip" color="#77777F" size={23} /></View>}
        {!has && <View style={{ position: 'absolute', right: 2, top: 1, width: 45, height: 45 }}><Sticker art={book.heads.you} pins={pins} /></View>}
        {has && <View style={{ position: 'absolute', right: 5, top: 5 }}><Round icon="up" name="Send" size={37} color="#1B8CF8" ink="#fff" ic={21} on={send} /></View>}
      </Pressable>
    </Animated.View>
  );
};

export const ChatSheet = memo(({ H }: { H: number }) => {
  const who = useStore((s) => s.who), list = useStore((s) => s.threads[s.who] ?? NONE), mood = useStore((s) => s.mood), p = people[who];
  const vs = useSharedValue(0), vk = useSharedValue(0);
  useSpeed(c.cs, vs); useSpeed(c.kb, vk);
  const pan = usePanGesture({
    minDistance: 6,
    onUpdate: (e) => { 'worklet'; c.cs.value = Math.min(1.03, Math.max(0, c.cs.value - e.changeY / zoom.value / 520)); },
    onDeactivate: (e) => {
      'worklet';
      const v = -e.velocityY / zoom.value / 520;
      if (c.cs.value + v * 0.2 < 0.72) scheduleOnRN(closeChat, v);
      else c.cs.value = withSpring(1, { stiffness: 170, damping: 20, mass: 1, velocity: v });
    },
  });
  const body = useAnimatedStyle(() => ({ transform: [{ translateY: chatTop(c) }] }));
  const view = useAnimatedStyle(() => { const t = chatTop(c) + 84; return { top: t, height: Math.max(0, inputY(c) - 32 - t) }; });
  const sent = [...list].reverse().find((m) => m.kind === 'badge'), my = sent?.y;
  return (
    <View pointerEvents="box-none" style={fill}>
      <GestureDetector gesture={pan}><Animated.View collapsable={false} style={[abs(0, 0, { right: 0, height: H, borderTopLeftRadius: 42, borderTopRightRadius: 42, backgroundColor: '#F3F3F6' }), body]} /></GestureDetector>
      <Animated.View pointerEvents="box-none" style={[abs(0, 0, { right: 0, overflow: 'hidden' }), view]}>
        {list.map((m) => <Row key={m.key} m={m} who={who} last={m === sent} />)}
        <LinearGradient pointerEvents="none" colors={['#F3F3F6', 'rgba(243,243,246,0)']} style={abs(0, 0, { right: 0, height: 26 })} />
      </Animated.View>
      <Animated.View pointerEvents="box-none" style={[abs(0, 0, { right: 0, height: 84 }), body]}>
        <View pointerEvents="none" style={abs(182, 6)}><Handle bend={() => { 'worklet'; return vs.value * 0.7 + vk.value * 0.5; }} /></View>
        <View pointerEvents="none" style={abs(116, 18)}><T size={21} w={7} ls={-0.7}>{p.name}</T></View>
        <View pointerEvents="none" style={abs(117, 45, { flexDirection: 'row' })}>{!!p.eta && <T size={14.5} w={6} c={grey}>{p.eta}</T>}<T size={14.5} w={4} c={grey} ls={-0.1}>{p.eta ? '\u00A0away · free till 13:00' : 'Not far · free all day'}</T></View>
        <View style={{ position: 'absolute', right: 20, top: 21 }}><Round icon="down" name="Close chat" on={() => closeChat()} /></View>
      </Animated.View>
      {sent && my && (
        <Posed base={214} pointer="none" at={() => { 'worklet'; const q = mix(c.badgeFrom.value, pose(324, inputY(c) - 32 - my.value - 158 + 62, 126), c.badgeIn.value); return { ...q, op: c.badgeIn.value === 1 ? 0 : q.op }; }}><Sticker art={book.badges[sent.badge!]} /></Posed>
      )}
      <Posed base={118} pointer="none" at={() => { 'worklet'; return mix(c.headFrom.value, pose(61, chatTop(c) + 28, 104), c.headIn.value); }}><Sticker art={book.heads[p.id]} mood={who === CALLUM ? mood : 'n'} /></Posed>
      <Composer />
      <Keyboard H={H} />
    </View>
  );
});
