import * as Battery from 'expo-battery';
import * as Clipboard from 'expo-clipboard';
import * as Device from 'expo-device';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Dimensions, PixelRatio, Platform, Pressable, View } from 'react-native';
import Animated, { SensorType, useAnimatedSensor, useAnimatedStyle, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ios, v, web } from '../core/facts';
import type { Defs } from '../core/model';
import { sized } from '../core/sized';
import { useScript, useT } from '../core/T';
import { accent, Btn, Center, Txt, useColors } from '../core/ui';
import { frame, say } from '../core/wait';

function Clip() {
  const [text, setText] = useState('');
  useScript(async (t) => {
    if (web && !navigator.clipboard) t.unsupported('a browser gives the clipboard only to pages on https or localhost');
    const wanted = `Lab Expo ${t.run}`;
    await Clipboard.setStringAsync(wanted);
    const got = await Clipboard.getStringAsync();
    setText(got);
    t.metric('ok', got === wanted ? 1 : 0);
    if (got !== wanted) throw new Error('the clipboard gave another text');
  });
  return <Center><Txt dim>{text}</Txt></Center>;
}

function Info() {
  const insets = useSafeAreaInsets(), [list, setList] = useState<[string, string | null][]>([]);
  useScript(async (t) => {
    const { width, height } = Dimensions.get('screen'), low = web ? null : await Battery.isLowPowerModeEnabledAsync().catch(() => null);
    const gaps: number[] = [];
    for (let i = 0, last = await frame(); i < 40; i++) { const now = await frame(); gaps.push(now - last); last = now; }
    const usual = gaps.sort((a, b) => a - b)[20];
    const facts: [string, string | null][] = [
      ['Model', Device.modelName ?? (web ? navigator.platform || null : null)], ['System', web ? navigator.userAgent : `${Device.osName} ${Device.osVersion}`],
      ['Screen', `${Math.round(width)} × ${Math.round(height)}`], ['Scale', String(PixelRatio.get())], ['Refresh rate', null],
      ['Safe areas', `top ${insets.top}, bottom ${insets.bottom}, left ${insets.left}, right ${insets.right}`],
      ['Low power mode', low === null ? null : low ? 'on' : 'off'], ['Reduce motion', (await AccessibilityInfo.isReduceMotionEnabled()) ? 'on' : 'off'],
    ];
    setList(facts);
    t.metric('known', facts.filter(([, x]) => x !== null).length);
    t.note(`${facts.map(([k, x]) => `${k}: ${x ?? 'not known'}`).join('. ')}. There is no call for the refresh rate; frames now come about every ${usual.toFixed(1)} ms`);
  });
  return <View style={{ padding: 20, gap: 12 }}>{list.map(([k, x]) => <View key={k}><Txt size={13} dim>{k}</Txt><Txt>{x ?? 'not known'}</Txt></View>)}</View>;
}

function Notify() {
  const t = useT(), [said, setSaid] = useState('The app can also be left before it comes.');
  const send = async () => {
    try {
      const N = await import('expo-notifications');
      N.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
      if (!(await N.requestPermissionsAsync()).granted) { setSaid('No permission.'); t.finish('skip', 'no permission for notifications'); return; }
      const got = N.addNotificationReceivedListener(() => { got.remove(); setSaid('It came.'); t.finish('pass'); });
      await N.scheduleNotificationAsync({ content: { title: 'Lab Expo', body: 'This came from the app itself.', sound: true }, trigger: { type: N.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3 } });
      setSaid('Sent. It comes in 3 seconds.');
    } catch (e) { setSaid(say(e)); t.finish('fail', say(e)); }
  };
  return <Center><Btn onPress={send}>Send in 3 seconds</Btn><Txt dim style={{ textAlign: 'center' }}>{said}</Txt></Center>;
}

function Face() {
  const t = useT(), [said, setSaid] = useState('');
  const ask = async () => {
    try {
      if (!(await LocalAuthentication.hasHardwareAsync())) { setSaid('There is no Face ID here.'); t.finish('skip', 'no Face ID on this device'); return; }
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Show that it is you' });
      setSaid(r.success ? 'It is you.' : `Not confirmed: ${r.error}`);
      t.note(r.success ? 'Confirmed' : r.error);
      t.finish('pass');
    } catch (e) { setSaid(say(e)); t.finish('fail', say(e)); }
  };
  return <Center><Btn onPress={ask}>Ask for Face ID</Btn><Txt dim>{said}</Txt></Center>;
}

function Place() {
  const t = useT(), [said, setSaid] = useState('');
  const ask = async () => {
    try {
      if (!(await Location.requestForegroundPermissionsAsync()).granted) { setSaid('No permission.'); t.finish('skip', 'no permission for the location'); return; }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setSaid(`${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}\nwithin ${Math.round(coords.accuracy ?? 0)} m`);
      t.finish('pass');
    } catch (e) { setSaid(say(e)); t.finish('fail', say(e)); }
  };
  return <Center><Btn onPress={ask}>Where am I?</Btn><Txt style={{ textAlign: 'center' }}>{said}</Txt></Center>;
}

function Away() {
  const t = useT(), [n, setN] = useState({ left: 0, back: 0, memory: 0 });
  useEffect(() => {
    let left = 0, back = 0, memory = 0;
    const show = () => setN({ left, back, memory });
    const state = AppState.addEventListener('change', (s) => {
      if (s === 'background') left++;
      if (s === 'active' && left > back) { back++; t.note(`Left ${left}, came back ${back}`); t.finish('pass'); }
      show();
    });
    const warn = web ? null : AppState.addEventListener('memoryWarning', () => { memory++; show(); });
    return () => { state.remove(); warn?.remove(); };
  }, [t]);
  return <Center><Txt dim>Go to the home screen and come back.</Txt><Txt>Left: {n.left}</Txt><Txt>Came back: {n.back}</Txt><Txt>Memory warnings: {n.memory}</Txt></Center>;
}

const Sensor = sized(function Sensor({ w, h }) {
  const { sensor, isAvailable } = useAnimatedSensor(SensorType.GRAVITY, { interval: 'auto' }), x = useSharedValue(w / 2), y = useSharedValue(h / 2), vx = useSharedValue(0), vy = useSharedValue(0);
  useFrameCallback(({ timeSincePreviousFrame }) => {
    const dt = Math.min(0.05, (timeSincePreviousFrame ?? 16) / 1000), g = sensor.value;
    vx.value = (vx.value + g.x * 180 * dt) * 0.99; vy.value = (vy.value - g.y * 180 * dt) * 0.99;
    x.value += vx.value * dt; y.value += vy.value * dt;
    if (x.value < 30 || x.value > w - 30) { vx.value *= -0.5; x.value = Math.min(w - 30, Math.max(30, x.value)); }
    if (y.value < 30 || y.value > h - 30) { vy.value *= -0.5; y.value = Math.min(h - 30, Math.max(30, y.value)); }
  });
  const ball = useAnimatedStyle(() => ({ transform: [{ translateX: x.value - 30 }, { translateY: y.value - 30 }] }));
  useScript(async (t) => {
    if (!isAvailable) t.skip('no motion sensor here');
    await t.play(8000);
    if (x.value === w / 2 && y.value === h / 2) t.skip('the motion sensor sent nothing');
  });
  return <View style={{ flex: 1 }}><Center><Txt dim>Tilt the phone.</Txt></Center><Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: 60, height: 60, borderRadius: 30, backgroundColor: accent }, ball]} /></View>;
});

function Voice() {
  const t = useT(), c = useColors(), [level, setLevel] = useState(3), [likes, setLikes] = useState(0), said = useRef(false);
  const set = (n: number) => { setLevel(Math.max(0, Math.min(10, n))); };
  const live = likes ? `Liked ${likes} ${likes === 1 ? 'time' : 'times'}` : 'No likes yet';
  useEffect(() => { if (likes && ios) AccessibilityInfo.announceForAccessibility(live); }, [likes, live]);
  const like = () => { setLikes(likes + 1); if (!said.current) { said.current = true; void AccessibilityInfo.isScreenReaderEnabled().then((on) => { t.note(`The screen reader was ${web ? 'not known: a browser does not tell' : on ? 'on' : 'off'}`); t.finish('pass'); }); } };
  return (
    <Center gap={24}>
      <Txt role="heading" accessibilityRole="header" size={24} bold>A heading</Txt>
      <Pressable accessibilityRole="button" accessibilityLabel="Like this picture" accessibilityHint="Adds one like" onPress={like} style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: accent, alignItems: 'center', justifyContent: 'center' }}><Txt size={28} color="#FFFFFF">♥</Txt></Pressable>
      <View accessible focusable tabIndex={0} accessibilityRole="adjustable" accessibilityLabel="Volume" accessibilityValue={{ min: 0, max: 10, now: level }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => set(level + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        onStartShouldSetResponder={() => true} onResponderGrant={(e) => set(Math.round(e.nativeEvent.locationX / 24))} onResponderMove={(e) => set(Math.round(e.nativeEvent.locationX / 24))}
        style={{ width: 240, height: 32, justifyContent: 'center' }}>
        <View pointerEvents="none" style={{ height: 8, borderRadius: 4, backgroundColor: c.line }}><View style={{ width: level * 24, height: 8, borderRadius: 4, backgroundColor: accent }} /></View>
      </View>
      <Txt dim accessibilityLiveRegion="polite">{live}</Txt>
    </Center>
  );
}

export const system: Defs = {
  'system.clip': { how: 'system', Page: Clip, notes: v('expo-clipboard') },
  'system.info': { how: 'system', Page: Info, notes: `${v('expo-device')}, ${v('expo-battery')}, ${v('react-native-safe-area-context')} and React Native` },
  'system.notify': { how: 'system', Page: Notify, notes: v('expo-notifications'), unsupported: web ? 'expo-notifications can’t send local notifications in a browser' : undefined },
  'system.face': { how: 'system', Page: Face, notes: v('expo-local-authentication'), unsupported: web ? 'expo-local-authentication always answers that a browser has no such hardware' : undefined },
  'system.place': { how: 'system', Page: Place, notes: v('expo-location') },
  'system.away': { how: 'system', Page: Away, notes: `AppState of React Native${web ? '. A browser sends no memory warnings' : ''}` },
  'system.sensor': { how: 'system', Page: Sensor, notes: `useAnimatedSensor of ${v('react-native-reanimated')}, read on the UI thread` },
  'system.voice': { how: 'system', Page: Voice, notes: `The accessibility properties of React Native on ${Platform.OS}. The slider is a View with the role adjustable` },
};
