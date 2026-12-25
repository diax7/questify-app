import { ZXING_WASM_PATH, type ReadFrame } from "#src/lib/kiosk.ts";

let loaded: Promise<ReadFrame> | undefined;

async function load(): Promise<ReadFrame> {
  const zxing = await import("zxing-wasm/reader");
  // Instantiated now, so a wasm that cannot load fails here once rather than on every frame.
  await zxing.prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) =>
        path.endsWith(".wasm") ? ZXING_WASM_PATH : `${prefix}${path}`,
    },
    fireImmediately: true,
  });
  return (image) => zxing.readBarcodes(image, { formats: ["QRCode"], maxNumberOfSymbols: 1 });
}

/**
 * The self-hosted QR reader (ADR-245), brought up once for the life of the page: a kiosk that loses its connection all
 * day long never starts a second copy of it. A load that failed is forgotten, so the next call tries again.
 */
export function qrReader(): Promise<ReadFrame> {
  loaded ??= load().catch((error: unknown) => {
    loaded = undefined;
    throw error;
  });
  return loaded;
}
