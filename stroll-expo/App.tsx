import { useFonts } from 'expo-font';
import { StatusBar as SystemBar } from 'expo-status-bar';
import { memo, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedProps, useAnimatedStyle } from 'react-native-reanimated';
import Svg from 'react-native-svg';
import { APath, book, boxOf, Ico, Life, Sticker, useLife } from './src/art';
import { Blur } from './src/Blur';
import { BoardPage, Bubble, ChatsPage, DragSurface, MapControls, MapPage, ShopItems, ShopPage, TabBar, usePins } from './src/pages';
import { BadgeSheet, ChatSheet, TwoSided } from './src/sheets';
import { Centre, F, fill, ink, page, Pill, Posed, T, Tap } from './src/ui';
import {
  b, badges, burst, c, c01, CALLUM, closeChat, closeSheet, colTop, colX, enterMap, flight, flightFrom, flightPose, focusOf, g, get, go, headPose, NONE, onYou, openChat, people, press, squash, useStore, youPose, YOU, zoom,
} from './src/world';

const web = Platform.OS === 'web';
const FONTS = {
  [F[4]]: require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
  [F[5]]: require('@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
  [F[6]]: require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
  [F[7]]: require('@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf'),
  [F[8]]: require('@expo-google-fonts/inter/800ExtraBold/Inter_800ExtraBold.ttf'),
  [F.n]: require('@expo-google-fonts/nunito/900Black/Nunito_900Black.ttf'),
};

const depth = (i: number) => { 'worklet'; return 9 - Math.abs(g.slot[i].value - g.f.value); };
const Head = memo(({ i }: { i: number }) => (
  <Posed base={130} z at={() => { 'worklet'; return { ...headPose(g, i), z: depth(i) }; }}>
    <Tap name={people[i].name} on={() => openChat(i)} style={{ flex: 1 }}><Sticker art={book.heads[people[i].id]} /></Tap>
  </Posed>
));
/** You: drawn once among the pages, once above the badge sheet; the two swap as it opens. */
const You = memo(({ over, life }: { over?: boolean; life: Life }) => {
  const pins = usePins();
  return (
    <Posed base={306} z squash={squash} at={() => { 'worklet'; const up = b.s.value > 0.02, p = over ? youPose(g) : headPose(g, YOU); return { ...p, op: up === !!over ? p.op : 0, z: depth(YOU) }; }}>
      <Pressable accessibilityLabel="You" style={fill} onPress={() => { if (get().tab === 3) go(squash, 1, 330, 9, 0, -5); }}><Sticker art={book.heads.you} pins={pins} life={life} /></Pressable>
    </Posed>
  );
});

const Labels = memo(({ i }: { i: number }) => {
  const p = people[i], me = i === YOU, thread = useStore((s) => s.threads[i] ?? NONE), unread = useStore((s) => s.unread);
  const last = [...thread].reverse().find((m) => m.kind === 'text' && !m.me);
  const say = i === 7 ? (unread ? 'Same again today?' : '') : i === CALLUM && thread.length > 3 && last ? last.text : '';
  const half = 24 + say.length * 3.9;
  const eta = useAnimatedStyle(() => {
    const q = headPose(g, i), sc = Math.max(0.001, g.born[i].value);
    return { opacity: c01(g.w[0].value * 1.6 - 0.6) * c01(g.born[i].value), transform: [{ translateX: q.x }, { translateY: q.y + 47 * sc }, { scale: sc }] };
  });
  const talk = useAnimatedStyle(() => {
    const q = headPose(g, i), sc = Math.max(0.001, g.born[i].value);
    return { opacity: c01(g.w[0].value * 1.6 - 0.6) * c01(g.born[i].value), transform: [{ translateX: Math.max(q.x, half) }, { translateY: q.y - 58 * sc }, { scale: sc }] };
  });
  const name = useAnimatedStyle(() => {
    const off = Math.abs(g.slot[i].value - g.f.value) >= 3;
    return { opacity: off ? 0 : c01(g.w[1].value * 2 - 1) * c01(g.rise[i].value), transform: [{ translateX: colX(g, i) }, { translateY: colTop(g, i) + 9 + 3 * focusOf(g, i) }] };
  });
  return (
    <>
      <Centre style={name}><Pill dark={me} size={14}>{p.name}</Pill></Centre>
      {!say && (me || !!p.eta) && <Centre style={eta}><Pill dark={me}>{me ? 'You' : p.eta}</Pill></Centre>}
      {!!say && <Centre style={talk}><Bubble text={say} tail={Math.min(0, p.map[0] - half)} /></Centre>}
    </>
  );
});

const Scrim = memo(() => {
  const on = useStore((s) => s.sheet || s.chat);
  const amount = () => { 'worklet'; return c01(Math.max(b.s.value, c.cs.value)); };
  const tint = useAnimatedStyle(() => ({ opacity: 0.3 * c01(Math.max(b.s.value, c.cs.value)) }));
  return (
    <Pressable accessibilityLabel="Close" pointerEvents={on ? 'auto' : 'none'} style={fill} onPress={() => (get().chat ? closeChat() : closeSheet())}>
      <Blur px={() => { 'worklet'; return 7 * amount(); }} />
      <Animated.View pointerEvents="none" style={[fill, { backgroundColor: '#14141E' }, tint]} />
    </Pressable>
  );
});

/** The badge in the air, then the shockwave in its own outline and the daisy it knocks off. */
const Flying = memo(({ i }: { i: number }) => {
  const at = () => { 'worklet'; return flightPose(g, flight.value, flightFrom.value); };
  return <Posed base={214} pointer="none" at={at}><TwoSided info={badges[i]} turn={() => { 'worklet'; return at().ry; }} /></Posed>;
});
const Landing = memo(({ id }: { id: string }) => {
  const art = book.badges[id];
  const ring = useAnimatedProps(() => { const u = 1 - Math.pow(1 - c01(burst.value * 1.33), 3); return { strokeOpacity: 0.75 * (1 - u), strokeWidth: ((9 * (1 - u) + 2) * 0.5 * 268.8) / (34 + 92 * u) }; });
  const ringAt = () => { 'worklet'; const p = onYou(g, 306, 146), u = 1 - Math.pow(1 - c01(burst.value * 1.33), 3); return { x: p.x, y: p.y, size: 34 + 92 * u, rz: 0, ry: 0, op: burst.value < 1 ? 1 : 0, z: 0 }; };
  const daisyAt = () => {
    'worklet';
    const p = onYou(g, 306, 146), u = burst.value, e = 1 - (1 - u) * (1 - u);
    return { x: p.x - 52 * e, y: p.y - 40 * Math.sin(Math.min(1, u * 1.1) * Math.PI * 0.9) + 34 * u * u, size: 24, rz: -4 * u, ry: 0, op: c01((1 - u) * 3), z: 0 };
  };
  return (
    <>
      <Posed base={126} pointer="none" at={ringAt}><Svg width="100%" height="100%" viewBox={boxOf(art).join(' ')}><APath d={art.sil![0]} fill="none" stroke={art.accent} strokeLinejoin="round" animatedProps={ring} /></Svg></Posed>
      <Posed base={24} pointer="none" at={daisyAt}><Sticker art={book.daisy} /></Posed>
    </>
  );
});
const Flight = memo(() => {
  const flying = useStore((s) => s.flying), burstNo = useStore((s) => s.burst), worn = useStore((s) => s.worn);
  return <>{flying >= 0 && <Flying i={flying} />}{burstNo > 0 && worn && <Landing key={burstNo} id={worn} />}</>;
});

const FakeStatusBar = memo(() => (
  <View pointerEvents="none" style={fill}>
    <View style={{ position: 'absolute', left: 48, top: 23 }}><T size={16.5} w={6} ls={-0.3}>9:41</T></View>
    <View style={{ position: 'absolute', left: 139, top: 14, width: 124, height: 36, borderRadius: 20, backgroundColor: '#000' }} />
    <View style={{ position: 'absolute', left: 281, top: 22 }}><Ico name="signal" size={21} /></View>
    <View style={{ position: 'absolute', left: 308, top: 24 }}><T size={15} ls={-0.3}>5G</T></View>
    <View style={{ position: 'absolute', left: 334, top: 25, width: 26, height: 16, borderRadius: 5, backgroundColor: ink, alignItems: 'center', justifyContent: 'center' }}><T size={11.5} w={7} c="#fff">88</T></View>
    <View style={{ position: 'absolute', left: 133, bottom: 8, width: 136, height: 5, borderRadius: 3, backgroundColor: ink }} />
  </View>
));

/** Everything, on a 402pt-wide stage. Nothing is a separate screen, so anything can fly anywhere. */
const Stage = memo(({ H }: { H: number }) => {
  const life = useLife(), chat = useStore((s) => s.chat), [chatUp, setChatUp] = useState(false);
  if (chat && !chatUp) setChatUp(true);
  useEffect(() => { if (chat || !chatUp) return; const t = setTimeout(() => setChatUp(false), 900); return () => clearTimeout(t); }, [chat, chatUp]);
  useEffect(() => { g.H.value = H; b.H.value = H; c.H.value = H; }, [H]);
  useEffect(enterMap, []);
  useEffect(() => {
    if (!web) return;
    const down = (e: KeyboardEvent) => {
      if (!get().chat || e.metaKey || e.ctrlKey) return;
      const k = e.key === 'Backspace' ? '⌫' : e.key === 'Enter' ? '⏎' : e.key.length === 1 ? e.key : '';
      if (!k) return;
      e.preventDefault(); e.stopPropagation();
      if (get().caps && k.length === 1 && e.key.length === 1) press('⇧');
      press(k);
    };
    window.addEventListener('keydown', down, true); // capture, or a focused button eats Enter
    return () => window.removeEventListener('keydown', down, true);
  }, []);
  return (
    <View style={{ width: 402, height: H, overflow: 'hidden', backgroundColor: page }}>
      <DragSurface>
        <MapPage /><BoardPage /><ChatsPage /><ShopPage H={H} />
        <View pointerEvents="box-none" style={[fill, { zIndex: 0 }]}>{people.map((_, i) => (i === YOU ? <You key={i} life={life} /> : <Head key={i} i={i} />))}</View>
        <View pointerEvents="none" style={fill}>{people.map((_, i) => <Labels key={i} i={i} />)}</View>
      </DragSurface>
      <ShopItems />
      <MapControls life={life} />
      <TabBar H={H} />
      <Scrim />
      <BadgeSheet H={H} />
      <You over life={life} />
      {chatUp && <ChatSheet H={H} />}
      <Flight />
      {web && <FakeStatusBar />}
    </View>
  );
});

/** Fills a phone; on anything wider (web, tablet) draws a phone round it. */
export default function App() {
  const { width, height } = useWindowDimensions(), [ready] = useFonts(FONTS), framed = width >= 520;
  const k = framed ? Math.min(height / 942, width / 470) : width / 402, H = framed ? 874 : height / k;
  useEffect(() => { zoom.value = k; }, [k]);
  const stage = useMemo(() => <Stage H={H} />, [H]);
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, overflow: 'hidden', backgroundColor: framed ? '#E9E9EC' : page, ...(framed ? { alignItems: 'center', justifyContent: 'center' } : null) }}>
      <SystemBar style="dark" />
      {framed ? (
        <View style={{ transform: [{ scale: k }], flexShrink: 0, padding: 8, borderRadius: 66, backgroundColor: '#000', boxShadow: '0px 26px 50px rgba(0,0,32,0.2), 0px 0px 0px 2px #fff' }}><View style={{ borderRadius: 58, overflow: 'hidden' }}>{stage}</View></View>
      ) : <View style={{ width: 402, height: H, transform: [{ scale: k }], transformOrigin: '0% 0%' }}>{stage}</View>}
    </GestureHandlerRootView>
  );
}
