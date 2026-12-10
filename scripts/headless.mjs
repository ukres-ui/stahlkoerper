// Shared by the picture scripts: an own Vite server (for the app's TypeScript and three.js) and an
// invisible Chrome with software WebGL. Nothing opens on screen.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

export const root = fileURLToPath(new URL('..', import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs `pageFunction(base, ...args)` inside a blank page of the dev server and returns its result. */
export async function renderInPage(pageFunction, args = []) {
  const server = await createServer({
    root,
    logLevel: 'error',
    cacheDir: join(tmpdir(), 'sk-render-vite'),
    optimizeDeps: {
      include: [
        'three',
        'three/examples/jsm/environments/RoomEnvironment.js',
        'three/examples/jsm/geometries/RoundedBoxGeometry.js',
        'three/examples/jsm/utils/BufferGeometryUtils.js',
      ],
    },
    server: { port: 5405, host: '127.0.0.1', hmr: false },
    plugins: [
      {
        name: 'render-page',
        configureServer(s) {
          s.middlewares.use((req, res, next) => {
            if (!req.url?.endsWith('/__render')) return next();
            res.setHeader('content-type', 'text/html');
            res.end('<!doctype html><meta charset="utf-8"><body></body>');
          });
        },
      },
    ],
  });
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  const base = server.config.base;

  const port = 9405;
  const chrome = spawn(
    process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'sk-render-'))}`, '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist', 'about:blank'],
    { stdio: 'ignore' },
  );
  try {
    let page;
    for (let i = 0; i < 40 && !page; i++) {
      await sleep(250);
      try {
        page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
      } catch {
        /* not up yet */
      }
    }
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    let id = 0;
    const waiting = new Map();
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id) waiting.get(msg.id)?.(msg);
    });
    const send = (method, params = {}) =>
      new Promise((done) => {
        waiting.set(++id, done);
        ws.send(JSON.stringify({ id, method, params }));
      });
    await send('Page.enable');
    await send('Page.navigate', { url: `${origin}${base}__render` });
    await sleep(1500);
    const expression = `(${pageFunction})(${[base, ...args].map((a) => JSON.stringify(a)).join(',')})`;
    const answer = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (answer.result.exceptionDetails) throw new Error(answer.result.exceptionDetails.exception?.description ?? answer.result.exceptionDetails.text);
    ws.close();
    return answer.result.result.value;
  } finally {
    chrome.kill();
    await server.close();
  }
}

/** Writes every `{ 'folder/name.webp': dataUrl }` below `dir` and returns the size in KB. */
export function savePictures(dir, pictures) {
  let bytes = 0;
  for (const [name, url] of Object.entries(pictures)) {
    const file = join(dir, name);
    mkdirSync(dirname(file), { recursive: true });
    const data = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    bytes += data.length;
    writeFileSync(file, data);
  }
  return Math.round(bytes / 1024);
}
