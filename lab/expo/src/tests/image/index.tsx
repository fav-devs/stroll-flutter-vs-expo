import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { server } from '../../core/collector';
import { v, web } from '../../core/facts';
import type { Defs } from '../../core/model';
import { sized } from '../../core/sized';
import { useScript } from '../../core/T';
import { Center, css, Txt, useColors } from '../../core/ui';
import { frame, within } from '../../core/wait';
import { Wide, wideNotes } from './Wide';

/** A new address each time, so that no cache can answer. */
let count = 0;
const fresh = () => `x=${Date.now().toString(36)}${count++}`;

function Decode() {
  const [address, setAddress] = useState<string>(), [wait] = useState<{ done?: () => void; bad?: (e: Error) => void }>(() => ({}));
  useScript(async (t) => {
    for (let i = 0; i < 5; i++) {
      setAddress(undefined);
      await t.sleep(300);
      const shown = new Promise<void>((done, bad) => { wait.done = done; wait.bad = bad; });
      const start = performance.now();
      setAddress(`${server()}/img/big.jpg?${fresh()}`);
      await within(30000, shown, 'the picture');
      await frame();
      t.sample('show_ms', performance.now() - start);
    }
    await t.shot('show');
  });
  return <View style={{ flex: 1 }}>{address && <Image source={address} contentFit="contain" cachePolicy="none" onDisplay={() => wait.done?.()} onError={(e) => wait.bad?.(new Error(e.error))} style={{ flex: 1 }} />}</View>;
}

/** Ten by ten thumbnails. Tells when the last one is on the screen. */
function Hundred({ w, tail, done, bad }: { w: number; tail: string; done: () => void; bad: (e: Error) => void }) {
  const [seen] = useState(() => new Set<number>()), side = w / 10;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: w }}>
      {Array.from({ length: 100 }, (_, i) => (
        <Image key={i} source={`${server()}/img/thumb/${i}.jpg?${tail}`} cachePolicy="memory-disk" style={{ width: side, height: side }}
          onDisplay={() => { seen.add(i); if (seen.size === 100) done(); }} onError={(e) => bad(new Error(e.error))} />
      ))}
    </View>
  );
}
function useHundred() {
  const [tail, setTail] = useState<string>(), [wait] = useState<{ done: () => void; bad: (e: Error) => void }>(() => ({ done() {}, bad() {} }));
  const show = async (next: string) => {
    const all = new Promise<void>((done, bad) => { wait.done = done; wait.bad = bad; });
    const start = performance.now();
    setTail(next);
    await within(30000, all, 'the grid');
    await frame();
    return performance.now() - start;
  };
  return { show, hide: () => setTail(undefined), grid: (w: number) => tail && <Hundred key={tail} w={w} tail={tail} done={() => wait.done()} bad={(e) => wait.bad(e)} /> };
}
const Grid = sized(function Grid({ w }) {
  const { show, grid } = useHundred();
  useScript(async (t) => { t.metric('all_ms', await show(fresh())); await t.shot('show'); });
  return <View style={css.fill}>{grid(w)}</View>;
});
const Cache = sized(function Cache({ w }) {
  const { show, hide, grid } = useHundred();
  useScript(async (t) => {
    const tail = fresh();
    await show(tail);
    hide();
    await t.sleep(600);
    t.metric('all_ms', await show(tail));
  });
  return <View style={css.fill}>{grid(w)}</View>;
});

const formats = ['jpg', 'png', 'webp', 'avif', 'heic', 'gif', 'svg'];
const Formats = sized(function Formats({ w }) {
  const [state, setState] = useState<Record<string, string>>({}), [on, setOn] = useState(false), [wait] = useState<{ end: Record<string, (word: string) => void> }>(() => ({ end: {} }));
  useScript(async (t) => {
    const all = Promise.all(formats.map((f) => within(8000, new Promise<string>((done) => { wait.end[f] = done; }), f).catch(() => 'no answer')));
    setOn(true);
    const words = await all;
    const good = formats.filter((_, i) => words[i] === 'drawn'), not = formats.filter((_, i) => words[i] !== 'drawn');
    t.metric('ok', good.length);
    t.note(not.length ? `Drawn: ${good.join(', ')}. Not drawn: ${not.map((f) => `${f} (${words[formats.indexOf(f)]})`).join(', ')}` : 'All drawn');
    await t.shot('show');
  });
  const end = (f: string, word: string) => { setState((s) => ({ ...s, [f]: word })); wait.end[f]?.(word); };
  const side = (w - 60) / 2;
  return (
    <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, padding: 20 }}>
      {on && formats.map((f) => (
        <View key={f} style={{ width: side, gap: 4 }}>
          <Image source={`${server()}/img/sample.${f}`} cachePolicy="none" onDisplay={() => end(f, 'drawn')} onError={() => end(f, 'refused')} style={{ width: side, height: side / 1.5, borderRadius: 8, backgroundColor: '#8883' }} />
          <Txt size={13}>{f}: {state[f] ?? 'loading'}</Txt>
        </View>
      ))}
    </ScrollView>
  );
});

function Shrink() {
  const [wait] = useShown(1);
  useScript(async (t) => { await within(15000, wait.all, 'the picture'); await t.sleep(200); await t.shot('show'); });
  return <Center><Image source={`${server()}/img/rings.png`} onDisplay={wait.one} onError={wait.bad} style={{ width: 180, height: 180 }} /></Center>;
}
const Bands = sized(function Bands({ w }) {
  const [wait] = useShown(1), width = w - 32;
  useScript(async (t) => { await within(15000, wait.all, 'the picture'); await t.sleep(200); await t.shot('show'); });
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 16, gap: 8 }}>
      <Txt size={13} dim>ramp.png</Txt>
      <Image source={`${server()}/img/ramp.png`} contentFit="fill" onDisplay={wait.one} onError={wait.bad} style={{ width, height: 160 }} />
      <Txt size={13} dim>expo-linear-gradient</Txt>
      <LinearGradient colors={['#0B1026', '#5B3DF5']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width, height: 160 }} />
    </View>
  );
});
const Color = sized(function Color({ w }) {
  const [wait] = useShown(1), width = w - 32;
  useScript(async (t) => { await within(15000, wait.all, 'the picture'); await t.sleep(200); await t.shot('show'); });
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 16, gap: 8 }}>
      <Txt size={13} dim>p3.png: a logo you can see only on a wide screen</Txt>
      <Image source={`${server()}/img/p3.png`} onDisplay={wait.one} onError={wait.bad} style={{ width, height: width / 2 }} />
      <Txt size={13} dim>Red in Display P3 around red in sRGB</Txt>
      <View style={{ width, height: 160 }}><Wide /><View style={{ position: 'absolute', left: (width - 90) / 2, top: 35, width: 90, height: 90, backgroundColor: '#FF0000' }} /></View>
    </View>
  );
});
/** The promise that so many pictures are on the screen, and what to hand to each of them. */
function useShown(wanted: number) {
  return useState(() => {
    let n = 0, done = () => {}, bad = (_: Error) => {};
    const all = new Promise<void>((a, b) => { done = a; bad = b; });
    return { all, one: () => { if (++n >= wanted) done(); }, bad: (e: { error: string }) => bad(new Error(e.error)) };
  });
}

const words = 'Affine office fjords, 1234567890 — “quoted”. 👩🏽‍🚀👨‍👩‍👧 مرحبا بالعالم، नमस्ते दुनिया, สวัสดีชาวโลก.';
function Texts() {
  const c = useColors();
  useScript((t) => t.shot('show'));
  return <ScrollView contentContainerStyle={{ padding: 16, gap: 14, backgroundColor: c.page }}>{[9, 12, 17, 34].map((size) => <Txt key={size} size={size}>{words}</Txt>)}</ScrollView>;
}

const HASH = 'VaJH;POs^k#Z%y#tV}XMosR:~nwvSuOnngP9tIrxRZxT';
function Fade() {
  const [address, setAddress] = useState<string | null>(null), [wait] = useState<{ start: () => void }>(() => ({ start() {} }));
  useScript(async (t) => {
    await t.sleep(700);
    const began = new Promise<void>((done) => { wait.start = done; });
    setAddress(`${server()}/img/sample.jpg?${fresh()}`);
    await within(15000, began, 'the picture');
    await t.sleep(900);
    await t.shot('middle');
    await t.sleep(1800);
  });
  return <Center><Image source={address} placeholder={{ blurhash: HASH }} placeholderContentFit="cover" transition={3000} cachePolicy="none" onLoad={() => wait.start()} style={{ width: 330, height: 220, borderRadius: 16 }} /></Center>;
}

const kit = `${v('expo-image')}: ${web ? 'the browser’s img element' : 'SDWebImage'}`;
const def = (Page: Defs[string]['Page'], notes = kit): Defs[string] => ({ how: web ? 'system' : 'library', needs: 'collector', Page, notes });
export const image: Defs = {
  'image.decode': def(Decode, `${kit}. Without any cache, until its onDisplay event and the next frame. Download time is in it`),
  'image.grid': def(Grid, `${kit}. Until onDisplay of the last picture and the next frame. Download time is in it`),
  'image.cache': def(Cache, `${kit}, memory and disk cache. The grid is taken away for 0.6 s before it is shown again`),
  'image.formats': def(Formats),
  'image.shrink': def(Shrink, `${kit}, with its own downscaling`),
  'image.bands': def(Bands, `${kit}, and ${v('expo-linear-gradient')} below it`),
  'image.color': def(Color, `${kit}. ${wideNotes}`),
  'image.text': { how: web ? 'system' : 'drawn', Page: Texts, notes: web ? 'Text of the browser' : 'React Native’s Text, drawn by TextKit' },
  'image.fade': def(Fade, `${kit}, a blurhash and transition 3000 ms. The fade can’t be held still: the picture is taken about a second after it began`),
};
