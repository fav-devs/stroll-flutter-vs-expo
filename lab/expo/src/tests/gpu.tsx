import Masking from '@react-native-masked-view/masked-view';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { useState, type ComponentType, type CSSProperties, type ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Polygon } from 'react-native-svg';
import { server } from '../core/collector';
import { v, web } from '../core/facts';
import { lazySkia } from '../core/lazySkia';
import type { Defs } from '../core/model';
import { tints } from '../core/Rows';
import { sized } from '../core/sized';
import { useScript, useT } from '../core/T';
import { tiles } from '../core/tiles';
import { css, Txt } from '../core/ui';
import { within } from '../core/wait';
import { orbits, type Orbit } from './motion/orbit';

// Its types are for an older React.
const MaskedView = Masking as unknown as ComponentType<{ style: ViewStyle; maskElement: ReactNode; children: ReactNode }>;

/** Runs for some seconds, then stands still at one moment for the picture. */
function useRun(ms: number, still: number) {
  const { clock } = useT();
  useScript(async (t) => { await t.sleep(500); await t.play(ms); await t.hold(still); await t.shot('middle'); });
  return clock;
}

const Blur = sized(function Blur({ w, h }) {
  const { clock } = useT(), [n, setN] = useState(1);
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: Math.sin(clock.value * 2) * 60 }, { translateY: Math.cos(clock.value * 1.4) * 60 }] }));
  useScript(async (t) => {
    for (const count of [1, 4, 8]) {
      setN(count);
      await t.sleep(600);
      await t.play(2000, String(count));
      if (count === 4) { await t.hold(1); await t.shot('4'); }
    }
  });
  const each = (h - 24) / 8;
  return (
    <View style={{ flex: 1, overflow: 'hidden' }}>
      <Animated.View style={[{ position: 'absolute', left: -80, top: -80, width: w + 160, height: h + 160, flexDirection: 'row', flexWrap: 'wrap' }, moving]}>
        {Array.from({ length: 24 }, (_, i) => <Image key={i} source={tiles[(i * 5) % 12]} style={{ width: (w + 160) / 4, height: (h + 160) / 6 }} />)}
      </Animated.View>
      {Array.from({ length: n }, (_, i) => <BlurView key={i} intensity={60} tint="light" style={{ position: 'absolute', left: 0, top: 12 + i * each * 0.75, width: w, height: each * 2.4, borderBottomWidth: 1, borderColor: '#FFFFFF80' }} />)}
    </View>
  );
});

function Moving({ o, clock, style, children }: { o: Orbit; clock: SharedValue<number>; style: ViewStyle; children?: ReactNode }) {
  const { x, y, r, speed, from } = o;
  const pose = useAnimatedStyle(() => { const a = from + clock.value * speed; return { transform: [{ translateX: x + Math.cos(a) * r }, { translateY: y + Math.sin(a) * r }] }; });
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, style, pose]}>{children}</Animated.View>;
}
const Shadow = sized(function Shadow({ w, h }) {
  const clock = useRun(3000, 1.5);
  return <View style={{ flex: 1, backgroundColor: '#ECECF2' }}>{orbits(60, w - 70, h - 60).map((o, i) => <Moving key={i} o={o} clock={clock} style={{ width: 72, height: 56, borderRadius: 14, backgroundColor: '#FFFFFF', boxShadow: '0px 10px 24px rgba(0, 0, 0, 0.35)' }} />)}</View>;
});

const star = Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 22 : 50; return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r]; });
const clip = { clipPath: `polygon(${star.map(([x, y]) => `${x}% ${y}%`).join(',')})` } as CSSProperties as ViewStyle;
function Masked({ i, size, clock }: { i: number; size: number; clock: SharedValue<number> }) {
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${clock.value * (i % 2 ? -1.5 : 1.5) + i}rad` }] }));
  const picture = <Image source={tiles[i % 12]} style={{ width: size, height: size }} />, box = { width: size, height: size };
  return (
    <Animated.View style={[box, turn]}>
      {i % 2 === 0 ? <View style={[box, { borderRadius: size / 3, overflow: 'hidden' }]}>{picture}</View>
        : web ? <View style={[box, clip]}>{picture}</View>
          : <MaskedView style={box} maskElement={<Svg width={size} height={size} viewBox="0 0 100 100"><Polygon points={star.map((p) => p.join(',')).join(' ')} fill="#000" /></Svg>}>{picture}</MaskedView>}
    </Animated.View>
  );
}
const Mask = sized(function Mask({ w, h }) {
  const clock = useRun(3000, 1.5), size = Math.min((w - 80) / 4, (h - 100) / 5);
  return <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 16, padding: 16, justifyContent: 'center', alignContent: 'center' }}>{Array.from({ length: 20 }, (_, i) => <Masked key={i} i={i} size={size} clock={clock} />)}</View>;
});

function Sheet({ i, clock }: { i: number; clock: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: Math.sin(clock.value * 2 + i) * 40 }, { translateY: Math.cos(clock.value * 1.7 + i * 0.7) * 40 }] }));
  return <Animated.View style={[{ position: 'absolute', left: -40, top: -40, right: -40, bottom: -40, opacity: 0.04, backgroundColor: tints[i % 6] }, style]} />;
}
function Overdraw() {
  const { clock } = useT(), [n, setN] = useState(20);
  useScript(async (t) => { for (const count of [20, 60]) { setN(count); await t.sleep(500); await t.play(2000, String(count)); } });
  return <View style={{ flex: 1, overflow: 'hidden' }}>{Array.from({ length: n }, (_, i) => <Sheet key={i} i={i} clock={clock} />)}</View>;
}

function Flipping({ i, w, h, clock }: { i: number; w: number; h: number; clock: SharedValue<number> }) {
  const front = useAnimatedStyle(() => ({ transform: [{ perspective: 600 }, { rotateY: `${clock.value * 2.2 + i * 0.35}rad` }] }));
  const back = useAnimatedStyle(() => ({ transform: [{ perspective: 600 }, { rotateY: `${clock.value * 2.2 + i * 0.35 + Math.PI}rad` }] }));
  const face: ViewStyle = { position: 'absolute', width: w, height: h, borderRadius: 14, overflow: 'hidden', backfaceVisibility: 'hidden', alignItems: 'center', justifyContent: 'center' };
  return (
    <View style={{ width: w, height: h }}>
      <Animated.View style={[face, { backgroundColor: '#2A2440' }, back]}><Txt size={30} bold color="#FFFFFF">{i + 1}</Txt></Animated.View>
      <Animated.View style={[face, front]}><Image source={tiles[i % 12]} style={css.fill} /></Animated.View>
    </View>
  );
}
const Flip = sized(function Flip({ w, h }) {
  const clock = useRun(3000, 1.5), cw = (w - 80) / 4, ch = Math.min((h - 96) / 5, cw * 1.4);
  return <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 16, padding: 16, alignContent: 'center' }}>{Array.from({ length: 20 }, (_, i) => <Flipping key={i} i={i} w={cw} h={ch} clock={clock} />)}</View>;
});

const Zoom = sized(function Zoom({ w, h }) {
  const { clock } = useT(), [seen] = useState(() => { let done = () => {}, bad = (_: Error) => {}; const shown = new Promise<void>((a, b) => { done = a; bad = b; }); return { done: () => done(), bad: (e: Error) => bad(e), shown }; });
  const high = Math.max(h, w * 0.75);
  const style = useAnimatedStyle(() => {
    const k = (1 - Math.cos((clock.value / 4) * Math.PI * 2)) / 2, s = Math.pow(6, k);
    return { transform: [{ translateX: Math.sin(clock.value * 1.6) * w * 0.35 * (s - 1) }, { translateY: Math.cos(clock.value * 1.2) * high * 0.2 * (s - 1) }, { scale: s }] };
  });
  useScript(async (t) => {
    await within(20000, seen.shown, 'the picture');
    await t.sleep(600);
    await t.play(4000);
    await t.hold(2);
    await t.sleep(500);
    await t.shot('middle');
  });
  return (
    <View style={{ flex: 1, overflow: 'hidden', justifyContent: 'center' }}>
      <Animated.View style={style}><Image source={`${server()}/img/big.jpg`} contentFit="cover" allowDownscaling={false} onDisplay={seen.done} onError={(e) => seen.bad(new Error(e.error))} style={{ width: w, height: high }} /></Animated.View>
    </View>
  );
});

const rea = v('react-native-reanimated'), skia = `${v('@shopify/react-native-skia')}: ${web ? 'WebAssembly and WebGL' : 'Metal, driven from the UI thread'}`;
export const gpu: Defs = {
  'gpu.blur': { how: web ? 'drawn' : 'system', Page: Blur, notes: `BlurView of ${v('expo-blur')}: ${web ? 'backdrop-filter of CSS' : 'UIVisualEffectView'}. Each strip overlaps the ones after it` },
  'gpu.shadow': { how: 'drawn', Page: Shadow, notes: `boxShadow style on Animated.Views moved by ${rea}` },
  'gpu.mask': { how: 'drawn', Page: Mask, notes: web ? 'overflow hidden with a radius, and clip-path of CSS for the stars' : `overflow hidden with a radius, and MaskedView of ${v('@react-native-masked-view/masked-view')} with an SVG for the stars` },
  'gpu.gradient': { how: 'library', Page: lazySkia('Gradients'), notes: `30 LinearGradients on one canvas of ${skia}` },
  'gpu.overdraw': { how: 'drawn', Page: Overdraw, notes: `Animated.Views moved by ${rea}` },
  'gpu.shader': { how: 'library', Page: lazySkia('Shader'), notes: `RuntimeEffect of ${skia}` },
  'gpu.flip': { how: 'drawn', Page: Flip, notes: `rotateY, perspective and backfaceVisibility styles, two views per card, ${rea}` },
  'gpu.particles': { how: 'library', Page: lazySkia('Particles'), notes: `One Atlas of ${skia}. Every place and color is worked out in a worklet` },
  'gpu.zoom': { how: 'library', needs: 'collector', Page: Zoom, notes: `${v('expo-image')} without downscaling, scaled by ${rea}` },
};
