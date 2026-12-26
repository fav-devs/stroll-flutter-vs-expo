import { lazy, Suspense, type ComponentType } from 'react';
import { skiaReady } from './skia';

type Pages = typeof import('../tests/skia');
/** A page drawn with Skia. Its code is fetched when the page opens. */
export function lazySkia(name: keyof Pages): ComponentType {
  const Page = lazy(async () => { await skiaReady(); return { default: (await import('../tests/skia'))[name] as ComponentType }; });
  return function Drawn() { return <Suspense fallback={null}><Page /></Suspense>; };
}
