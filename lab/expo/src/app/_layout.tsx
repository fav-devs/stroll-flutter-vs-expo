import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { begin, blame } from '../core/lab';
import { accent } from '../core/ui';
import { web } from '../core/facts';

// A stray error costs one test, not the run.
if (web) {
  window.addEventListener('error', (e) => blame(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => blame(e.reason));
} else {
  (globalThis as unknown as { ErrorUtils?: { setGlobalHandler(f: (e: unknown) => void): void } }).ErrorUtils?.setGlobalHandler(blame);
}

let begun = false;

export default function Root() {
  const night = useColorScheme() === 'dark', theme = night ? DarkTheme : DefaultTheme;
  useEffect(() => {
    if (begun) return;
    begun = true;
    requestAnimationFrame(() => { begin().catch(blame); });
  }, []);
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <ThemeProvider value={{ ...theme, colors: { ...theme.colors, primary: accent } }}>
          <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
            <Stack.Screen name="index" options={{ title: 'Lab Expo' }} />
            <Stack.Screen name="auto" options={{ animation: 'none', gestureEnabled: false }} />
            <Stack.Screen name="x/tabs" options={{ headerShown: false }} />
            <Stack.Screen name="x/nav" options={{ title: 'Large title', headerLargeTitleEnabled: true }} />
            <Stack.Screen name="x/next" options={{ title: 'Pushed' }} />
            <Stack.Screen name="x/glass" options={({ route }) => {
              const how = (route.params as { how?: string } | undefined)?.how;
              return { title: 'Glass', ...(how === 'modal' ? { presentation: 'modal' } : { animation: how === 'fade' ? 'fade' : 'fade_from_bottom' }) };
            }} />
            <Stack.Screen name="x/search" options={{ title: 'Search' }} />
            <Stack.Screen name="x/zoom" options={{ title: 'Zoomed' }} />
            <Stack.Screen name="x/sheet" options={{
              presentation: 'formSheet', headerShown: false, sheetAllowedDetents: [0.5, 1], sheetInitialDetentIndex: 0,
              sheetGrabberVisible: true, sheetLargestUndimmedDetentIndex: 0, contentStyle: { height: '100%' },
            }} />
          </Stack>
        </ThemeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
