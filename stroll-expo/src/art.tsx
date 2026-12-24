// Shared vector art → react-native-svg. A sticker is a silhouette (white
// die-cut border), a stack of shapes, and live "pie" eyes on top.
import { memo, ReactNode, useEffect, useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, SharedValue, useAnimatedProps, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Path, Text as SvgText } from 'react-native-svg';
import raw from '../assets/art.json';

export type Shape = { d: string; f?: string; s?: string; w?: number; o?: number; dash?: number[]; m?: string; eo?: number };
export type Eye = { x: number; y: number; rx: number; ry: number; r: number };
export type Art = {
  vb?: number; box?: number[]; sil?: string[]; shapes: Shape[]; after?: Shape[]; eyes?: Eye[]; happy?: string[];
  accent?: string; price?: number; labels?: [string, number, number, number][];
};
type Book = Record<'heads' | 'badges' | 'items' | 'stall' | 'photos', Record<string, Art>> & { icons: Record<string, Shape[]> } &
  Record<'daisy' | 'badgeBack' | 'map' | 'boathouse' | 'bandstand' | 'cart' | 'hillsBack' | 'hillsFront', Art>;
export const book = raw as unknown as Book;

export const boxOf = (a: Art) => a.box ?? [-a.vb! * 0.06, -a.vb! * 0.06, a.vb! * 1.12, a.vb! * 1.12];
export const APath = Animated.createAnimatedComponent(Path);

const Shapes = memo(({ list, color, mood = 'n' }: { list: Shape[]; color?: string; mood?: string }) => (
  <>
    {list.filter((s) => !s.m || s.m === mood || (s.m === 'n' && mood === 'happy')).map((s, i) => (
      <Path key={i} d={s.d} fill={s.f === 'c' ? color : s.f ?? 'none'} fillRule={s.eo ? 'evenodd' : 'nonzero'} stroke={s.s === 'c' ? color : s.s}
        strokeWidth={s.w} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={s.dash} opacity={s.o ?? 1} />
    ))}
  </>
));

const Border = memo(({ a }: { a: Art }) => (
  <>
    {a.sil!.map((d, i) => <Path key={'g' + i} d={d} fill="#D9D9E0" stroke="#D9D9E0" strokeWidth={a.vb! * 0.088} strokeLinejoin="round" />)}
    {a.sil!.map((d, i) => <Path key={'w' + i} d={d} fill="#fff" stroke="#fff" strokeWidth={a.vb! * 0.075} strokeLinejoin="round" />)}
  </>
));

// ── eyes: a white disc with a dark half. Turning the half = looking around,
// squashing the disc = blinking. Rebuilt as path data so it animates natively.
const half = (e: Eye, open: number, a0: number, a1: number) => {
  'worklet';
  const r = (e.r * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), ry = e.ry * Math.max(0.07, open);
  const pt = (a: number) => {
    const x = e.rx * Math.cos(a), y = ry * Math.sin(a);
    return `${(e.x + x * c - y * s).toFixed(1)} ${(e.y + x * s + y * c).toFixed(1)}`;
  };
  return `M${pt(a0)}A${e.rx} ${ry.toFixed(1)} ${e.r} 0 1 ${pt(a1)}`;
};
const H = Math.PI / 2;
export type Life = { gaze: SharedValue<number>; open: SharedValue<number> };
/** Idle blinking and glancing about. Share one Life to keep two drawings of the same face in step. */
export const useLife = (idle = true): Life => {
  const gaze = useSharedValue(0.2), open = useSharedValue(1);
  useEffect(() => {
    if (!idle) return;
    let t: ReturnType<typeof setTimeout>;
    const plan = () => {
      t = setTimeout(() => {
        if (Math.random() < 0.6) open.value = withSequence(withTiming(0, { duration: 90 }), withTiming(1, { duration: 110 }));
        if (Math.random() < 0.55) gaze.value = withTiming([0.2, 0.1, -0.35, 0.6, 1, 3.3][Math.floor(Math.random() * 6)], { duration: 260, easing: Easing.inOut(Easing.quad) });
        plan();
      }, 900 + Math.random() * 3200);
    };
    plan();
    return () => clearTimeout(t);
  }, [gaze, open, idle]);
  return useMemo(() => ({ gaze, open }), [gaze, open]);
};
const Eyes = memo(({ eyes, life }: { eyes: Eye[]; life?: Life }) => {
  const own = useLife(!life), { gaze, open } = life ?? own;
  const white = useAnimatedProps(() => ({ d: eyes.map((e) => half(e, open.value, -H, H) + half(e, open.value, H, 3 * H).replace('M', 'L')).join('') }));
  const dark = useAnimatedProps(() => ({ d: eyes.map((e) => half(e, open.value, -H + gaze.value, H + gaze.value) + 'Z').join('') }));
  return (
    <>
      <APath animatedProps={white} fill="#fff" />
      <APath animatedProps={dark} fill="#240A02" />
    </>
  );
});

const Glint = memo(({ a }: { a: Art }) => {
  const id = 'c' + useId().replace(/[^a-zA-Z0-9]/g, ''), t = useSharedValue(0), v = a.vb!;
  useEffect(() => {
    const h = setInterval(() => { t.value = 0; t.value = withTiming(1, { duration: 850 }); }, 3600);
    return () => clearInterval(h);
  }, [t]);
  const p = useAnimatedProps(() => {
    const x = -v * 0.5 + t.value * v * 2;
    const band = (o: number, w: number) => `M${x + o} 0L${x + o + w} 0L${x + o + w - v * 0.5} ${v}L${x + o - v * 0.5} ${v}Z`;
    return { d: band(0, v * 0.17) + band(v * 0.21, v * 0.05), opacity: t.value > 0 && t.value < 1 ? 0.36 : 0 };
  });
  return (
    <>
      <Defs><ClipPath id={id}>{a.sil!.map((d, i) => <Path key={i} d={d} />)}</ClipPath></Defs>
      <G clipPath={`url(#${id})`}><APath animatedProps={p} fill="#fff" /></G>
    </>
  );
});

export type Pin = { key: string; art: Art; at: [number, number]; size: number; scale?: SharedValue<number> };
const PinView = ({ host, pin }: { host: Art; pin: Pin }) => {
  const b = boxOf(host), pc = (n: number) => `${(n / b[2]) * 100}%` as const;
  const st = useAnimatedStyle(() => ({ transform: [{ scale: pin.scale ? Math.max(0.001, pin.scale.value) : 1 }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: pc(pin.at[0] - b[0] - pin.size / 2), top: pc(pin.at[1] - b[1] - pin.size / 2), width: pc(pin.size), height: pc(pin.size) }, st]}>
      <Sticker art={pin.art} />
    </Animated.View>
  );
};

/** Fills its parent. */
export const Sticker = memo(function Sticker({ art, mood = 'n', shiny, pins, bare, life }: { art: Art; life?: Life; mood?: string; shiny?: boolean; pins?: Pin[]; bare?: boolean }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox={boxOf(art).join(' ')}>
        {!!art.sil?.length && !bare && <Border a={art} />}
        <Shapes list={art.shapes} mood={mood} />
        {mood === 'happy' && art.happy ? art.happy.map((d, i) => <Path key={i} d={d} fill="none" stroke="#1E0B08" strokeWidth={11} strokeLinecap="round" />) : !!art.eyes && <Eyes eyes={art.eyes} life={life} />}
        {!!art.after && <Shapes list={art.after} />}
        {shiny && <Glint a={art} />}
      </Svg>
      {pins?.map((p) => <PinView key={p.key} host={art} pin={p} />)}
    </View>
  );
});

/** Static scenery. */
export const Picture = memo(function Picture({ art, children }: { art: Art; children?: ReactNode }) {
  const labels = useMemo(() => art.labels ?? [], [art]);
  return (
    <Svg width="100%" height="100%" viewBox={boxOf(art).join(' ')}>
      <Shapes list={art.shapes} />
      {labels.map(([t, x, y, r], i) => (
        <SvgText key={i} x={x} y={y} transform={`rotate(${r} ${x} ${y})`} textAnchor="middle" fontSize={10} fontFamily="Inter_500Medium" letterSpacing={0.7} fill="#A3A3AD">{t}</SvgText>
      ))}
      {children}
    </Svg>
  );
});

export const Ico = memo(({ name, size = 24, color = '#111114' }: { name: string; size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Shapes list={book.icons[name]} color={color} /></Svg>
));
