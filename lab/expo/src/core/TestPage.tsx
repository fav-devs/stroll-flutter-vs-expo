import { useHeaderHeight } from 'expo-router/react-navigation';
import { Component, useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { makeMutable, useFrameCallback } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { tests } from '../tests';
import { server } from './collector';
import { iosVersion } from './facts';
import { get, keep, relaunched } from './lab';
import { byId, type Status, type TestResult } from './model';
import { T, TContext } from './T';
import { Btn, Txt, useColors } from './ui';
import { say } from './wait';

/** Drives the clock and notes the time between frames, on the thread that draws. */
function Recorder({ t }: { t: T }) {
  const [m] = useState(() => ({ start: makeMutable(0), last: makeMutable(0), until: makeMutable(0), gaps: makeMutable<number[]>([]) }));
  const [waiting] = useState<{ done?: (gaps: number[]) => void }>(() => ({}));
  const { clock } = t, { start, last, until, gaps } = m;
  const over = (list: number[]) => { waiting.done?.(list); };
  const loop = useFrameCallback((info) => {
    'worklet';
    if (until.value === 0) return;
    const now = info.timestamp;
    if (last.value === 0) start.value = now;
    else gaps.value.push(now - last.value);
    last.value = now;
    if (now - start.value >= until.value) {
      until.value = 0;
      scheduleOnRN(over, gaps.value.slice());
      return;
    }
    clock.value = (now - start.value) / 1000;
  }, false);
  useEffect(() => {
    t.recorder = {
      start(ms, done) {
        waiting.done = (list) => { loop.setActive(false); done(list); };
        last.value = 0; gaps.value = []; clock.value = 0; until.value = ms;
        loop.setActive(true);
      },
    };
    return () => { t.recorder = null; loop.setActive(false); };
  }, [t, loop, waiting, clock, last, gaps, until]);
  return null;
}

/** From iOS 26 the navigation bar is glass, and the page begins below it at the top of the screen. */
const overlaid = iosVersion >= 26;

class Net extends Component<{ children: ReactNode; caught: (e: Error) => void }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  componentDidCatch(e: Error) { this.props.caught(e); }
  render() { return this.state.bad ? null : this.props.children; }
}

export const statusWord: Record<Status | 'none', string> = { pass: 'passed', fail: 'failed', look: 'looked at', unsupported: 'not possible', skip: 'skipped', none: 'not run' };
export const statusColor: Record<Status | 'none', string> = { pass: '#2A9D4A', fail: '#E0393E', look: '#2B7DE0', unsupported: '#B07510', skip: '#808086', none: '#808086' };

export function TestPage({ id, auto }: { id: string; auto: boolean }) {
  const [round, setRound] = useState(0);
  return <Once key={`${id} ${round}`} id={id} auto={auto} again={() => setRound(round + 1)} />;
}

function Once({ id, auto, again }: { id: string; auto: boolean; again: () => void }) {
  const entry = byId[id], def = tests[id];
  const [t] = useState(() => new T(entry, def, auto, get().run.run, relaunched()));
  const [result, setResult] = useState<TestResult | null>(null), [more, setMore] = useState<TestResult[]>([]);
  const [open, setOpen] = useState(false);
  const c = useColors(), bar = useHeaderHeight();

  useEffect(() => {
    let began = performance.now();
    const show = (r: TestResult) => { if (r.id === id) setResult(r); else setMore((list) => [...list, r]); };
    t.alive = true;
    t.save = async (next) => {
      const r = t.result(...t.ended, performance.now() - began);
      show(r);
      await keep(r, next);
      began = performance.now();
    };
    t.finish = (status, reason = '') => {
      if (!t.alive) return;
      t.alive = false;
      const r = def.unsupported ? t.result('unsupported', def.unsupported, performance.now() - began) : t.result(status, reason, performance.now() - began);
      show(r);
      void keep(r);
    };
    (async () => {
      if (def.unsupported && auto) return t.finish('unsupported');
      if (def.needs === 'collector' && !server()) return t.finish('skip', 'no collector');
      const why = await def.skip?.();
      if (why) return t.finish('skip', why);
      setOpen(true);
    })().catch((e) => t.finish('fail', say(e)));
    return () => { t.alive = false; };
  }, [t, def, auto, id]);

  return (
    <TContext value={t}>
      <View style={{ flex: 1, backgroundColor: c.page, paddingTop: overlaid && !def.under ? bar : 0 }}>
        <View ref={(v) => { t.area = v; }} collapsable={false} style={{ flex: 1, overflow: 'hidden' }}>
          <Recorder t={t} />
          {open && <Net caught={(e) => t.finish('fail', `${e.name}: ${e.message}`)}><def.Page /></Net>}
        </View>
        {!auto && <Numbers id={id} result={result} more={more} again={again} />}
      </View>
    </TContext>
  );
}

const short = (list: number[]) => {
  const s = [...list].sort((a, b) => a - b);
  if (!s.length) return 'none';
  const at = (q: number) => s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(1);
  return `middle ${at(0.5)}, 95 % under ${at(0.95)}, worst ${at(1)} (${s.length})`;
};

function Numbers({ id, result, more, again }: { id: string; result: TestResult | null; more: TestResult[]; again: () => void }) {
  const c = useColors(), entry = byId[id];
  const lines: [string, string][] = result ? [
    ...Object.entries(result.metrics).map(([k, x]): [string, string] => [k, `${+x.toFixed(3)} ${entry.metrics[k]?.[0] ?? ''}`]),
    ...Object.entries(result.samples).map(([k, x]): [string, string] => [k, short(x)]),
    ...Object.entries(result.frames).map(([k, x]): [string, string] => [`frames ${k}`, `${short(x)} ms`]),
    ...Object.entries(result.frames_js ?? {}).map(([k, x]): [string, string] => [`code frames ${k}`, `${short(x)} ms`]),
  ] : [];
  return (
    <ScrollView style={{ maxHeight: 180, flexGrow: 0, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line, backgroundColor: c.page }} contentContainerStyle={{ padding: 14, paddingBottom: 26, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Txt size={15} bold style={{ flex: 1 }} color={result ? statusColor[result.status] : c.dim}>
          {result ? `${statusWord[result.status]} · ${result.how}` : entry.kind === 'hand' ? 'your turn' : 'running'}
        </Txt>
        <Btn quiet onPress={again}>Again</Btn>
      </View>
      {!!result?.reason && <Txt size={13}>{result.reason}</Txt>}
      {lines.map(([k, x]) => <Txt key={k} size={13}>{k}: {x}</Txt>)}
      <Txt size={13} dim>{entry.does}</Txt>
      {!!result?.notes && <Txt size={13} dim>{result.notes}</Txt>}
      {more.map((r) => (
        <View key={r.id} style={{ gap: 4 }}>
          <Txt size={13} color={statusColor[r.status]}>{r.id.split('@')[1]}: {statusWord[r.status]} · {r.how} {r.reason}</Txt>
          <Txt size={13} dim>{r.notes}</Txt>
        </View>
      ))}
    </ScrollView>
  );
}
