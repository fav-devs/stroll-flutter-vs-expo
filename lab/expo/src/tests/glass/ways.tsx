import { GlassContainer } from 'expo-glass-effect';
import { useEffect, useEffectEvent, useState, type ComponentType, type ReactNode, type RefObject } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';
import { screens } from '../../core/bus';
import { v } from '../../core/facts';
import type { T } from '../../core/T';
import { accent, type ViewRef } from '../../core/ui';
import { visit } from '../ui/shared';
import { router } from 'expo-router';
import { Glass, H, layer, Stage, UIGlass, W, type GlassLook } from './Glass';

/** What a way gets: the stage it has to draw on, and whom to tell when it is over. */
interface Act { t: T; stage: RefObject<ViewRef | null>; done: () => void; fail: (e: unknown) => void }
type Way = ComponentType<{ act: Act }>;
type Shot = (phase: string) => Promise<void>;

function useAct({ t, stage, done, fail }: Act, script: (shot: Shot) => Promise<void>) {
  const go = useEffectEvent(() => { script((phase) => t.shot(phase, stage.current)).then(done, fail); });
  useEffect(() => { go(); }, []);
}

/** Further ways to lose the glass. Each has the stage to itself and is saved as an entry of its own. */
export function useWays(stage: RefObject<ViewRef | null>) {
  const [way, setWay] = useState<ReactNode>(null);
  const play = async (t: T, ways: [name: string, Page: Way, notes: string][]) => {
    for (const [name, Page, notes] of ways) {
      await t.second(name, 'system', `${pack}. ${notes}`, () => new Promise<void>((done, fail) => { setWay(<Page key={name} act={{ t, stage, done, fail }} />); }));
    }
  };
  return { way, play };
}
const pack = v('expo-glass-effect');
const ease = { duration: 600, easing: Easing.inOut(Easing.quad) };

function useFade() {
  const o = useSharedValue(1), style = useAnimatedStyle(() => ({ opacity: o.value }));
  return { o, style };
}

/** Shows the glass as it should be, takes it away, and lets Reanimated bring its parent in. */
const entering = (animation: typeof FadeIn | typeof ZoomIn): Way => function Entering({ act }) {
  const [at, setAt] = useState<'plain' | 'off' | 'in'>('plain');
  useAct(act, async (shot) => {
    const { t } = act;
    await t.sleep(700); await shot('before');
    setAt('off'); await t.sleep(300);
    setAt('in'); await t.sleep(1500); await shot('after');
  });
  return (
    <Stage ref={act.stage}>
      {at === 'plain' && <View style={layer} collapsable={false}><Glass /></View>}
      {at === 'in' && <Animated.View style={layer} entering={animation.duration(600)}><Glass /></Animated.View>}
    </Stage>
  );
};

/** The parent stays, invisible, and the glass comes into it later. */
const late = (inside: (glass: ReactNode) => ReactNode): Way => function Late({ act }) {
  const { o, style } = useFade(), [on, setOn] = useState(true);
  useAct(act, async (shot) => {
    const { t } = act;
    await t.sleep(700); await shot('before');
    setOn(false); o.value = 0; await t.sleep(400);
    setOn(true); await t.sleep(300);
    o.value = withTiming(1, ease); await t.sleep(1300); await shot('after');
  });
  return <Stage ref={act.stage}><Animated.View style={[layer, style]}>{on && inside(<Glass />)}</Animated.View></Stage>;
};
const contained = (glass: ReactNode) => <GlassContainer spacing={20} style={layer}>{glass}</GlassContainer>;

/** The glass gets its second look while its parent is invisible. `before` shows that second look. */
const changed = (first: GlassLook, then: GlassLook): Way => function Changed({ act }) {
  const { o, style } = useFade(), [look, setLook] = useState(then);
  useAct(act, async (shot) => {
    const { t } = act;
    await t.sleep(700); await shot('before');
    setLook(first); await t.sleep(700);
    o.value = withTiming(0, ease); await t.sleep(700);
    setLook(then); await t.sleep(300); await shot('gone');
    o.value = withTiming(1, ease); await t.sleep(1200); await shot('after');
  });
  return <Stage ref={act.stage}><Animated.View style={[layer, style]}><Glass {...look} /></Animated.View></Stage>;
};

/** The parent of the glass fades to nothing with a GlassContainer in between. */
function FadeContainer({ act }: { act: Act }) {
  const { o, style } = useFade();
  useAct(act, async (shot) => {
    const { t } = act;
    await t.sleep(700); await shot('before');
    o.value = withTiming(0, ease); await t.sleep(700); await shot('gone');
    o.value = withTiming(1, ease); await t.sleep(1200); await shot('after');
  });
  return <Stage ref={act.stage}><Animated.View style={[layer, style]}>{contained(<Glass />)}</Animated.View></Stage>;
}

const box: ViewStyle = { position: 'absolute', left: (W - 240) / 2, top: (H - 120) / 2, width: 240, height: 120 };
const dot = (i: number): ViewStyle => ({ position: 'absolute', left: 20 + (i % 6) * 34, top: 24 + Math.floor(i / 6) * 40, width: 20, height: 20 });
/** Six pieces of glass lie each in a plain view. React Native keeps those views for reuse, and twelve new ones inside the next glass draw on them. */
function Recycled({ act }: { act: Act }) {
  const { o, style } = useFade(), [at, setAt] = useState<'plain' | 'small' | 'off' | 'in'>('plain'), [round, setRound] = useState(0);
  useAct(act, async (shot) => {
    const { t } = act;
    await t.sleep(700); await shot('before');
    for (let i = 0; i < 3; i++) {
      setAt('off'); await t.sleep(150);
      o.value = 1; setRound(i); setAt('small'); await t.sleep(500);
      setAt('off'); o.value = 0; await t.sleep(200);
      setAt('in'); await t.sleep(200);
      o.value = withTiming(1, ease); await t.sleep(900);
    }
    await t.sleep(500); await shot('after');
  });
  const content = (
    <View style={box}><UIGlass style={StyleSheet.absoluteFill}>{Array.from({ length: 12 }, (_, i) => <View key={i} collapsable={false} style={dot(i)} />)}</UIGlass></View>
  );
  return (
    <Stage ref={act.stage}>
      <Animated.View style={[layer, style]}>
        {at === 'small' && Array.from({ length: 6 }, (_, i) => <View key={`${round} ${i}`} collapsable={false} style={{ position: 'absolute', left: 20 + i * 54, top: 20, width: 48, height: 48 }}><UIGlass radius={16} style={StyleSheet.absoluteFill} /></View>)}
        {(at === 'plain' || at === 'in') && content}
      </Animated.View>
    </Stage>
  );
}

function Hidden({ act }: { act: Act }) {
  const [on, setOn] = useState(true);
  useAct(act, async (shot) => {
    const { t } = act;
    await t.sleep(700); await shot('before');
    for (let i = 0; i < 3; i++) { setOn(false); await t.sleep(300); setOn(true); await t.sleep(300); }
    await t.sleep(800); await shot('after');
  });
  return <Stage ref={act.stage}><View collapsable={false} style={[layer, { display: on ? 'flex' : 'none' }]}><Glass /></View></Stage>;
}

/** Shrinks the parent of the glass to nothing and lets it grow again. `moving` also throws it about and clips it with round corners. */
const shrinking = (moving: boolean): Way => function Shrinking({ act }) {
  const x = useSharedValue(0), s = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { scale: s.value }] }));
  useAct(act, async (shot) => {
    const { t } = act, spring = { duration: 500, dampingRatio: 0.7 };
    await t.sleep(700); await shot('before');
    if (moving) { x.value = withSequence(withSpring(130, spring), withSpring(-130, spring), withSpring(0, spring)); await t.sleep(1700); }
    s.value = withTiming(0, ease); if (moving) x.value = withTiming(90, ease);
    await t.sleep(900); await shot('gone');
    s.value = withSpring(1, spring); if (moving) x.value = withSpring(0, spring);
    await t.sleep(1500); s.value = 1; x.value = 0; await shot('after');
  });
  return (
    <Stage ref={act.stage}>
      {moving ? (
        <Animated.View style={[{ position: 'absolute', left: 40, top: 130, width: 280, height: 160, borderRadius: 60, overflow: 'hidden' }, style]}>
          <View style={{ position: 'absolute', left: -40, top: -130, width: W, height: H }}><Glass /></View>
        </Animated.View>
      ) : <Animated.View style={[layer, style]}><Glass /></Animated.View>}
    </Stage>
  );
};

/** Opens a screen with glass on it three times. The pictures are from the first and from the last time. */
const pushed = (how: 'fade' | 'fade_from_bottom' | 'modal'): Way => function Pushed({ act }) {
  useAct(act, async () => {
    const { t } = act;
    await t.sleep(300);
    for (let i = 0; i < 3; i++) {
      await visit(t, `/x/glass?how=${how}`, 1100);
      if (i !== 1) await t.shot(i ? 'after' : 'before', screens.stage);
      router.back();
      await t.sleep(900);
    }
  });
  return <Stage ref={act.stage} />;
};

/** The glass stays on its screen while another one is pushed over it and taken away again. */
function Covered({ act }: { act: Act }) {
  useAct(act, async (shot) => {
    const { t } = act;
    await t.sleep(700); await shot('before');
    for (let i = 0; i < 3; i++) { await visit(t, '/x/next'); router.back(); await t.sleep(900); }
    await t.sleep(300); await shot('after');
  });
  return <Stage ref={act.stage}><Glass /></Stage>;
}

type Ways = [string, Way, string][];
const late1 = 'The parent is there at opacity 0 before the glass comes, then Reanimated fades it in';
const guard = 'A change of a prop sets the effect again (updateEffect in GlassView.swift) without a look at the opacity';
export const ways: Record<'mount' | 'fade' | 'remount' | 'screen' | 'move' | 'scale', Ways> = {
  mount: [
    ['entering', entering(FadeIn), 'The parent comes in with entering={FadeIn} of Reanimated'],
    ['zoom', entering(ZoomIn), 'The parent comes in with entering={ZoomIn} of Reanimated, which begins at scale 0'],
    ['late', late((glass) => glass), late1],
    ['container', late(contained), `${late1}. The glass is in a GlassContainer, which sets its own effect without a look at the opacity`],
  ],
  fade: [
    ['changed', changed({}, { tint: accent }), `The tint changes while the parent is at opacity 0. ${guard}`],
    ['changed-style', changed({ variant: 'clear' }, { variant: 'regular' }), `glassEffectStyle goes from clear to regular while the parent is at opacity 0. ${guard}`],
    ['changed-scheme', changed({ scheme: 'light' }, { scheme: 'dark' }), `colorScheme goes from light to dark while the parent is at opacity 0. ${guard}`],
    ['changed-touch', changed({}, { interactive: true }), `isInteractive goes on while the parent is at opacity 0. That first clears the effect, then sets it again. ${guard}`],
    ['container', FadeContainer, 'The glass is in a GlassContainer, and the parent of both fades'],
  ],
  remount: [
    ['recycled', Recycled, 'Three times the parents of six pieces of glass are thrown away and new views are made inside another glass, which then fades in (the case of PR 52000)'],
    ['hidden', Hidden, 'The parent goes to display none and back three times'],
  ],
  screen: [
    ['push', pushed('fade'), 'The glass is on a screen of the native stack with animation fade, opened three times'],
    ['push-bottom', pushed('fade_from_bottom'), 'The glass is on a screen of the native stack with animation fade_from_bottom, opened three times'],
    ['push-modal', pushed('modal'), 'The glass is on a screen with presentation modal, opened three times'],
    ['covered', Covered, 'The glass is on the screen below, which leaves the window each of the three times another screen covers it'],
  ],
  move: [['gesture', shrinking(true), 'Reanimated moves the parent, shrinks it to scale 0 and brings it back. The parent has borderRadius and overflow hidden']],
  scale: [['zero', shrinking(false), 'Reanimated shrinks the parent to scale 0 and brings it back']],
};
