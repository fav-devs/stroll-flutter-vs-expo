import { LinearGradient } from 'expo-linear-gradient';
import { memo, ReactNode, useEffect, useMemo } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, interpolateColor, SharedValue, useAnimatedReaction, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { Blur } from './Blur';
import { book, Ico, Life, Picture, Sticker } from './art';
import { dragEnd, dragStart, F, fill, grey, ink, lime, page, Pill, Posed, Round, soft, T, Tap } from './ui';
import {
  b, budget, c, c01, CALLUM, camH, colTop, colX, dropItem, focusOf, g, go, goTab, holdItem, Item, items, lastLine, lerp, openChat, people, pinsFor, pose,
  RANK, recentre, setPeriod, stall, standing, tapItem, toggleFree, undress, useStore, YOU, zoom,
} from './world';

export const usePins = () => { const worn = useStore((s) => s.worn), on = useStore((s) => s.on); return useMemo(() => pinsFor(worn, on), [worn, on]); };

/** One of the four pages; fades with its weight, costs nothing when away. */
const Page = ({ i, children }: { i: number; children: ReactNode }) => {
  const st = useAnimatedStyle(() => ({ opacity: c01(g.w[i].value), display: g.w[i].value > 0.01 ? 'flex' : 'none' }));
  const here = useStore((s) => s.tab === i);
  return <Animated.View pointerEvents={here ? 'box-none' : 'none'} style={[fill, st]}>{children}</Animated.View>;
};
const Move = ({ to, style, children, pointer = 'box-none' }: { to: () => ViewStyle; style?: ViewStyle; children?: ReactNode; pointer?: 'none' | 'box-none' }) => (
  <Animated.View pointerEvents={pointer} style={[{ position: 'absolute' }, style, useAnimatedStyle(to)]}>{children}</Animated.View>
);
const abs = (left: number, top: number, rest: ViewStyle = {}): ViewStyle => ({ position: 'absolute', left, top, ...rest });
const right = (r: number, top: number): ViewStyle => ({ position: 'absolute', right: r, top });

/** One drag surface behind every page: pans the map, scrolls the podium. */
export const DragSurface = ({ children }: { children: ReactNode }) => {
  const pan = usePanGesture({
    minDistance: 6,
    onActivate: () => { 'worklet'; scheduleOnRN(dragStart); },
    onUpdate: (e) => {
      'worklet';
      const dx = e.changeX / zoom.value, dy = e.changeY / zoom.value;
      if (g.tab.value === 0) {
        g.panX.value = Math.min(165, Math.max(-155, g.panX.value + dx));
        g.panY.value = Math.min(145, Math.max(-120, g.panY.value + dy));
      } else if (g.tab.value === 1) g.f.value = Math.min(7.35, Math.max(-0.35, g.f.value - dx / 112));
    },
    onDeactivate: (e) => {
      'worklet';
      const vx = e.velocityX / zoom.value, vy = e.velocityY / zoom.value;
      if (g.tab.value === 0) {
        const fling = (v: number) => ({ stiffness: 70, damping: 16, mass: 1, velocity: v });
        g.panX.value = withSpring(Math.min(150, Math.max(-140, g.panX.value + vx * 0.16)), fling(vx));
        g.panY.value = withSpring(Math.min(130, Math.max(-105, g.panY.value + vy * 0.16)), fling(vy));
      } else if (g.tab.value === 1) {
        const v = -vx / 112;
        g.f.value = withSpring(Math.min(7, Math.max(0, Math.round(g.f.value + v * 0.22))), { stiffness: 110, damping: 18, mass: 1, velocity: v });
      }
    },
    onFinalize: () => { 'worklet'; scheduleOnRN(dragEnd); },
  });
  return <GestureDetector gesture={pan}><View collapsable={false} style={fill}>{children}</View></GestureDetector>;
};

// ───────── map
const MapArt = memo(() => (
  <>
    <View style={fill}><Picture art={book.map} /></View>
    <View style={abs(400, 314, { width: 54, height: 54 })}><Picture art={book.boathouse} /></View>
    <View style={abs(424, 552, { width: 54, height: 54 })}><Picture art={book.bandstand} /></View>
    <View style={abs(542, 620, { width: 48, height: 48 })}><Picture art={book.cart} /></View>
  </>
));
export const MapPage = memo(() => (
  <>
    <Page i={0}>
      <Move pointer="none" style={{ left: -170, top: -150, width: 730, height: 1160 }} to={() => { 'worklet'; return { transform: [{ translateX: g.panX.value }, { translateY: g.panY.value }, { scale: 1 + (1 - c01(g.w[0].value)) * 0.05 }] }; }}><MapArt /></Move>
      <LinearGradient pointerEvents="none" colors={['rgba(246,246,249,0.95)', 'rgba(246,246,249,0)']} style={abs(0, 0, { right: 0, height: 130 })} />
      <LinearGradient pointerEvents="none" colors={['rgba(241,241,245,0)', 'rgba(241,241,245,0.9)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 170 }} />
    </Page>
    <Blur px={() => { 'worklet'; const v = c01(g.w[0].value); return v < 0.01 ? 0 : (1 - v) * 9; }} />
  </>
));

const FreeButton = ({ life }: { life: Life }) => {
  const free = useStore((s) => s.free), pins = usePins(), t = useSharedValue(1), ping = useSharedValue(0);
  useEffect(() => { t.value = withTiming(free ? 1 : 0, { duration: 260 }); }, [free, t]);
  useEffect(() => { ping.value = withRepeat(withTiming(1, { duration: 2200, easing: Easing.linear }), -1); }, [ping]);
  const rim = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(t.value, [0, 1], ['#CFD4C7', '#9CC626']) }));
  const face = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(t.value, [0, 1], ['#DCDCE2', lime]) }));
  const wave = useAnimatedStyle(() => ({ opacity: 0.28 * (1 - ping.value) * t.value, transform: [{ scale: Math.max(0.001, ping.value) }] }));
  return (
    <Tap name="I’m free" on={toggleFree}>
      <Animated.View style={[{ width: 172, height: 51, borderRadius: 30, paddingBottom: 4 }, rim]}>
        <Animated.View style={[{ flex: 1, borderRadius: 30, overflow: 'hidden' }, face]}>
          <Animated.View style={[abs(18, -106, { width: 260, height: 260, borderRadius: 130, backgroundColor: '#fff' }), wave]} />
          <View style={abs(22, 12)}><T size={17} w={6} c="#2B3510" ls={-0.3}>{free ? 'I’m free' : 'I’m busy'}</T></View>
          <View style={[right(0, 0), { width: 47, height: 47 }]}><Sticker art={book.heads.you} pins={pins} life={life} /></View>
          <View style={abs(0, 0)}><Svg width={172} height={47}><Path d="M6 19Q10 7 22 6L33 6M40 6L41 6" fill="none" stroke="#fff" strokeOpacity={0.85} strokeWidth={2.6} strokeLinecap="round" /></Svg></View>
        </Animated.View>
      </Animated.View>
    </Tap>
  );
};
export const MapControls = memo(({ life }: { life: Life }) => (
  <Move style={{ left: 16, right: 16, top: 62, height: 54, flexDirection: 'row', justifyContent: 'space-between' }} to={() => { 'worklet'; return { transform: [{ translateY: -(1 - c01(g.w[0].value)) * 130 }] }; }}>
    <FreeButton life={life} />
    <Round icon="nav" name="Recentre" size={48} color="#fff" shadow on={recentre} />
  </Move>
));

export const Bubble = ({ text, tail }: { text: string; tail: number }) => (
  <View style={{ alignItems: 'center' }}>
    <Pill w={4} size={15}>{text}</Pill>
    <View style={{ marginTop: -1, transform: [{ translateX: tail }] }}><Svg width={14} height={8}><Path d="M0 0L14 0L8 7Q7 8 6 7Z" fill="#fff" /></Svg></View>
  </View>
);

// ───────── leaderboard
const Column = memo(({ i }: { i: number }) => {
  const p = people[i], me = i === YOU, period = useStore((s) => s.period), km = p.km[period];
  const box = useAnimatedStyle(() => {
    const fo = focusOf(g, i), wd = 95 + 25 * fo, x = colX(g, i);
    return { width: wd, backgroundColor: interpolateColor(fo, [0, 1], [p.pale, p.color]), display: x < -80 || x > 480 ? 'none' : 'flex', transform: [{ translateX: x - wd / 2 }, { translateY: colTop(g, i) }] };
  });
  const num = useAnimatedStyle(() => {
    const fo = focusOf(g, i);
    return { opacity: me ? 0.9 : lerp(0.85, 0.55, fo), color: me ? p.num : interpolateColor(fo * 0.35, [0, 1], [p.num, '#1A1A2A']), transform: [{ translateY: 2 * fo }, { scale: (38 + 11 * fo) / 49 }] };
  });
  const kms = useAnimatedStyle(() => {
    const fo = focusOf(g, i), quiet = interpolateColor(0.55, [0, 1], [p.num, '#55555F']);
    return { color: interpolateColor(fo, [0, 1], [quiet, me || p.id === 'tola' ? ink : '#FFFFFF']), transform: [{ translateY: 16.2 * fo }, { scale: (15 + 2.3 * fo) / 17.3 }] };
  });
  return (
    <Animated.View style={[abs(0, 0, { height: 900, borderTopLeftRadius: 38, borderTopRightRadius: 38 }), box]}>
      <Tap name={`${p.name} column`} scale={1} on={() => go(g.f, RANK[period][i], 110, 18)} style={{ flex: 1 }}>
        <Animated.Text selectable={false} style={[abs(-40, 34, { right: -40 }), { textAlign: 'center', fontFamily: F.n, fontSize: 49, lineHeight: 58.8, transformOrigin: '50% 0%' }, num]}>{8 - RANK[period][i]}</Animated.Text>
        <Animated.Text selectable={false} style={[abs(-40, 81, { right: -40 }), { textAlign: 'center', fontFamily: F[6], fontSize: 17.3, lineHeight: 20.8, letterSpacing: -0.2, transformOrigin: '50% 0%' }, kms]}>{km >= 100 ? Math.round(km) : km.toFixed(1)} km</Animated.Text>
      </Tap>
    </Animated.View>
  );
});
const Seg = () => {
  const period = useStore((s) => s.period), x = useSharedValue(0);
  useEffect(() => { x.value = withSpring(period, { stiffness: 260, damping: 22, mass: 1 }); }, [period, x]);
  return (
    <View style={abs(18, 139, { width: 233, height: 37, padding: 2, borderRadius: 20, backgroundColor: '#E8E8EC', flexDirection: 'row' })}>
      <Move style={{ left: 2, top: 2, width: 77, height: 33, borderRadius: 18, backgroundColor: '#fff', ...soft }} to={() => { 'worklet'; return { transform: [{ translateX: 76 * x.value }] }; }} />
      {['Week', 'Month', 'Year'].map((t, i) => (
        <Tap key={t} name={t} on={() => setPeriod(i)} style={{ flex: 1 }}><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><T size={15} c={period === i ? ink : grey} ls={-0.1}>{t}</T></View></Tap>
      ))}
    </View>
  );
};
export const BoardPage = memo(() => {
  const period = useStore((s) => s.period);
  return (
    <Page i={1}>
      <LinearGradient pointerEvents="none" colors={['#FAFAFC', page]} style={fill} />
      <Move pointer="none" style={{ left: -40, top: 120, width: 760, height: 420 }} to={() => { 'worklet'; return { transform: [{ translateX: -g.f.value * 22 }, { translateY: camH(g) * 0.1575 }] }; }}><Picture art={book.hillsBack} /></Move>
      <Move pointer="none" style={{ left: -60, top: 110, width: 980, height: 420 }} to={() => { 'worklet'; return { transform: [{ translateX: -g.f.value * 48 }, { translateY: camH(g) * 0.27 }] }; }}><Picture art={book.hillsFront} /></Move>
      {people.map((_, i) => <Column key={i} i={i} />)}
      <LinearGradient pointerEvents="none" colors={['rgba(241,241,245,0)', 'rgba(241,241,245,0.72)', page]} locations={[0, 0.55, 0.9]} style={abs(0, 470, { right: 0, height: 176 })} />
      <View pointerEvents="none" style={abs(0, 645, { right: 0, bottom: 0, backgroundColor: page })} />
      <Move style={{ left: 23, top: 66 }} to={() => { 'worklet'; return { transform: [{ translateY: -(1 - c01(g.w[1].value)) * 24 }] }; }}><T size={34} w={8} ls={-1.5}>Leaderboard</T></Move>
      <Move style={{ left: 24, top: 106 }} to={() => { 'worklet'; return { transform: [{ translateY: -(1 - c01(g.w[1].value)) * 16 }] }; }}><T size={15.5} w={4} c={grey} ls={-0.1}>{standing(period)}</T></Move>
      <View style={right(20, 63)}><Round icon="signal" name="Standings" on={() => goTab(1)} /></View>
      <Seg />
    </Page>
  );
});

// ───────── chats
export const Dot = ({ n, size = 18 }: { n: string; size?: number }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#FF5A2A', alignItems: 'center', justifyContent: 'center' }}><T size={size * 0.62} w={6} c="#fff">{n}</T></View>
);
const Story = memo(({ i }: { i: number }) => (
  <View style={{ width: 69, height: 69, borderRadius: 35, borderWidth: 2.6, borderColor: '#36A9F5', padding: 3 }}>
    <View style={{ flex: 1, borderRadius: 30, overflow: 'hidden', backgroundColor: '#D5E3CC' }}>
      <View style={abs(0, 0, { right: 0, height: 24, backgroundColor: '#DCEAF2' })} />
      <View style={abs(14, -5, { width: 30, height: 30 })}><Picture art={[book.boathouse, book.bandstand, book.cart][i % 3]} /></View>
      <View style={abs(4, 7, { width: 53, height: 53 })}><Sticker art={book.heads[people[i].id]} mood={i === CALLUM ? 'happy' : 'n'} /></View>
    </View>
  </View>
));
const Slide = ({ lag, style, children }: { lag: number; style: ViewStyle; children: ReactNode }) => (
  <Move style={style} to={() => { 'worklet'; return { transform: [{ translateY: (1 - g.w[2].value) * lag }] }; }}>{children}</Move>
);
export const ChatsPage = memo(() => {
  const threads = useStore((s) => s.threads), unread = useStore((s) => s.unread);
  return (
    <Page i={2}>
      <LinearGradient pointerEvents="none" colors={['#F6F6F9', '#EFF4EC', '#EAF1F6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
      <View style={abs(23, 68)}><T size={34} w={8} ls={-1.5}>Chats</T></View>
      <View style={right(18, 63)}><Round icon="plus" name="New chat" color={lime} on={() => openChat(CALLUM)} /></View>
      {[7, 4, 1, 3].map((i, n) => (
        <Slide key={i} lag={40 + n * 26} style={{ left: 88 + n * 75.8, top: 126, width: 72 }}>
          <Tap name={`Story ${people[i].name}`} on={() => openChat(i, pose(124 + n * 75.8, 160, 56))}><View style={{ alignItems: 'center', gap: 5 }}><Story i={i} /><T size={13.5} ls={-0.2}>{people[i].name}</T></View></Tap>
        </Slide>
      ))}
      <View style={abs(21, 131, { width: 58, height: 58, borderRadius: 29, backgroundColor: '#E6E6EA' })} />
      <View style={abs(14, 201, { width: 72, alignItems: 'center' })}><T size={13.5} ls={-0.2}>You</T></View>
      {[3, 7, 6, 4].map((i, n) => {
        const hot = i === 7 && unread > 0;
        return (
          <Slide key={i} lag={70 + n * 34} style={{ left: 9, right: 9, top: people[i].row - 34, height: 68 }}>
            <Tap name={people[i].name} on={() => openChat(i)} style={{ flex: 1 }}>
              <View style={{ flex: 1, borderRadius: 34, backgroundColor: '#fff' }}>
                <View style={abs(80, 12)}><T size={17} w={6} ls={-0.3}>{people[i].name}</T></View>
                <View style={right(18, 14)}><T size={14.5} w={4} c={hot ? ink : grey}>{people[i].time}</T></View>
                <View style={abs(80, 35, { width: 250 })}><T size={15.5} w={hot ? 5 : 4} c={hot ? ink : grey} ls={-0.1}>{lastLine(i, threads)}</T></View>
                {hot && <View style={right(16, 35)}><Dot n="1" size={21} /></View>}
              </View>
            </Tap>
          </Slide>
        );
      })}
      <Slide lag={120} style={{ left: 23, top: 537 }}><T size={21} w={7} ls={-0.7}>Free near you</T></Slide>
      {[0, 5, 1].map((i, n) => (
        <Slide key={i} lag={150 + n * 40} style={{ left: 10, right: 10, top: people[i].row - 34, height: 68 }}>
          <Tap name={people[i].name} on={() => openChat(i)} style={{ flex: 1 }}>
            <View style={abs(82, 13)}><T size={17} w={6} ls={-0.3}>{people[i].name}</T></View>
            <View style={right(18, 15)}><T size={14.5} w={4} c={grey}>{people[i].time}</T></View>
            <View style={abs(82, 36)}><T size={15.5} w={4} c={grey} ls={-0.1}>{lastLine(i, threads)}</T></View>
          </Tap>
        </Slide>
      ))}
    </Page>
  );
});

// ───────── shop
const Part = ({ k, i, dy = 0, drop }: { k: string; i: number; dy?: number; drop?: boolean }) => (
  <Move pointer="none" style={{ left: 0, top: 150, width: 402, height: 330, transformOrigin: drop ? '50% 76%' : '50% 50%' }}
    to={() => { 'worklet'; const t = stall[i].value; return { opacity: c01(t * 3), transform: [{ translateY: dy * (1 - t) }, { scaleY: drop ? Math.max(0.01, t) : 1 }] }; }}>
    <Picture art={book.stall[k]} />
  </Move>
);
export const ShopPage = memo(({ H }: { H: number }) => {
  const on = useStore((s) => s.on), any = Object.values(on).includes(2);
  return (
    <Page i={3}>
      <LinearGradient pointerEvents="none" colors={[page, '#ECECF1']} style={fill} />
      <View style={abs(23, 66)}><T size={34} w={8} ls={-1.5}>Shop</T></View>
      <View style={abs(24, 106, { flexDirection: 'row' })}><T size={15.5} w={6}>{Math.max(0, budget(on)).toFixed(1)}</T><T size={15.5} w={4} c={grey}>{'\u00A0km to spend'}</T></View>
      <View style={right(20, 63)}><Round icon="ticket" name="Take everything off" on={undress} /></View>
      <Part k="hills" i={0} dy={90} /><Part k="grass" i={1} dy={200} /><Part k="curtain" i={4} drop /><Part k="posts" i={3} dy={120} />
      <Part k="lights" i={6} dy={-20} /><Part k="counter" i={2} dy={170} /><Part k="awning" i={5} dy={-210} />
      <View style={abs(0, 744 + H - 874, { right: 0, alignItems: 'center' })}><T size={15} w={4} c={grey} ls={-0.1}>{any ? 'Looking sharp. Tap the stall to swap.' : 'Tap or drag something onto your face'}</T></View>
    </Page>
  );
});
const BASE: Record<string, number> = { phones: 240 };
const Goods = memo(({ it }: { it: Item }) => {
  const worn = useStore((s) => s.on[it.id] === 2), lean = useSharedValue(0);
  useAnimatedReaction(() => it.x.value, (x, was) => { lean.value = lean.value * 0.8 + (was === null ? 0 : (x - was) * 0.005); });
  const pan = usePanGesture({
    enabled: !worn, minDistance: 5,
    onActivate: () => { 'worklet'; scheduleOnRN(dragStart); scheduleOnRN(holdItem, it.id); },
    onUpdate: (e) => { 'worklet'; it.x.value += e.changeX / zoom.value; it.y.value += e.changeY / zoom.value; },
    onDeactivate: () => { 'worklet'; scheduleOnRN(dropItem, it.id); },
    onFinalize: () => { 'worklet'; scheduleOnRN(dragEnd); },
  });
  const tag = useAnimatedStyle(() => ({ opacity: c01(g.w[3].value), transform: [{ translateX: it.shake.value * 14 }, { scale: Math.max(0.001, it.show.value) }, { rotate: `${((it.tagX % 3) - 1) * 0.035}rad` }] }));
  const paper = useAnimatedStyle(() => ({ backgroundColor: Math.abs(it.shake.value) > 0.02 ? '#FFD9CF' : worn ? lime : '#FFFFFF' }));
  return (
    <>
      <Animated.View style={[abs(it.tagX - 44, 419, { width: 88, height: 30, alignItems: 'center' }), tag]}>
        <Tap name={`${it.id} price`} on={() => tapItem(it)}>
          <Animated.View style={[{ paddingHorizontal: 9, paddingVertical: 5, borderRadius: 9 }, soft, paper]}><T size={15} w={6} ls={-0.4}>{worn ? 'Worn' : `${book.items[it.id].price} km`}</T></Animated.View>
        </Tap>
      </Animated.View>
      <Posed base={BASE[it.id] ?? 160} at={() => { 'worklet'; return pose(it.x.value + it.shake.value * 14, it.y.value - (1 - it.show.value) * 60, it.sz.value * Math.max(0, it.show.value), { op: worn ? 0 : c01(g.w[3].value), rz: lean.value }); }}>
        <GestureDetector gesture={pan}><View collapsable={false} style={{ flex: 1 }}><Tap name={it.id} on={() => tapItem(it)} style={{ flex: 1 }}><Sticker art={book.items[it.id]} /></Tap></View></GestureDetector>
      </Posed>
    </>
  );
});
export const ShopItems = memo(() => {
  const st = useAnimatedStyle(() => ({ display: g.w[3].value > 0.05 ? 'flex' : 'none' })), here = useStore((s) => s.tab === 3);
  return <Animated.View pointerEvents={here ? 'box-none' : 'none'} style={[fill, st]}>{items.map((it) => <Goods key={it.id} it={it} />)}</Animated.View>;
});

// ───────── tab bar
const tabs = [['pin', 'Map'], ['bars', 'Leaderboard'], ['chat', 'Chats'], ['shop', 'Shop']];
const TabItem = memo(({ i, badge }: { i: number; badge: number }) => {
  const [icon, name] = tabs[i];
  const lit = useAnimatedStyle(() => ({ opacity: c01(g.w[i].value) }));
  const text = useAnimatedStyle(() => ({ color: interpolateColor(c01(g.w[i].value), [0, 1], [grey, ink]) }));
  return (
    <Tap name={name} on={() => goTab(i)} style={{ width: 88 }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
        <View style={{ width: 44, height: 24, alignItems: 'center' }}>
          <Ico name={icon} size={23} color="#8F8F98" />
          <Animated.View style={[abs(10.5, 0), lit]}><Ico name={icon} size={23} /></Animated.View>
          {badge > 0 && <View style={right(1, -5)}><Dot n={`${badge}`} /></View>}
        </View>
        <Animated.Text selectable={false} style={[{ fontFamily: F[5], fontSize: 12, lineHeight: 14.4, letterSpacing: -0.1 }, text]}>{name}</Animated.Text>
      </View>
    </Tap>
  );
});
export const TabBar = memo(({ H }: { H: number }) => {
  const fresh = useStore((s) => s.unread + ((s.threads[CALLUM]?.length ?? 0) > 5 && s.tab !== 2 ? 1 : 0));
  return (
    <Move style={{ left: 20, right: 20, top: 784 + H - 874, height: 63, borderRadius: 32, backgroundColor: 'rgba(255,255,255,0.97)', ...soft }} to={() => { 'worklet'; return { transform: [{ translateY: Math.max(b.s.value, c.cs.value) * 120 }] }; }}>
      {/* the pill slides between tabs with the page weights */}
      <Move style={{ left: 5, top: 5, width: 88, height: 53, borderRadius: 27, backgroundColor: '#ECECEF' }}
        to={() => { 'worklet'; const [a, d, e, f] = g.w.map((v: SharedValue<number>) => v.value); return { transform: [{ translateX: (88 * (d + 2 * e + 3 * f)) / (a + d + e + f || 1) }] }; }} />
      <View style={[StyleSheet.absoluteFill, { left: 5, flexDirection: 'row' }]}>{tabs.map((_, i) => <TabItem key={i} i={i} badge={i === 2 ? fresh : 0} />)}</View>
    </Move>
  );
});
