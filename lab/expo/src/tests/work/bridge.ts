import * as Battery from 'expo-battery';
import { getLoadedFonts } from 'expo-font';
import { v } from '../../core/facts';

export const cheapest = () => { getLoadedFonts(); };
export const asked = async () => { await Battery.isLowPowerModeEnabledAsync(); };
export const about = `getLoadedFonts of ${v('expo-font')}, a function in Swift that hands out a stored list and answers at once over JSI`;
export const aboutAsked = `isLowPowerModeEnabledAsync of ${v('expo-battery')}, an async function in Swift that is awaited`;
