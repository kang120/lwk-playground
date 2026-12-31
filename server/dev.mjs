import { createServer as httpServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { Readable } from 'node:stream';
import worker from './worker.js';
import { googleSession, isPrivateAsset } from './auth.js';
import { localDatabase } from './local-db.mjs';
const preview = process.argv.includes('--preview');
const portIndex = process.argv.indexOf('--port');
const port = portIndex >= 0 ? Number(process.argv[portIndex + 1]) : 5173;
try { process.loadEnvFile('.env.local'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
const env = {
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
  TRIP_ALLOWED_EMAILS: process.env.TRIP_ALLOWED_EMAILS,
  DB: localDatabase('.sites-runtime/iceland.sqlite'), OWNTRACKS_SERVICE_TOKEN: randomBytes(32).toString('base64url'), TRACKER_OWNER_ID: 'local-preview-owner' };
const vite = preview ? null : await (await import('vite')).createServer({ server: { middlewareMode: true }, appType: 'spa' });
const types = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.jpg':'image/jpeg','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml' };
const server = httpServer(async (req, res) => {
  if (!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress) || req.headers.host !== `127.0.0.1:${port}`) {
    res.writeHead(403); res.end('Local preview only.'); return;
  }
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  if (url.pathname.startsWith('/api/')) {
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) if (typeof value === 'string' && !key.startsWith('oai-authenticated-user-')) headers.set(key, value);
    if (url.pathname !== '/api/owntracks') headers.set('oai-authenticated-user-id', 'local-preview-owner');
    const request = new Request(url, { method: req.method, headers, ...(!['GET','HEAD'].includes(req.method) ? { body: Readable.toWeb(req), duplex: 'half' } : {}) });
    const response = await worker.fetch(request, env);
    const headersOut = Object.fromEntries(response.headers);
    if (response.headers.has('set-cookie')) headersOut['set-cookie'] = response.headers.getSetCookie();
    res.writeHead(response.status, headersOut);
    res.end(Buffer.from(await response.arrayBuffer())); return;
  }
  if (isPrivateAsset(url.pathname) && !await googleSession(new Request(url, { headers: req.headers }), env).catch(() => null)) {
    res.writeHead(401, { 'Cache-Control': 'private, no-store' });
    res.end('Sign in with Google to continue.'); return;
  }
  if (vite) { vite.middlewares(req, res); return; }
  try {
    const root = resolve('dist/client');
    const path = resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!path.startsWith(root + sep)) throw new Error('Invalid path');
    const body = await readFile(path);
    res.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream', 'Cache-Control': isPrivateAsset(url.pathname) ? 'private, no-store' : 'no-cache' }); res.end(body);
  } catch { res.writeHead(404); res.end('Not found'); }
});
server.listen(port, '127.0.0.1', () => console.log(`Iceland Map: http://127.0.0.1:${port}/\nLocal tracker data stays in .sites-runtime/iceland.sqlite.`));
function stop() { server.close(); vite?.close(); env.DB.close(); process.exit(0); }
process.on('SIGINT', stop); process.on('SIGTERM', stop);
