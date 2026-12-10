/**
 * Sync server for Stahlkörper: a Cloudflare Worker with one key-value store (KV).
 * It only ever sees an address (64 hex characters) and an encrypted blob. It cannot read the data.
 *
 *   GET  /v1/<id>   -> 404 when nothing is stored, otherwise { version, updatedAt, blob }
 *   DELETE /v1/<id> -> removes the entry (only the owner of the secret address knows it)
 *   PUT  /v1/<id>   header If-Match: <version the client knows, "0" for none>, body: the blob as text
 *                   -> { version }, or 409 { version } when somebody else wrote in between
 *
 * The version is a random token, not a counter: two writes that race each other can never end up with the same
 * version, so a device always notices that the stored copy is not the one it wrote. KV has no atomic
 * compare-and-set, so a very rare race is possible; the app then merges both copies on the next round trip.
 *
 * Settings (wrangler.toml): the KV binding DATA, and optionally ALLOWED_ORIGIN (the web address of the app).
 *
 * Everything below /arena/v1/ (live duels, world ranking, weekly league) lives in arena.js.
 */
/* global Response, URL, crypto */
import { handleArena } from './arena.js';

// Durable Object classes have to be exported from the main module.
export { Lobby, Ranking, Room } from './arena.js';

const MAX_BYTES = 6_000_000;

export default {
  async fetch(request, env) {
    const allowed = env.ALLOWED_ORIGIN || 'https://ukres-ui.github.io';
    const origin = request.headers.get('Origin') || '';
    // The whole host name: `http://localhost.example.com` is a foreign web page.
    const local = /^http:\/\/localhost(:\d+)?$/.test(origin);
    const cors = {
      // The local dev server passes the origin check below, so the browser needs its own origin echoed back too.
      'Access-Control-Allow-Origin': origin === allowed || local ? origin : allowed,
      'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, If-Match, Authorization',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    const reply = (body, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    // Only the app itself may use the server from a browser.
    if (origin && origin !== allowed && !local) return reply({ error: 'origin' }, 403);

    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/arena/v1/')) {
      try {
        return await handleArena(request, env, pathname.slice('/arena/v1/'.length), reply);
      } catch {
        return reply({ error: 'server' }, 500);
      }
    }

    const match = pathname.match(/^\/v1\/([0-9a-f]{64})$/);
    if (!match) return reply({ error: 'not found' }, 404);
    const id = match[1];

    if (request.method === 'GET') {
      const { value, metadata } = await env.DATA.getWithMetadata(id);
      if (value === null) return reply({ error: 'none' }, 404);
      return reply({ version: metadata?.version ?? 'legacy', updatedAt: metadata?.updatedAt ?? 0, blob: value });
    }

    if (request.method === 'PUT') {
      const length = Number(request.headers.get('Content-Length') || 0);
      if (length > MAX_BYTES) return reply({ error: 'too big' }, 413);
      const body = await request.text();
      if (body.length > MAX_BYTES) return reply({ error: 'too big' }, 413);
      if (!/^[A-Za-z0-9+/=]+$/.test(body)) return reply({ error: 'bad body' }, 400);
      const expected = request.headers.get('If-Match') || '0';
      const { metadata } = await env.DATA.getWithMetadata(id);
      const current = metadata?.version ?? '0';
      if (expected !== current) return reply({ error: 'conflict', version: current }, 409);
      const version = crypto.randomUUID();
      await env.DATA.put(id, body, { metadata: { version, updatedAt: Date.now() } });
      return reply({ version });
    }

    if (request.method === 'DELETE') {
      await env.DATA.delete(id);
      return reply({ deleted: true });
    }

    return reply({ error: 'method' }, 405);
  },
};
