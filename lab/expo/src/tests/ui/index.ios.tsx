import {
  Alert, Button, ColorPicker, ContextMenu, DatePicker, DisclosureGroup, Gauge, Host, Image, Label, LabeledContent, List, Menu, Picker, Popover,
  ProgressView, RNHostView, Section, SecureField, Slider, Stepper, SwipeActions, TabView, Text, TextField, Toggle, useNativeState, VStack,
} from '@expo/ui/swift-ui';
import {
  background, buttonStyle, datePickerStyle, disabled, foregroundStyle, frame, gaugeStyle, indexViewStyle, labelsHidden, lineLimit, listStyle, padding,
  pickerStyle, progressViewStyle, symbolEffect, tabViewStyle, tag, textFieldStyle, tint,
} from '@expo/ui/swift-ui/modifiers';
import { AppleMaps } from 'expo-maps';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState, type ReactNode } from 'react';
import { ActionSheetIOS, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { iosVersion, v } from '../../core/facts';
import type { Defs } from '../../core/model';
import { useScript, useT } from '../../core/T';
import { accent, Btn, Center, Txt } from '../../core/ui';
import { within } from '../../core/wait';
import { shared } from './shared';

const swiftui = `SwiftUI through ${v('@expo/ui')}`;
const day = new Date(2026, 11, 24, 12);
const words = ['Apple', 'Bread', 'Cheese', 'Dates', 'Eggs'];

/** A page made of SwiftUI. It keeps clear of the navigation bar by itself, and what scrolls goes below the glass. */
const Page = ({ children, spacing = 18 }: { children: ReactNode; spacing?: number }) => (
  <Host style={{ flex: 1 }}><VStack spacing={spacing} modifiers={[padding({ all: 20 }), tint(accent)]}>{children}</VStack></Host>
);
const useShow = (settle = 500) => useScript(async (t) => { await t.sleep(settle); await t.shot('show'); });

function Buttons() {
  useShow();
  const none = () => {};
  return (
    <Page>
      <Button label="Plain" onPress={none} modifiers={[buttonStyle('plain')]} />
      <Button label="Bordered" onPress={none} modifiers={[buttonStyle('bordered')]} />
      <Button label="Bordered prominent" onPress={none} modifiers={[buttonStyle('borderedProminent')]} />
      {iosVersion >= 26 && <Button label="Glass" onPress={none} modifiers={[buttonStyle('glass')]} />}
      {iosVersion >= 26 && <Button label="Glass prominent" onPress={none} modifiers={[buttonStyle('glassProminent')]} />}
      <Button label="Delete" role="destructive" onPress={none} modifiers={[buttonStyle('bordered')]} />
      <Button label="Disabled" onPress={none} modifiers={[buttonStyle('bordered'), disabled(true)]} />
      <Button label="With a symbol" systemImage="square.and.arrow.up" onPress={none} modifiers={[buttonStyle('bordered')]} />
    </Page>
  );
}

function Toggles() {
  const [a, setA] = useState(true), [b, setB] = useState(false), [x, setX] = useState(0.6), [n, setN] = useState(3);
  useShow();
  return (
    <Page>
      <Toggle label="On" isOn={a} onIsOnChange={setA} />
      <Toggle label="Off" isOn={b} onIsOnChange={setB} />
      <Slider value={x} onValueChange={setX} />
      <Stepper label={`Count ${n}`} value={n} min={0} max={10} step={1} onValueChange={setN} />
    </Page>
  );
}

function Segmented() {
  const [at, setAt] = useState('Week');
  useShow();
  return (
    <Page>
      <Picker label="Range" selection={at} onSelectionChange={setAt} modifiers={[pickerStyle('segmented')]}>
        {['Day', 'Week', 'Month'].map((w) => <Text key={w} modifiers={[tag(w)]}>{w}</Text>)}
      </Picker>
    </Page>
  );
}

function Progress() {
  useShow();
  return (
    <Page spacing={40}>
      <ProgressView value={0.4} modifiers={[progressViewStyle('linear')]} />
      <ProgressView modifiers={[progressViewStyle('circular')]} />
      <Gauge value={0.7} currentValueLabel={<Text>70</Text>} modifiers={[gaugeStyle('circularCapacity')]}><Text>Full</Text></Gauge>
    </Page>
  );
}

function Fields() {
  const name = useNativeState('Ada Lovelace'), secret = useNativeState('secret');
  const long = useNativeState('Several lines of text that are long enough to need more than one line in the field.');
  useShow();
  return (
    <Page>
      <TextField placeholder="Name" modifiers={[textFieldStyle('roundedBorder')]} />
      <TextField text={name} placeholder="Name" modifiers={[textFieldStyle('roundedBorder')]} />
      <SecureField placeholder="Password" modifiers={[textFieldStyle('roundedBorder')]} />
      <SecureField text={secret} placeholder="Password" modifiers={[textFieldStyle('roundedBorder')]} />
      <TextField placeholder="A longer note" axis="vertical" modifiers={[textFieldStyle('roundedBorder'), lineLimit({ min: 3, max: 6 })]} />
      <TextField text={long} placeholder="A longer note" axis="vertical" modifiers={[textFieldStyle('roundedBorder'), lineLimit({ min: 3, max: 6 })]} />
    </Page>
  );
}

function Dates() {
  const [d, setD] = useState(day);
  useShow(900);
  return (
    <Page spacing={8}>
      <DatePicker title="Compact" selection={d} onDateChange={setD} displayedComponents={['date']} modifiers={[datePickerStyle('compact')]} />
      <DatePicker title="Calendar" selection={d} onDateChange={setD} displayedComponents={['date']} modifiers={[datePickerStyle('graphical')]} />
      <DatePicker title="Wheels" selection={d} onDateChange={setD} displayedComponents={['date']} modifiers={[datePickerStyle('wheel'), labelsHidden(), frame({ height: 160 })]} />
    </Page>
  );
}

function Wheel() {
  const [w, setW] = useState('Cheese');
  useShow();
  return (
    <Page>
      <Picker label="Food" selection={w} onSelectionChange={setW} modifiers={[pickerStyle('wheel')]}>
        {words.map((x) => <Text key={x} modifiers={[tag(x)]}>{x}</Text>)}
      </Picker>
    </Page>
  );
}

function Menus() {
  useShow();
  const none = () => {};
  return (
    <Page spacing={60}>
      <Menu label="Pull-down menu" systemImage="ellipsis.circle">
        <Button label="Copy" systemImage="doc.on.doc" onPress={none} />
        <Menu label="Move to" systemImage="folder">
          <Button label="Work" onPress={none} />
          <Button label="Home" onPress={none} />
        </Menu>
        <Button label="Delete" systemImage="trash" role="destructive" onPress={none} />
      </Menu>
      <ContextMenu>
        <ContextMenu.Trigger>
          <Text modifiers={[padding({ all: 24 }), background('#E9E5FE'), foregroundStyle('#1A1040')]}>Hold me for a preview</Text>
        </ContextMenu.Trigger>
        <ContextMenu.Preview>
          <VStack spacing={12} modifiers={[padding({ all: 40 })]}><Image systemName="photo" size={80} /><Text>The preview</Text></VStack>
        </ContextMenu.Preview>
        <ContextMenu.Items>
          <Button label="Share" systemImage="square.and.arrow.up" onPress={none} />
          <Button label="Delete" systemImage="trash" role="destructive" onPress={none} />
        </ContextMenu.Items>
      </ContextMenu>
    </Page>
  );
}

function AlertBox() {
  const [open, setOpen] = useState(false);
  useScript(async (t) => {
    setOpen(true); await t.sleep(900); await t.shot('open', 'window');
    if (t.auto) { setOpen(false); await t.sleep(600); }
  });
  return (
    <Page>
      <Alert title="Delete this photo?" isPresented={open} onIsPresentedChange={setOpen}>
        <Alert.Trigger><Button label="Open the alert" onPress={() => setOpen(true)} /></Alert.Trigger>
        <Alert.Actions>
          <Button label="Delete" role="destructive" />
          <Button label="Cancel" role="cancel" />
        </Alert.Actions>
        <Alert.Message><Text>It can’t be brought back.</Text></Alert.Message>
      </Alert>
    </Page>
  );
}

function Actions() {
  const open = () => ActionSheetIOS.showActionSheetWithOptions({ options: ['Copy', 'Share', 'Delete', 'Cancel'], destructiveButtonIndex: 2, cancelButtonIndex: 3 }, () => {});
  useScript(async (t) => {
    open(); await t.sleep(900); await t.shot('open', 'window');
    if (t.auto) { ActionSheetIOS.dismissActionSheet(); await t.sleep(600); }
  });
  return <Center><Btn quiet onPress={open}>Open the action sheet</Btn></Center>;
}

function Pop() {
  const [open, setOpen] = useState(false);
  useScript(async (t) => {
    setOpen(true); await t.sleep(900); await t.shot('open', 'window');
    if (t.auto) { setOpen(false); await t.sleep(600); }
  });
  return (
    <Page>
      <Popover isPresented={open} onIsPresentedChange={setOpen} arrowEdge="top">
        <Popover.Trigger><Button label="Open the popover" onPress={() => setOpen(true)} modifiers={[buttonStyle('bordered')]} /></Popover.Trigger>
        <Popover.Content><Text modifiers={[padding({ all: 24 })]}>A small popover</Text></Popover.Content>
      </Popover>
    </Page>
  );
}

const line = { en: ['Wi-Fi', 'Network', 'Notifications', 'Swipe me', 'Pinned', 'Settings'], ar: ['واي فاي', 'الشبكة', 'الإشعارات', 'اسحبني', 'مثبت', 'الإعدادات'] };
function Grouped({ lang }: { lang: 'en' | 'ar' }) {
  const [on, setOn] = useState(true), w = line[lang];
  useShow(700);
  return (
    <Host style={{ flex: 1 }} layoutDirection={lang === 'ar' ? 'rightToLeft' : 'leftToRight'}>
      <List modifiers={[listStyle('insetGrouped'), tint(accent)]}>
        <Section title={w[5]}>
          <LabeledContent label={<Label title={w[0]} systemImage="wifi" />}><Text>{w[1]}</Text></LabeledContent>
          <Toggle label={w[2]} systemImage="bell" isOn={on} onIsOnChange={setOn} />
          <SwipeActions>
            <Label title={w[3]} systemImage="hand.draw" />
            <SwipeActions.Actions edge="trailing"><Button label="Delete" role="destructive" systemImage="trash" onPress={() => {}} /></SwipeActions.Actions>
          </SwipeActions>
        </Section>
        <Section>
          <DisclosureGroup label={w[4]} isExpanded><Text>{w[0]}</Text><Text>{w[2]}</Text></DisclosureGroup>
        </Section>
      </List>
    </Host>
  );
}
const ListPage = () => <Grouped lang="en" />;
const Rtl = () => <Grouped lang="ar" />;

function Color() {
  const [color, setColor] = useState<string>(accent);
  useShow();
  return <Page><ColorPicker label="A color" selection={color} onSelectionChange={setColor} supportsOpacity /></Page>;
}

function Pages() {
  const [at, setAt] = useState('0');
  useScript(async (t) => { await t.sleep(400); setAt('1'); await t.sleep(900); await t.shot('show'); });
  return (
    <Host style={{ flex: 1 }}>
      <TabView selection={at} onSelectionChange={setAt} modifiers={[tabViewStyle({ type: 'page', indexDisplayMode: 'always' }), indexViewStyle({ backgroundDisplayMode: 'always' })]}>
        {['#FF5A2A', '#1B8CF8', '#5B3DF5'].map((color, i) => (
          <TabView.Tab key={color} value={String(i)}>
            <RNHostView><View style={{ flex: 1, margin: 24, borderRadius: 28, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}><Txt size={28} bold color="#FFFFFF">Page {i + 1}</Txt></View></RNHostView>
          </TabView.Tab>
        ))}
      </TabView>
    </Host>
  );
}

const spot = { latitude: 51.5072, longitude: -0.1276 };
function Map() {
  const [moved] = useState<{ done?: () => void }>(() => ({}));
  useScript(async (t) => {
    // The view tells no moment at which its tiles are drawn, so this is the first camera report.
    const start = performance.now();
    const first = new Promise<void>((done) => { moved.done = done; });
    show(true);
    await within(15000, first, 'the map').then(() => t.metric('ready_ms', performance.now() - start), () => t.note('The map never reported its camera, so there is no time'));
    await t.sleep(3500);
    await t.shot('show');
  });
  const [on, show] = useState(false);
  return on ? (
    <AppleMaps.View style={{ flex: 1 }} cameraPosition={{ coordinates: spot, zoom: 13 }} markers={[{ id: 'pin', coordinates: spot, title: 'London', tintColor: accent }]} onCameraMove={() => moved.done?.()} />
  ) : null;
}

function Web() {
  const t = useT(), [on, show] = useState(false);
  const [loaded] = useState<{ done?: () => void; fail?: (e: Error) => void }>(() => ({}));
  useScript(async () => {
    const start = performance.now();
    const ready = new Promise<void>((done, fail) => { loaded.done = done; loaded.fail = fail; });
    show(true);
    await within(15000, ready, 'the page');
    t.metric('ready_ms', performance.now() - start);
    await t.sleep(600);
    await t.shot('show');
  });
  return on ? <WebView style={{ flex: 1 }} source={{ uri: `${t.server}/page` }} onLoadEnd={() => loaded.done?.()} onError={(e) => loaded.fail?.(new Error(e.nativeEvent.description))} /> : null;
}

function Video() {
  const t = useT(), [on, show] = useState(false);
  const player = useVideoPlayer(null, (p) => { p.muted = true; p.loop = true; });
  const [first] = useState<{ done?: () => void }>(() => ({}));
  useScript(async () => {
    const start = performance.now();
    const ready = new Promise<void>((done) => { first.done = done; });
    show(true);
    player.replaceAsync(`${t.server}/img/clip.mp4`).then(() => player.play(), (e) => t.log(`video: ${e}`));
    await within(20000, ready, 'the first picture of the video');
    t.metric('ready_ms', performance.now() - start);
    await t.sleep(600);
    await t.shot('show');
  });
  return on ? <Center><VideoView player={player} nativeControls style={{ width: '100%', aspectRatio: 16 / 9 }} onFirstFrameRender={() => first.done?.()} /></Center> : null;
}

const eight: SymbolViewProps[] = [
  { name: 'heart.fill', weight: 'ultraLight', tintColor: accent }, { name: 'star', weight: 'light', tintColor: accent },
  { name: 'bolt.fill', weight: 'regular', tintColor: accent }, { name: 'paperplane', weight: 'black', tintColor: accent },
  { name: 'speaker.wave.3.fill', type: 'hierarchical', tintColor: accent }, { name: 'square.stack.3d.up.fill', type: 'hierarchical', tintColor: accent },
  { name: 'cloud.sun.rain.fill', type: 'multicolor' },
];
function Symbols() {
  const on = useNativeState(false);
  useEffect(() => { on.value = true; }, [on]);
  useShow(700);
  return (
    <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', padding: 24, gap: 24, alignContent: 'flex-start' }}>
      {eight.map((s) => <SymbolView key={String(s.name)} {...s} size={64} style={{ width: 64, height: 64 }} />)}
      <Host matchContents><Image systemName="bell.badge.fill" size={56} modifiers={[symbolEffect({ effect: 'pulse' }, { isActive: on, options: { repeat: 'continuous' } }), foregroundStyle(accent)]} /></Host>
    </View>
  );
}

const needsMaps = iosVersion < 18 ? 'AppleMaps.View of expo-maps needs iOS 18' : undefined;
export const ui: Defs = {
  ...shared,
  'ui.buttons': { how: 'system', under: true, Page: Buttons, notes: iosVersion >= 26 ? swiftui : `${swiftui}. The two glass styles need iOS 26` },
  'ui.toggles': { how: 'system', under: true, Page: Toggles, notes: swiftui },
  'ui.segmented': { how: 'system', under: true, Page: Segmented, notes: swiftui },
  'ui.progress': { how: 'system', under: true, Page: Progress, notes: swiftui },
  'ui.fields': { how: 'system', under: true, Page: Fields, notes: swiftui },
  'ui.date': { how: 'system', under: true, Page: Dates, notes: swiftui },
  'ui.picker': { how: 'system', under: true, Page: Wheel, notes: swiftui },
  'ui.menu': { how: 'system', under: true, Page: Menus, notes: swiftui },
  'ui.alert': { how: 'system', under: true, Page: AlertBox, notes: swiftui },
  'ui.actions': { how: 'system', Page: Actions, notes: 'UIAlertController through ActionSheetIOS of React Native' },
  'ui.popover': { how: 'system', under: true, Page: Pop, notes: swiftui },
  'ui.list': { how: 'system', under: true, Page: ListPage, notes: swiftui },
  'ui.rtl': { how: 'system', under: true, Page: Rtl, notes: `${swiftui}, with layoutDirection on the Host. A whole React Native app turns with I18nManager.forceRTL and a restart` },
  'ui.color': { how: 'system', under: true, Page: Color, notes: swiftui },
  'ui.pages': { how: 'system', under: true, Page: Pages, notes: `${swiftui}: TabView in the page style around React Native views` },
  'ui.map': { how: 'system', under: true, Page: Map, unsupported: needsMaps, notes: `MapKit for SwiftUI through ${v('expo-maps')}. ready_ms is the first camera report: the package has no event for drawn tiles` },
  'ui.web': { how: 'system', Page: Web, needs: 'collector', notes: `WKWebView through ${v('react-native-webview')}` },
  'ui.video': { how: 'system', Page: Video, needs: 'collector', notes: `AVPlayerViewController through ${v('expo-video')}` },
  'ui.symbols': { how: 'system', Page: Symbols, notes: `${v('expo-symbols')}; the pulse through ${v('@expo/ui')}` },
};
