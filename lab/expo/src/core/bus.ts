import { useNavigation } from 'expo-router';
import { useEffect } from 'react';
import type { ViewRef } from './ui';

/** How a test page talks to the extra screens it opens. */
export const screens: { scrollTo?: (y: number) => void; there?: () => void; ready?: () => void; detent?: (index: number) => void; stage?: ViewRef | null } = {};

/** Tells each time the system has finished bringing this screen to the front. A screen that is taken away can't tell: it is gone before the motion ends. */
export function useArrival(tell: () => void) {
  const navigation = useNavigation();
  useEffect(() => navigation.addListener('transitionEnd' as never, ((e: { data: { closing: boolean } }) => { if (!e.data.closing) tell(); }) as never), [navigation, tell]);
}
