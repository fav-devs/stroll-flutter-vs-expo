import SegmentedControl from '@expo/ui/community/segmented-control';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ActivityIndicator, Switch, View } from 'react-native';
import { v } from '../../core/facts';
import type { Defs } from '../../core/model';
import { useScript, useT } from '../../core/T';
import { accent, Center, css, Txt, useColors } from '../../core/ui';
import { within } from '../../core/wait';
import { shared } from './shared';

const useShow = (settle = 300) => useScript(async (t) => { await t.sleep(settle); await t.shot('show'); });
const sans: CSSProperties = { font: '17px system-ui', accentColor: accent, colorScheme: 'light dark' };
const Column = ({ children, gap = 16 }: { children: ReactNode; gap?: number }) => (
  <div style={{ ...sans, height: '100%', boxSizing: 'border-box', overflow: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 20, gap }}>{children}</div>
);
const look: CSSProperties = { font: 'inherit', padding: '10px 18px', borderRadius: 12, border: 0 };

function Buttons() {
  useShow();
  return (
    <Column>
      <button style={{ ...look, background: 'none', color: accent }}>Plain</button>
      <button style={{ font: 'inherit' }}>Bordered</button>
      <button style={{ ...look, background: accent, color: '#fff' }}>Bordered prominent</button>
      <button style={{ ...look, background: '#FDE7E7', color: '#B3121A' }}>Delete</button>
      <button disabled style={{ font: 'inherit' }}>Disabled</button>
      <button style={{ ...look, background: '#E9E5FE', color: '#3A21C4' }}>↑ With an icon</button>
    </Column>
  );
}
function Toggles() {
  const [a, setA] = useState(true), [b, setB] = useState(false);
  useShow();
  return (
    <Column>
      <View style={[css.row, { gap: 12 }]}><Txt>On</Txt><Switch value={a} onValueChange={setA} /><Txt>Off</Txt><Switch value={b} onValueChange={setB} /></View>
      <input type="range" min={0} max={1} step={0.01} defaultValue={0.6} aria-label="Slider" style={{ width: '100%' }} />
      <label>Count <input type="number" min={0} max={10} defaultValue={3} style={{ font: 'inherit', width: 70 }} /></label>
    </Column>
  );
}
function Segmented() {
  const [at, setAt] = useState(1);
  useShow();
  return <View style={{ padding: 20 }}><SegmentedControl values={['Day', 'Week', 'Month']} selectedIndex={at} onChange={(e) => setAt(e.nativeEvent.selectedSegmentIndex)} /></View>;
}
function Progress() {
  useShow();
  return (
    <Column gap={36}>
      <progress value={0.4} aria-label="Progress" style={{ width: '100%' }} />
      <ActivityIndicator size="large" color={accent} />
      <svg width={90} height={90} viewBox="0 0 36 36" role="img" aria-label="70 percent">
        <circle cx={18} cy={18} r={15} fill="none" stroke="#5B3DF533" strokeWidth={4} />
        <circle cx={18} cy={18} r={15} fill="none" stroke={accent} strokeWidth={4} strokeLinecap="round" pathLength={100} strokeDasharray="70 100" transform="rotate(-90 18 18)" />
        <text x={18} y={21.5} textAnchor="middle" fontSize={9} fill="currentColor">70</text>
      </svg>
    </Column>
  );
}
const input: CSSProperties = { font: 'inherit', padding: 10, borderRadius: 10, border: '1px solid #8886', width: '100%', boxSizing: 'border-box' };
function Fields() {
  useShow();
  return (
    <Column>
      <input placeholder="Name" style={input} /><input defaultValue="Ada Lovelace" aria-label="Name" style={input} />
      <input type="password" placeholder="Password" style={input} /><input type="password" defaultValue="secret" aria-label="Password" style={input} />
      <textarea rows={3} placeholder="A longer note" style={input} />
      <textarea rows={3} aria-label="Note" defaultValue="Several lines of text that are long enough to need more than one line in the field." style={input} />
    </Column>
  );
}
function Dates() { useShow(); return <Column><label>Date <input type="date" defaultValue="2026-12-24" style={{ font: 'inherit' }} /></label></Column>; }
function Wheel() {
  useShow();
  return <Column><select size={5} defaultValue="Cheese" aria-label="Food" style={{ ...sans, width: 200 }}>{['Apple', 'Bread', 'Cheese', 'Dates', 'Eggs'].map((w) => <option key={w}>{w}</option>)}</select></Column>;
}

const sheet = (c: { card: string; ink: string }): CSSProperties => ({ ...sans, border: 0, borderRadius: 16, padding: 18, background: c.card, color: c.ink, boxShadow: '0 8px 40px #0006' });
const item = (color: string): CSSProperties => ({ ...look, background: 'none', color, display: 'block', width: '100%', textAlign: 'left' });
function Menus() {
  const c = useColors(), menu = useRef<HTMLDivElement>(null);
  useScript(async (t) => { menu.current?.showPopover(); await t.sleep(200); await t.shot('show'); if (t.auto) menu.current?.hidePopover(); });
  return (
    <Column>
      <button popoverTarget="lab-menu" style={{ ...look, background: '#E9E5FE', color: '#3A21C4' }}>Menu ▾</button>
      <div ref={menu} id="lab-menu" popover="auto" style={{ ...sheet(c), padding: 6, minWidth: 220 }}>
        <button style={item(c.ink)}>Copy</button><button style={item(c.ink)}>Move to ›</button><button style={item('#D0252C')}>Delete</button>
      </div>
      <div onContextMenu={(e) => { e.preventDefault(); menu.current?.showPopover(); }} style={{ padding: 24, background: '#E9E5FE', color: '#1A1040', borderRadius: 12 }}>Right-click or hold me</div>
    </Column>
  );
}
function Dialog({ low }: { low?: boolean }) {
  const c = useColors(), box = useRef<HTMLDialogElement>(null);
  useScript(async (t) => { box.current?.showModal(); await t.sleep(200); await t.shot('open', 'window'); if (t.auto) box.current?.close(); });
  const close = () => box.current?.close();
  return (
    <Column>
      <button onClick={() => box.current?.showModal()} style={{ font: 'inherit' }}>Open</button>
      <dialog ref={box} style={{ ...sheet(c), width: 300, ...(low && { marginBottom: 16 }) }}>
        {low ? <>{['Copy', 'Share'].map((x) => <button key={x} onClick={close} style={item(c.ink)}>{x}</button>)}<button onClick={close} style={item('#D0252C')}>Delete</button><button onClick={close} style={item(c.dim)}>Cancel</button></>
          : <><b>Delete this photo?</b><p>It can’t be brought back.</p><div style={{ display: 'flex', gap: 8, justifyContent: 'end' }}><button onClick={close} style={{ font: 'inherit' }}>Cancel</button><button onClick={close} style={{ font: 'inherit', color: '#D0252C' }}>Delete</button></div></>}
      </dialog>
    </Column>
  );
}
const AlertBox = () => <Dialog />;
const Actions = () => <Dialog low />;
function Pop() {
  const c = useColors(), box = useRef<HTMLDivElement>(null);
  useScript(async (t) => { box.current?.showPopover(); await t.sleep(200); await t.shot('open', 'window'); if (t.auto) box.current?.hidePopover(); });
  return <Column><button popoverTarget="lab-pop" style={{ font: 'inherit' }}>Open the popover</button><div ref={box} id="lab-pop" popover="auto" style={sheet(c)}>A small popover</div></Column>;
}
function Grouped({ words, rtl }: { words: string[]; rtl?: boolean }) {
  const c = useColors(), [on, setOn] = useState(true);
  useShow();
  const row = { padding: 14, gap: 12, minHeight: 52 };
  return (
    <div dir={rtl ? 'rtl' : 'ltr'} style={{ height: '100%', background: c.group, padding: 20, boxSizing: 'border-box' }}>
      <View style={{ backgroundColor: c.card, borderRadius: 16 }}>
        <View style={[css.row, row]}><Txt>📶</Txt><Txt style={{ flex: 1 }}>{words[0]}</Txt><Txt dim>{words[1]} {rtl ? '‹' : '›'}</Txt></View>
        <View style={[css.row, row, { borderTopWidth: 0.5, borderColor: c.line }]}><Txt>🔔</Txt><Txt style={{ flex: 1 }}>{words[2]}</Txt><Switch value={on} onValueChange={setOn} /></View>
        <View style={[css.row, row, { borderTopWidth: 0.5, borderColor: c.line }]}><Txt>📌</Txt><Txt style={{ flex: 1 }}>{words[3]}</Txt></View>
      </View>
    </div>
  );
}
const ListPage = () => <Grouped words={['Wi-Fi', 'Network', 'Notifications', 'Pinned']} />;
const Rtl = () => <Grouped rtl words={['واي فاي', 'الشبكة', 'الإشعارات', 'مثبت']} />;
function Color() { useShow(); return <Column><label>A color <input type="color" defaultValue={accent} /></label></Column>; }
function Pages() {
  const box = useRef<HTMLDivElement>(null), [at, setAt] = useState(0);
  useScript(async (t) => { const b = box.current; b?.scrollTo({ left: b.clientWidth }); await t.sleep(400); await t.shot('show'); });
  return (
    <View style={{ flex: 1 }}>
      <div ref={box} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} style={{ flex: 1, display: 'flex', overflowX: 'auto', scrollSnapType: 'x mandatory' }}>
        {['#FF5A2A', '#1B8CF8', '#5B3DF5'].map((color, i) => <div key={color} style={{ flex: '0 0 100%', scrollSnapAlign: 'start', padding: 24, boxSizing: 'border-box' }}><div style={{ background: color, height: '100%', borderRadius: 28, display: 'grid', placeItems: 'center', font: '600 28px system-ui', color: '#fff' }}>Page {i + 1}</div></div>)}
      </div>
      <View style={[css.row, { justifyContent: 'center', gap: 8, padding: 12 }]}>{[0, 1, 2].map((i) => <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i === at ? accent : '#8888' }} />)}</View>
    </View>
  );
}
function Page() {
  const t = useT(), [on, show] = useState(false), [loaded] = useState<{ done?: () => void }>(() => ({}));
  useScript(async () => {
    const start = performance.now(), ready = new Promise<void>((done) => { loaded.done = done; });
    show(true);
    await within(15000, ready, 'the page');
    t.metric('ready_ms', performance.now() - start);
    await t.sleep(300); await t.shot('show');
  });
  return on ? <iframe title="A page" src={`${t.server}/page`} onLoad={() => loaded.done?.()} style={{ border: 0, width: '100%', height: '100%' }} /> : null;
}
function Video() {
  const t = useT(), [on, show] = useState(false), [first] = useState<{ done?: () => void }>(() => ({}));
  const player = useVideoPlayer(`${t.server}/img/clip.mp4`, (p) => { p.muted = true; p.loop = true; });
  useScript(async () => {
    const start = performance.now(), ready = new Promise<void>((done) => { first.done = done; });
    show(true); player.play();
    await within(20000, ready, 'the first picture of the video');
    t.metric('ready_ms', performance.now() - start);
    await t.sleep(300); await t.shot('show');
  });
  return on ? <Center><VideoView player={player} nativeControls style={{ width: '100%', aspectRatio: 16 / 9 }} onFirstFrameRender={() => first.done?.()} /></Center> : null;
}
const Nothing = () => <Center><Txt dim>Not possible in a browser.</Txt></Center>;

export const ui: Defs = {
  ...shared,
  'ui.buttons': { how: 'system', Page: Buttons, notes: 'button elements. There is no glass style in a browser' },
  'ui.toggles': { how: 'system', Page: Toggles, notes: 'input range and number. The switches are drawn by react-native-web' },
  'ui.segmented': { how: 'drawn', Page: Segmented, notes: `The web version in ${v('@expo/ui')}` },
  'ui.progress': { how: 'system', Page: Progress, notes: 'progress element. The spinner is drawn by react-native-web, the gauge is SVG' },
  'ui.fields': { how: 'system', Page: Fields, notes: 'input and textarea elements' },
  'ui.date': { how: 'system', Page: Dates, notes: 'input date, which is the compact form. A browser has no inline calendar and no wheels' },
  'ui.picker': { how: 'system', Page: Wheel, notes: 'select element as a list: a browser has no wheel' },
  'ui.menu': { how: 'drawn', Page: Menus, notes: 'Buttons in a popover element, without a real submenu or preview' },
  'ui.alert': { how: 'system', Page: AlertBox, notes: 'dialog element. Alert of react-native-web does nothing' },
  'ui.actions': { how: 'drawn', Page: Actions, notes: 'dialog element at the bottom' },
  'ui.popover': { how: 'system', Page: Pop, notes: 'popover element, without an arrow' },
  'ui.list': { how: 'drawn', Page: ListPage, notes: 'Views. No swipe actions' },
  'ui.rtl': { how: 'drawn', Page: Rtl, notes: 'Views inside dir="rtl". The Switch of react-native-web puts its knob beside its track there' },
  'ui.color': { how: 'system', Page: Color, notes: 'input color' },
  'ui.pages': { how: 'drawn', Page: Pages, notes: 'CSS scroll snapping, the dots are Views' },
  'ui.map': { how: 'none', Page: Nothing, unsupported: 'expo-maps has no web version, and a browser has no system map' },
  'ui.web': { how: 'system', Page, needs: 'collector', notes: 'iframe element: react-native-webview has no web version' },
  'ui.video': { how: 'system', Page: Video, needs: 'collector', notes: `video element through ${v('expo-video')}` },
  'ui.symbols': { how: 'none', Page: Nothing, unsupported: 'SF Symbols exist only on Apple’s systems. expo-symbols shows Google’s Material Symbols in a browser' },
};
