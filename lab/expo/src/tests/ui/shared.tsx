import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, type Href } from 'expo-router';
import { useLayoutEffect, useRef, useState } from 'react';
import { Appearance, Dimensions, PixelRatio, PlatformColor, RefreshControl, ScrollView, Share, Switch, TextInput, View } from 'react-native';
import { KeyboardEvents, KeyboardStickyView } from 'react-native-keyboard-controller';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { screens } from '../../core/bus';
import { ios, v, web } from '../../core/facts';
import type { Defs } from '../../core/model';
import { useScript, useT, type T } from '../../core/T';
import { Btn, Center, css, font, Txt, useColors, type InputRef, type ViewRef } from '../../core/ui';
import { within } from '../../core/wait';

/** Opens one of the extra screens and waits until it is there. */
export async function visit(t: T, href: Href, settle = 900) {
  const ready = new Promise<void>((done) => { screens.ready = done; });
  router.push(href);
  await within(8000, ready, 'the screen');
  screens.ready = undefined;
  await t.sleep(settle);
}
/** By hand the last screen stays open to play with. */
export const leave = async (t: T, n = 1) => { if (t.auto) { router.dismiss(n); await t.sleep(700); } };

const Waiting = ({ children }: { children: string }) => <Center><Txt dim>{children}</Txt></Center>;

function Tabs() {
  useScript(async (t) => {
    await visit(t, '/x/tabs');
    await t.shot('top', 'window');
    screens.scrollTo?.(300);
    await t.sleep(900);
    await t.shot('scrolled', 'window');
    await leave(t);
  });
  return <Waiting>The tab bar is on its own screen.</Waiting>;
}

function Nav() {
  useScript(async (t) => {
    await visit(t, '/x/nav');
    await t.shot('top', 'window');
    screens.scrollTo?.(300);
    await t.sleep(900);
    await t.shot('scrolled', 'window');
    await visit(t, '/x/next');
    await t.shot('pushed', 'window');
    await leave(t, 2);
  });
  return <Waiting>The navigation bar is on its own screen.</Waiting>;
}

function Search() {
  useScript(async (t) => { await visit(t, '/x/search'); await t.shot('show', 'window'); await leave(t); });
  return <Waiting>The search bar is on its own screen.</Waiting>;
}

function Sheet() {
  useScript(async (t) => {
    await visit(t, '/x/sheet', 1200);
    await t.shot('medium', 'window');
    screens.detent?.(1);
    await t.sleep(1000);
    await t.shot('large', 'window');
    await leave(t);
  });
  return <Center><Txt size={22} bold>The page behind</Txt><Txt dim>It must stay visible above the medium stop.</Txt></Center>;
}

function Keyboard() {
  const field = useRef<InputRef>(null), box = useRef<ViewRef>(null), c = useColors();
  useScript(async (t) => {
    await t.shot('before', 'window');
    const start = performance.now();
    if (web) {
      field.current?.focus();
      if (document.activeElement !== (field.current as unknown as Element)) throw new Error('the field did not take focus');
      t.metric('focus_ms', performance.now() - start);
      t.note('A browser on a computer has no on-screen keyboard, so only the focus was timed');
    } else {
      const shown = new Promise<number>((done) => { const l = KeyboardEvents.addListener('keyboardDidShow', (e) => { l.remove(); done(e.height); }); });
      field.current?.focus();
      const height = await within(4000, shown, 'the keyboard').catch(() => t.skip('no keyboard came up: a simulator may be set to a hardware keyboard'));
      t.metric('focus_ms', performance.now() - start);
      await t.sleep(400);
      const bottom = await new Promise<number>((done) => box.current?.measureInWindow((_x, y, _w, h) => done(y + h)));
      const top = Dimensions.get('window').height - height;
      t.note(`Field ends at ${bottom.toFixed(0)}, keyboard starts at ${top.toFixed(0)}`);
      if (bottom > top + 1) { await t.shot('open', 'window'); throw new Error('the keyboard covers the field'); }
    }
    await t.shot('open', 'window');
    field.current?.blur();
  });
  return (
    <View style={{ flex: 1 }}>
      <Center><Txt dim>The field below must ride up with the keyboard.</Txt></Center>
      <KeyboardStickyView>
        <View ref={box} collapsable={false} style={{ padding: 12, backgroundColor: c.group }}>
          <TextInput ref={field} placeholder="Message" placeholderTextColor={c.dim} style={[{ fontSize: 17, color: c.ink, backgroundColor: c.card, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10 }, font]} />
        </View>
      </KeyboardStickyView>
    </View>
  );
}

function Refresh() {
  const [on, setOn] = useState(false), c = useColors();
  useScript(async (t) => { setOn(true); await t.sleep(500); await t.shot('open'); await t.sleep(1000); setOn(false); });
  return (
    <ScrollView style={{ flex: 1 }} refreshControl={<RefreshControl refreshing={on} onRefresh={() => { setOn(true); setTimeout(() => setOn(false), 1500); }} />}>
      {Array.from({ length: 20 }, (_, i) => <Txt key={i} style={{ padding: 16, borderBottomWidth: 0.5, borderColor: c.line }}>Row {i + 1}</Txt>)}
    </ScrollView>
  );
}

const system = ios ? {
  page: PlatformColor('systemBackground'), card: PlatformColor('secondarySystemBackground'), ink: PlatformColor('label'),
  dim: PlatformColor('secondaryLabel'), line: PlatformColor('separator'), blue: PlatformColor('systemBlue'), red: PlatformColor('systemRed'), green: PlatformColor('systemGreen'),
} : null;
function Dark() {
  const c = useColors();
  const s = system ?? { page: c.page, card: c.group, ink: c.ink, dim: c.dim, line: c.line, blue: '#0A84FF', red: '#FF453A', green: '#30D158' };
  useScript(async (t) => {
    if (web) t.unsupported('Appearance.setColorScheme does not exist in react-native-web 0.21: a page follows the browser’s setting and can’t force the system scheme');
    try {
      Appearance.setColorScheme('dark'); await t.sleep(700); await t.shot('dark', 'window');
      Appearance.setColorScheme('light'); await t.sleep(700); await t.shot('light', 'window');
    } finally { Appearance.setColorScheme('unspecified'); }
  });
  return (
    <View style={{ flex: 1, padding: 20, gap: 14, backgroundColor: s.page }}>
      <Txt size={28} bold style={{ color: s.ink }}>System colors</Txt>
      <Txt style={{ color: s.dim }}>Secondary label on the system background.</Txt>
      <View style={{ backgroundColor: s.card, borderRadius: 16, padding: 16, gap: 12 }}>
        <Txt style={{ color: s.ink }}>A card</Txt>
        <View style={{ height: 1, backgroundColor: s.line }} />
        <View style={[css.row, { gap: 12 }]}>{[s.blue, s.red, s.green].map((x, i) => <View key={i} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: x }} />)}</View>
        <Switch value />
      </View>
    </View>
  );
}

function Type() {
  useScript(async (t) => { t.metric('scale', PixelRatio.getFontScale()); await t.shot('show'); });
  return (
    <View style={{ padding: 20, gap: 14 }}>
      <Txt size={34} bold>Title, 34</Txt>
      <Txt>Body text at 17 points. It grows with the text size chosen in Settings, because Text in React Native follows it unless told not to.</Txt>
      <Txt size={13} dim>Footnote, 13</Txt>
    </View>
  );
}

/** Resolves on the drawing thread's next frame after the commit. */
const drawn = () => new Promise<void>((done) => {
  if (web) { requestAnimationFrame(() => setTimeout(done)); return; }
  scheduleOnUI(() => { 'worklet'; requestAnimationFrame(() => { scheduleOnRN(done); }); });
});
function Mount() {
  const [on, setOn] = useState(false);
  const [seen] = useState<{ done?: () => void }>(() => ({}));
  useLayoutEffect(() => { if (on) seen.done?.(); }, [on, seen]);
  useScript(async (t) => {
    for (let i = 0; i < 11; i++) {
      const start = performance.now();
      const committed = new Promise<void>((done) => { seen.done = done; });
      setOn(true);
      await committed;
      await drawn();
      if (i) t.sample('mount_ms', performance.now() - start);
      setOn(false);
      await t.sleep(120);
    }
    t.note('One warm-up round is left out');
  });
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', padding: 12, gap: 10 }}>
      {on && Array.from({ length: 50 }, (_, i) => <Switch key={i} value={i % 2 === 0} />)}
    </View>
  );
}

function ShareSheet() {
  const t = useT();
  return <Center><Btn onPress={() => { Share.share({ message: 'Hello from the lab' }).then((r) => { t.note(`Answer: ${r.action}`); t.finish('pass'); }, (e) => t.finish('fail', String(e))); }}>Open the share sheet</Btn></Center>;
}
function Photos() {
  const t = useT(), [uri, setUri] = useState('');
  const go = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (r.canceled) return;
      setUri(r.assets[0].uri); t.note(`${r.assets[0].width} × ${r.assets[0].height}`); t.finish('pass');
    } catch (e) { t.finish('fail', String(e)); }
  };
  return <Center>{!!uri && <Image source={uri} style={{ width: 260, height: 260, borderRadius: 16 }} />}<Btn onPress={() => void go()}>Choose a photo</Btn></Center>;
}
function Files() {
  const t = useT(), [name, setName] = useState('');
  const go = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync();
      if (r.canceled) return;
      setName(r.assets[0].name); t.finish('pass');
    } catch (e) { t.finish('fail', String(e)); }
  };
  return <Center>{!!name && <Txt>{name}</Txt>}<Btn onPress={() => void go()}>Choose a file</Btn></Center>;
}
function Haptic() {
  const t = useT(), I = Haptics.ImpactFeedbackStyle, N = Haptics.NotificationFeedbackType;
  const all: [string, () => Promise<unknown>][] = [
    ['Light', () => Haptics.impactAsync(I.Light)], ['Medium', () => Haptics.impactAsync(I.Medium)], ['Heavy', () => Haptics.impactAsync(I.Heavy)],
    ['Success', () => Haptics.notificationAsync(N.Success)], ['Warning', () => Haptics.notificationAsync(N.Warning)], ['Error', () => Haptics.notificationAsync(N.Error)],
    ['Selection', () => Haptics.selectionAsync()],
  ];
  return <Center gap={10}>{all.map(([name, f]) => <Btn key={name} quiet style={{ width: 200 }} onPress={() => { f().then(() => t.finish('pass'), (e) => t.finish('fail', String(e))); }}>{name}</Btn>)}</Center>;
}

const screensNote = `${v('expo-router')} on ${v('react-native-screens')}`;
export const shared: Defs = {
  'ui.tabs': { how: ios ? 'system' : 'drawn', Page: Tabs, notes: ios ? `UITabBarController through NativeTabs of ${screensNote}` : 'NativeTabs falls back to a tab bar made of HTML on the web' },
  'ui.nav': { how: ios ? 'system' : 'drawn', Page: Nav, notes: ios ? `UINavigationController with a large title and Stack.Toolbar of ${screensNote}` : 'The web has no large title: the header is made of HTML and Stack.Toolbar shows nothing there' },
  'ui.search': ios ? { how: 'system', Page: Search, notes: `UISearchController through Stack.SearchBar of ${screensNote}` }
    : { how: 'none', Page: Search, unsupported: 'Stack.SearchBar exists only for iOS and Android: the web version of the stack ignores it' },
  'ui.sheet': ios ? { how: 'system', Page: Sheet, notes: `UISheetPresentationController through presentation "formSheet" of ${screensNote}; the large stop is chosen with sheetRef.selectDetent` }
    : { how: 'none', Page: Sheet, unsupported: 'presentation "formSheet" has no stops on the web: the screen opens as a normal page' },
  'ui.keyboard': { how: ios ? 'library' : 'system', Page: Keyboard, notes: `UITextField inside KeyboardStickyView of ${v('react-native-keyboard-controller')}` },
  'ui.refresh': ios ? { how: 'system', Page: Refresh, notes: 'UIRefreshControl through RefreshControl' }
    : { how: 'none', Page: Refresh, unsupported: 'RefreshControl of react-native-web 0.21 is an empty View' },
  'ui.dark': { how: ios ? 'system' : 'none', Page: Dark, notes: ios ? 'PlatformColor, and Appearance.setColorScheme, which sets overrideUserInterfaceStyle on the window' : '' },
  'ui.type': { how: ios ? 'system' : 'drawn', Page: Type, notes: 'Text follows PixelRatio.getFontScale()' },
  'ui.mount': { how: ios ? 'system' : 'drawn', Page: Mount, notes: ios ? 'React Native’s Switch, which is UISwitch' : 'react-native-web draws its Switch around a checkbox' },
  'ui.share': { how: 'system', Page: ShareSheet, notes: 'Share of React Native' },
  'ui.photos': { how: 'system', Page: Photos, notes: v('expo-image-picker') },
  'ui.files': { how: 'system', Page: Files, notes: v('expo-document-picker') },
  'ui.haptics': { how: 'system', Page: Haptic, notes: v('expo-haptics') },
};
