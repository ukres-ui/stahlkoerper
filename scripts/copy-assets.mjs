// Copies WebAssembly binaries of the camera and barcode libraries into public/ so the app
// can load them from its own origin (offline capable, no third-party requests).
import { cpSync, mkdirSync, copyFileSync } from 'node:fs';

mkdirSync('public/mediapipe/wasm', { recursive: true });
for (const name of ['vision_wasm_internal', 'vision_wasm_nosimd_internal']) {
  for (const ext of ['js', 'wasm']) {
    copyFileSync(`node_modules/@mediapipe/tasks-vision/wasm/${name}.${ext}`, `public/mediapipe/wasm/${name}.${ext}`);
  }
}
mkdirSync('public/zxing', { recursive: true });
cpSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', 'public/zxing/zxing_reader.wasm');
console.log('assets copied');
