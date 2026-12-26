import { Skia } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { NativePreviewView, usePreviewOutput } from 'react-native-vision-camera';
import { SkiaCamera } from 'react-native-vision-camera-skia';
import { v } from '../../core/facts';

const pixels = `
uniform shader image; uniform float size;
half4 main(float2 p) {
  float2 q = (floor(p / size) + 0.5) * size;
  half4 c = image.eval(q);
  half l = dot(c.rgb, half3(0.299, 0.587, 0.114));
  half3 duo = mix(half3(0.10, 0.05, 0.35), half3(1.0, 0.75, 0.55), l);
  return half4(mix(c.rgb, duo, 0.7), 1.0);
}`;

/** The live picture through a pixel shader. */
export function Effect({ ready, bad }: { ready: () => void; bad: (e: Error) => void }) {
  const source = useMemo(() => Skia.RuntimeEffect.Make(pixels), []);
  if (!source) throw new Error('the shader does not compile');
  return (
    <SkiaCamera style={StyleSheet.absoluteFill} device="back" isActive onStarted={ready} onError={bad} onFrame={(frame, render) => {
      'worklet';
      render(({ canvas, frameTexture }) => {
        const paint = Skia.Paint(), image = frameTexture.makeShaderOptions(0, 0, 1, 0);
        paint.setShader(source.makeShaderWithChildren([frame.width / 60], [image]));
        canvas.drawRect(Skia.XYWHRect(0, 0, frameTexture.width(), frameTexture.height()), paint);
      });
      frame.dispose();
    }} />
  );
}

/** One camera session with two pictures: the system's preview layer behind, and the frames drawn into a circle in front. */
export function Both({ size, ready, bad }: { size: number; ready: () => void; bad: (e: Error) => void }) {
  const preview = usePreviewOutput(), outputs = useMemo(() => [preview], [preview]);
  return (
    <>
      <NativePreviewView style={StyleSheet.absoluteFill} previewOutput={preview} />
      <View style={{ position: 'absolute', right: 20, top: 20, width: size, height: size, borderRadius: size / 2, overflow: 'hidden', borderWidth: 3, borderColor: '#FFFFFF' }}>
        <SkiaCamera style={StyleSheet.absoluteFill} device="back" isActive outputs={outputs} onStarted={ready} onError={bad} onFrame={(frame, render) => {
          'worklet';
          render(({ canvas, frameTexture }) => { canvas.drawImage(frameTexture, 0, 0); });
          frame.dispose();
        }} />
      </View>
    </>
  );
}
const kit = `${v('react-native-vision-camera')} and ${v('react-native-vision-camera-skia')}`;
export const effectNotes = `A Skia pixel shader on every camera frame through ${kit}. It copies each finished frame back to the processor and hands it to the JavaScript thread before it is shown`;
export const bothNotes = `${kit}: the system's preview layer behind, and the same frames drawn by Skia in the circle, both from one camera session`;
