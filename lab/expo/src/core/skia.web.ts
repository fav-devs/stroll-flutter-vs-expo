declare global { var __lab: string | undefined }
/** In a browser Skia is a WebAssembly file of 8 MB, fetched only when a test needs it. */
export const skiaReady = async () => {
  const { LoadSkiaWeb } = await import('@shopify/react-native-skia/lib/module/web');
  await LoadSkiaWeb({ locateFile: () => `${globalThis.__lab ?? ''}/canvaskit.wasm` });
};
