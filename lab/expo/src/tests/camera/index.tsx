import { Camera, CameraView } from 'expo-camera';
import * as Device from 'expo-device';
import { BlurView } from 'expo-blur';
import { File } from 'expo-file-system';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { ios, v, web } from '../../core/facts';
import type { Defs } from '../../core/model';
import { useScript, useT } from '../../core/T';
import { Btn, Center, Txt } from '../../core/ui';
import { frames, within } from '../../core/wait';
import { hasGlass, UIGlass } from '../glass/Glass';
import { Both, bothNotes, Effect, effectNotes } from './Live';

async function noCamera(): Promise<string | undefined> {
  if (web && !navigator.mediaDevices) return 'a browser gives the camera only to pages on https or localhost';
  if (!web && !Device.isDevice) return 'a simulator has no camera';
  if (web && !(await navigator.mediaDevices.enumerateDevices()).some((d) => d.kind === 'videoinput')) return 'no camera';
  const { granted } = await Camera.requestCameraPermissionsAsync();
  return granted ? undefined : 'no permission for the camera';
}
/** A promise for the moment the camera says that it runs. It can say so before anyone asks. */
function useReady() {
  const make = () => { let done = () => {}, bad = (_: Error) => {}; const up = new Promise<void>((a, b) => { done = a; bad = b; }); up.catch(() => {}); return { up, done, bad }; };
  const [wait] = useState(() => ({ now: make() }));
  return { again: () => { wait.now = make(); }, up: () => within(15000, wait.now.up, 'the camera'), ready: () => wait.now.done(), bad: (e: Error) => wait.now.bad(e) };
}

function Start() {
  const [on, setOn] = useState(0), { again, up, ready, bad } = useReady();
  useScript(async (t) => {
    for (let i = 1; i <= 3; i++) {
      setOn(0); await t.sleep(800);
      again();
      const start = performance.now();
      setOn(i);
      await up(); await frames(1);
      t.sample('ready_ms', performance.now() - start);
    }
    await t.sleep(700);
    await t.shot('show');
  });
  return <View style={{ flex: 1, backgroundColor: '#000000' }}>{on > 0 && <CameraView key={on} style={{ flex: 1 }} onCameraReady={ready} onMountError={(e) => bad(new Error(e.message))} />}</View>;
}

function Over() {
  const { clock } = useT(), { up, ready, bad } = useReady();
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: Math.sin(clock.value * 2) * 50 }, { translateY: Math.cos(clock.value * 1.5) * 60 }] }));
  useScript(async (t) => { await up(); await t.sleep(700); await t.play(3000); await t.hold(1); await t.shot('middle'); });
  return (
    <View style={{ flex: 1, backgroundColor: '#000000' }}>
      <Both size={130} ready={ready} bad={bad} />
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
        <Animated.View style={[{ width: 260, height: 120 }, style]}>
          {hasGlass ? <UIGlass style={StyleSheet.absoluteFill} /> : <BlurView intensity={60} tint="light" style={[StyleSheet.absoluteFill, { borderRadius: 32, overflow: 'hidden' }]} />}
          <Center><Txt bold color="#FFFFFF">Over the camera</Txt></Center>
        </Animated.View>
      </View>
    </View>
  );
}

function Shaded() {
  const { up, ready, bad } = useReady();
  useScript(async (t) => { await up(); await t.sleep(900); await t.play(3000); await t.shot('middle'); });
  return <View style={{ flex: 1, backgroundColor: '#000000' }}><Effect ready={ready} bad={bad} /></View>;
}

function Photo() {
  const camera = useRef<CameraView>(null), { up, ready, bad } = useReady();
  useScript(async (t) => {
    await up(); await t.sleep(1200);
    let size = '';
    for (let i = 0; i < 3; i++) {
      const start = performance.now();
      const photo = await within(15000, camera.current!.takePictureAsync(), 'the photo');
      t.sample('photo_ms', performance.now() - start);
      if (!photo?.uri) throw new Error('no file');
      t.metric('megapixels', (photo.width * photo.height) / 1e6);
      const bytes = web ? (await (await fetch(photo.uri)).blob()).size : new File(photo.uri).size;
      size = `${photo.width} × ${photo.height}, ${Math.round(bytes / 1024)} KB`;
      await t.sleep(400);
    }
    t.note(size);
  });
  return <CameraView ref={camera} style={{ flex: 1 }} mode="picture" animateShutter={false} onCameraReady={ready} onMountError={(e) => bad(new Error(e.message))} />;
}

function Scan() {
  const t = useT(), [text, setText] = useState('');
  return (
    <View style={{ flex: 1 }}>
      <CameraView style={{ flex: 1 }} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => { if (!text) { setText(data); t.note(`Read: ${data}`); t.finish('pass'); } }} />
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: 16, padding: 14, borderRadius: 16, backgroundColor: '#000000B0', gap: 10 }}>
        <Txt color="#FFFFFF">{text || 'Point the camera at a QR code.'}</Txt>
        {text ? <Btn quiet onPress={() => setText('')}>Next</Btn> : null}
      </View>
    </View>
  );
}

const kit = `CameraView of ${v('expo-camera')}${web ? ', a video element' : ', AVFoundation'}`;
export const camera: Defs = {
  'camera.start': { how: 'library', skip: noCamera, Page: Start, notes: `${kit}. Until onCameraReady and one more frame, 3 times` },
  'camera.over': { how: 'library', skip: noCamera, Page: Over, notes: `${bothNotes}. The panel is ${hasGlass ? `liquid glass of ${v('expo-glass-effect')}` : `a blur of ${v('expo-blur')}`}` },
  'camera.effect': { how: 'library', skip: noCamera, Page: Shaded, notes: effectNotes },
  'camera.photo': { how: 'library', skip: noCamera, Page: Photo, notes: `${kit}, takePictureAsync` },
  'camera.scan': { how: 'library', skip: noCamera, Page: Scan, notes: `${kit}${ios ? ' with its metadata output' : ''}` },
};
