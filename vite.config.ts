import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const base = process.env.BASE_PATH ?? '/stahlkoerper/';
const beta = process.env.VITE_CHANNEL === 'beta';
/** The beta has its own (inverted) icons. */
const prefix = beta ? 'beta-' : '';
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/** Content-Security-Policy only for production builds (the dev server needs inline scripts). */
function cspPlugin(): Plugin {
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://images.openfoodfacts.org https://tile.openstreetmap.org",
    "connect-src 'self' https://world.openfoodfacts.org https://de.openfoodfacts.org https://tile.openstreetmap.org https://nominatim.openstreetmap.org https://routing.openstreetmap.de https://*.workers.dev wss://stahlkoerper-sync.stahlkoerper.workers.dev",
    "font-src 'self'",
    "media-src 'self' blob: mediastream:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
  return {
    name: 'stahl-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace('<!--csp-->', `<meta http-equiv="Content-Security-Policy" content="${csp}">`);
    },
  };
}

const mediapipeVersion = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).dependencies['@mediapipe/tasks-vision'] as string;

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  build: {
    target: ['es2022', 'safari16.4'],
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
  plugins: [
    preact(),
    cspPlugin(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: beta ? 'Stahlkörper Beta' : 'Stahlkörper',
        short_name: beta ? 'SK Beta' : 'Stahlkörper',
        description: '100 Liegestütze, Core, Ausdauer und Ernährung. Ohne Konto bleiben deine Daten auf deinem Gerät.',
        lang: 'de',
        dir: 'ltr',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        scope: './',
        theme_color: '#000000',
        background_color: '#000000',
        categories: ['health', 'fitness', 'sports'],
        icons: [
          { src: `icons/${prefix}icon-192.png`, sizes: '192x192', type: 'image/png' },
          { src: `icons/${prefix}icon-512.png`, sizes: '512x512', type: 'image/png' },
          { src: `icons/${prefix}icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Liegestütze zählen', url: './#/zaehler', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Training starten', url: './#/training', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Essen eintragen', url: './#/essen', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,svg,png,json,txt,bin,webp}', 'zxing/*.wasm'],
        // The first visit is controlled at once, so camera files get cached right away.
        clientsClaim: true,
        // The large camera binaries are cached on first use instead of precached.
        globIgnores: ['mediapipe/**', 'models/**'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/(mediapipe|models)\//.test(url.pathname),
            handler: 'CacheFirst',
            // A new library version must not keep serving the old binaries.
            options: { cacheName: `stahl-vision-${mediapipeVersion}`, expiration: { maxEntries: 12 }, cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: /^https:\/\/(world|de)\.openfoodfacts\.org\//,
            handler: 'NetworkFirst',
            options: { cacheName: 'stahl-off-v1', networkTimeoutSeconds: 4, expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 90 }, cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: /^https:\/\/images\.openfoodfacts\.org\//,
            handler: 'CacheFirst',
            options: { cacheName: 'stahl-offimg-v1', expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 90 }, cacheableResponse: { statuses: [0, 200] } },
          },
          {
            urlPattern: /^https:\/\/tile\.openstreetmap\.org\//,
            handler: 'CacheFirst',
            options: { cacheName: 'stahl-tiles-v1', expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
});
