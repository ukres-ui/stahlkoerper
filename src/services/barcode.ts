/**
 * Barcode reading: the native BarcodeDetector where it exists, otherwise a WebAssembly
 * ZXing build served from this app (iPhone Safari has no BarcodeDetector).
 */

import { isValidGtin } from '../domain/barcode';

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'] as const;

export interface BarcodeReader {
  read(source: HTMLVideoElement | ImageBitmap | HTMLCanvasElement): Promise<string | undefined>;
  readonly engine: 'native' | 'zxing';
}

interface DetectorLike {
  detect(source: HTMLVideoElement | ImageBitmap | HTMLCanvasElement): Promise<{ rawValue: string }[]>;
}

interface NativeCtor {
  new (options: { formats: readonly string[] }): DetectorLike;
  getSupportedFormats(): Promise<string[]>;
}

/** Check digit of EAN and UPC codes; filters misreads. */
export const isValidEan = (code: string): boolean => code.length <= 13 && isValidGtin(code);

function wrap(detector: DetectorLike, engine: BarcodeReader['engine']): BarcodeReader {
  return {
    engine,
    async read(source) {
      const results = await detector.detect(source);
      // UPC-E is shorter than the check rule covers, so trust the engine there.
      return results.map((r) => r.rawValue).find((code) => code.length < 8 || isValidEan(code));
    },
  };
}

export async function createBarcodeReader(): Promise<BarcodeReader> {
  const Native = (globalThis as { BarcodeDetector?: NativeCtor }).BarcodeDetector;
  if (Native) {
    try {
      const supported = await Native.getSupportedFormats();
      if (supported.includes('ean_13'))
        return wrap(new Native({ formats: FORMATS.filter((f) => supported.includes(f)) }), 'native');
    } catch {
      /* fall back to ZXing */
    }
  }
  const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill');
  const base = import.meta.env.BASE_URL;
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? `${base}zxing/${path}` : prefix + path),
    },
  });
  return wrap(new BarcodeDetector({ formats: [...FORMATS] }), 'zxing');
}
