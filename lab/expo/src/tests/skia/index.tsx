import { Atlas, Blur, Canvas as Surface, Circle, ColorMatrix, createPicture, Fill, Group, LinearGradient, matchFont, Paint, Path, Picture, rect, RoundedRect, Shader as Program, Skia, useColorBuffer, usePathValue, useRSXformBuffer, useTexture, vec } from '@shopify/react-native-skia';
import { useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { generator } from '../../core/random';
import { tints } from '../../core/Rows';
import { sized } from '../../core/sized';
import { useScript, useT } from '../../core/T';
import { accent, useColors } from '../../core/ui';
import { orbits } from '../motion/orbit';

const full = { flex: 1 } as const;
/** Three texture pixels to a point, so that small sprites stay sharp. */
const UNIT = 1 / 3;

function Swarm({ n, w, h, clock }: { n: number; w: number; h: number; clock: SharedValue<number> }) {
  const all = useMemo(() => orbits(n, w, h), [n, w, h]);
  const sprite = useTexture(<RoundedRect x={0} y={0} width={36} height={36} r={9} color="white" />, { width: 36, height: 36 });
  const rects = useMemo(() => all.map(() => rect(0, 0, 36, 36)), [all]), colors = useMemo(() => all.map((o) => Skia.Color(o.color)), [all]);
  const places = useRSXformBuffer(n, (it, i) => {
    'worklet';
    const o = all[i], a = o.from + clock.value * o.speed;
    it.set(UNIT, 0, o.x - 6 + Math.cos(a) * o.r, o.y - 6 + Math.sin(a) * o.r);
  });
  return <Atlas image={sprite} sprites={rects} transforms={places} colors={colors} colorBlendMode="modulate" />;
}
export const Canvas = sized(function Canvas({ w, h }) {
  const { clock } = useT(), [n, setN] = useState(100);
  useScript(async (t) => {
    for (const count of [100, 400, 1000, 2500]) {
      setN(count);
      await t.sleep(700);
      await t.play(2000, String(count));
      if (count === 1000) { await t.hold(1); await t.shot('1000'); }
    }
  });
  return <Surface style={full}><Swarm key={n} n={n} w={w} h={h} clock={clock} /></Surface>;
});

/** The usual page of these tests: runs for some seconds, then stands still at one moment. */
function useRun(ms: number, still: number) {
  const { clock } = useT();
  useScript(async (t) => { await t.sleep(500); await t.play(ms); await t.hold(still); await t.shot('middle'); });
  return clock;
}

function Blob({ i, w, h, clock }: { i: number; w: number; h: number; clock: SharedValue<number> }) {
  const at = useDerivedValue(() => { const a = clock.value * (0.9 + i * 0.25) + i * 1.257, far = 70 + 30 * Math.sin(clock.value * 1.3 + i); return { x: w / 2 + Math.cos(a) * far, y: h / 2 + Math.sin(a) * far }; });
  return <Circle c={at} r={38 + i * 5} color={accent} />;
}
export const Merge = sized(function Merge({ w, h }) {
  const clock = useRun(4000, 2);
  const melt = <Paint><Blur blur={18} /><ColorMatrix matrix={[1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 40, -18]} /></Paint>;
  return <Surface style={full}><Group layer={melt}>{[0, 1, 2, 3, 4].map((i) => <Blob key={i} i={i} w={w} h={h} clock={clock} />)}</Group></Surface>;
});

export const Morph = sized(function Morph({ w, h }) {
  const clock = useRun(3000, 0.3);
  const path = usePathValue((p) => {
    'worklet';
    const k = (1 - Math.cos(clock.value * Math.PI * 2 / 1.5)) / 2;
    for (let i = 0; i < 200; i++) {
      const a = (i / 200) * Math.PI * 2 - Math.PI / 2, tooth = Math.abs(((i / 20) % 2) - 1), star = 60 + 90 * tooth, r = star + (120 - star) * k;
      if (i) p.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r);
      else p.moveTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r);
    }
    p.close();
  });
  return <Surface style={full}><Path path={path} color={accent} /></Surface>;
});

/** 200 numbers in the system font, eight to a row, written anew into one picture for every frame. */
export const Digits = sized(function Digits({ w, h }) {
  const { clock } = useT(), { ink } = useColors();
  const { font, wide, paint } = useMemo(() => {
    const font = matchFont({ fontSize: 13 }), paint = Skia.Paint();
    paint.setColor(Skia.Color(ink));
    return { font, wide: font.getGlyphWidths(font.getGlyphIDs('0123456789')), paint };
  }, [ink]);
  const each = (w - 16) / 8;
  const picture = useDerivedValue(() => createPicture((canvas) => {
    for (let i = 0; i < 200; i++) {
      const text = String(Math.floor(clock.value * (900 + i * 7)) + i);
      let long = 0;
      for (let k = 0; k < text.length; k++) long += wide[text.charCodeAt(k) - 48];
      canvas.drawText(text, 8 + ((i % 8) + 0.5) * each - long / 2, 24 + Math.floor(i / 8) * 22, paint, font);
    }
  }, { width: w, height: h }));
  return <Surface style={full}><Picture picture={picture} /></Surface>;
});

function Card({ i, w, h, clock }: { i: number; w: number; h: number; clock: SharedValue<number> }) {
  const cw = (w - 64) / 5, ch = (h - 72) / 6, x = 12 + (i % 5) * (cw + 10), y = 12 + Math.floor(i / 5) * (ch + 10), cx = x + cw / 2, cy = y + ch / 2, r = Math.hypot(cw, ch) / 2;
  const a = useDerivedValue(() => { const t = clock.value * 2 + i * 0.3; return vec(cx - Math.cos(t) * r, cy - Math.sin(t) * r); });
  const b = useDerivedValue(() => { const t = clock.value * 2 + i * 0.3; return vec(cx + Math.cos(t) * r, cy + Math.sin(t) * r); });
  return <RoundedRect x={x} y={y} width={cw} height={ch} r={14}><LinearGradient start={a} end={b} colors={['#FF5A2A', '#5B3DF5', '#1BC8F8']} /></RoundedRect>;
}
export const Gradients = sized(function Gradients({ w, h }) {
  const clock = useRun(3000, 1.5);
  return <Surface style={full}>{Array.from({ length: 30 }, (_, i) => <Card key={i} i={i} w={w} h={h} clock={clock} />)}</Surface>;
});

const plasma = `
uniform float2 size; uniform float t;
half4 main(float2 p) {
  float2 u = p / size.x * 6.0;
  float v = sin(u.x + t) + sin(u.y * 0.8 - t * 1.2) + sin((u.x + u.y) * 0.7 + t * 0.7);
  float2 c = u - float2(3.0 + 2.0 * sin(t * 0.5), 5.0 + 2.0 * cos(t * 0.4));
  v += sin(length(c) * 2.0 - t * 2.0);
  half3 color = 0.5 + 0.5 * cos(3.14159 * v * 0.5 + half3(0.0, 2.1, 4.2));
  return half4(color, 1.0);
}`;
export const Shader = sized(function Shader({ w, h }) {
  const clock = useRun(3000, 1.5), [source] = useState(() => Skia.RuntimeEffect.Make(plasma));
  const uniforms = useDerivedValue(() => ({ size: [w, h], t: clock.value * 2 }));
  if (!source) throw new Error('the shader does not compile');
  return <Surface style={full}><Fill><Program source={source} uniforms={uniforms} /></Fill></Surface>;
});

const COUNT = 3000;
export const Particles = sized(function Particles({ w, h }) {
  const clock = useRun(3000, 1.5);
  const all = useMemo(() => { const next = generator(), part = () => (next() % 10000) / 10000; return Array.from({ length: COUNT }, (_, i) => ({ x: part() * w, start: part() * 2, side: (part() - 0.5) * 60, life: 1.2 + part(), size: 0.12 + part() * 0.2, tint: Array.from(Skia.Color(tints[i % 6])) })); }, [w]);
  const sprite = useTexture(<Circle c={vec(18, 18)} r={17} color="white" />, { width: 36, height: 36 });
  const rects = useMemo(() => all.map(() => rect(0, 0, 36, 36)), [all]);
  const places = useRSXformBuffer(COUNT, (it, i) => {
    'worklet';
    const p = all[i], k = ((clock.value + p.start) % p.life) / p.life;
    it.set(p.size, 0, p.x + p.side * k, -12 + k * k * h);
  });
  const colors = useColorBuffer(COUNT, (it, i) => {
    'worklet';
    const p = all[i], k = ((clock.value + p.start) % p.life) / p.life;
    it[0] = p.tint[0]; it[1] = p.tint[1]; it[2] = p.tint[2]; it[3] = 1 - k;
  });
  return <Surface style={styles.night}><Atlas image={sprite} sprites={rects} transforms={places} colors={colors} colorBlendMode="modulate" /></Surface>;
});
const styles = StyleSheet.create({ night: { flex: 1, backgroundColor: '#0B0B10' } });

/** Red of Display P3. A shader's answer is taken as a color of the canvas, and the canvas is wide. */
export function WideRed() {
  const [source] = useState(() => Skia.RuntimeEffect.Make('half4 main(float2 p) { return half4(1.0, 0.0, 0.0, 1.0); }'));
  return <Surface style={full} colorSpace="p3"><Fill>{source && <Program source={source} />}</Fill></Surface>;
}
