import { CameraView } from 'expo-camera';
import type { CSSProperties } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { v } from '../../core/facts';

interface Live { ready: () => void; bad: (e: Error) => void }
const filter = { filter: 'saturate(1.6) hue-rotate(70deg) contrast(1.2)' } as CSSProperties as ViewStyle;
export const Effect = ({ ready, bad }: Live) => <View style={[StyleSheet.absoluteFill, filter]}><CameraView style={{ flex: 1 }} onCameraReady={ready} onMountError={(e) => bad(new Error(e.message))} /></View>;
export const Both = ({ size, ready, bad }: Live & { size: number }) => (
  <>
    <CameraView style={StyleSheet.absoluteFill} onCameraReady={ready} onMountError={(e) => bad(new Error(e.message))} />
    <View style={{ position: 'absolute', right: 20, top: 20, width: size, height: size, borderRadius: size / 2, overflow: 'hidden', borderWidth: 3, borderColor: '#FFFFFF' }}><CameraView style={{ flex: 1 }} /></View>
  </>
);
export const effectNotes = `A CSS filter on the video element of ${v('expo-camera')}`;
export const bothNotes = `Two CameraViews of ${v('expo-camera')}, two video elements`;
