import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Dimensions, PixelRatio, Platform } from 'react-native';
import pkg from '../../package.json';
import type { Run } from './model';

export const web = Platform.OS === 'web';
export const ios = Platform.OS === 'ios';
/** The major iOS version, 0 elsewhere. */
export const iosVersion = ios ? parseInt(String(Platform.Version), 10) : 0;
export const versions = pkg.dependencies as Record<string, string>;
export const v = (name: string) => `${name} ${versions[name].replace(/^[~^]/, '')}`;

function browser(): string {
  const ua = navigator.userAgent;
  const m = /(Edg|Firefox)\/([\d.]+)/.exec(ua) ?? /(Chrome)\/([\d.]+)/.exec(ua) ?? /(Version)\/([\d.]+).*Safari/.exec(ua);
  return m ? `${m[1] === 'Version' ? 'Safari' : m[1]} ${m[2]}` : ua;
}

export function newRun(): Run {
  const d = new Date(), two = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
  const { width, height } = Dimensions.get('window');
  return {
    schema: 1, app: 'expo', run: `expo-${stamp}-${Math.floor(Math.random() * 65536).toString(16).padStart(4, '0')}`,
    framework: `Expo SDK ${Constants.expoConfig?.sdkVersion ?? versions.expo} (expo ${versions.expo.replace('~', '')}, React Native ${versions['react-native']})`,
    mode: __DEV__ ? 'debug' : 'release',
    platform: Platform.OS, os: web ? browser() : String(Device.osVersion ?? Platform.Version),
    device: Device.modelId ?? Device.modelName ?? (web ? 'browser' : 'unknown'), simulator: web ? false : !Device.isDevice,
    screen: { width, height, dpr: PixelRatio.get(), hz: 0 },
    started: d.toISOString(), done: false, tests: [],
  };
}
