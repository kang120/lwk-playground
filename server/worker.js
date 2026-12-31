import { googleSession, handleAuth, isPrivateAsset } from './auth.js';

const encoder = new TextEncoder();
const publicDeviceId = '99DEF30C-4EFE-4A46-8123-1CE805739070';
const publicDeviceLabel = 'iPhone 14 Pro Max';
export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function json(value, status = 200, extra = {}) {
  return Response.json(value, { status, headers: {
    'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', ...extra,
  } });
}
async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
}
export async function equalSecret(left, right) {
  const [a, b] = await Promise.all([digest(left), digest(right)]);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}
export async function trackerPassword(serviceToken) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(serviceToken), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode('iceland-owntracks-ingest-v1')));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
export async function ownTracksConfig(origin, serviceToken, includeSitesHeader = true) {
  if (!serviceToken) throw new HttpError(503, 'The iPhone connection has not been configured on this server.');
  return {
    _type: 'configuration', mode: 3, auth: true,
    username: 'iceland', password: await trackerPassword(serviceToken),
    url: origin + '/api/owntracks', deviceId: 'iphone', tid: 'IS',
    ...(includeSitesHeader ? { httpHeaders: 'OAI-Sites-Authorization: Bearer ' + serviceToken } : {}),
    monitoring: 0, locatorInterval: 30, locatorDisplacement: 25,
    ignoreInaccurateLocations: 100, days: 30, positions: 5000,
    extendedData: false, cmd: false, allowRemoteLocation: false,
    remoteConfiguration: false, encryptionKey: '',
  };
}
async function requireTracker(request, env) {
  if (!env.OWNTRACKS_SERVICE_TOKEN) throw new HttpError(503, 'Tracker connection is not configured.');
  const expected = 'iceland:' + await trackerPassword(env.OWNTRACKS_SERVICE_TOKEN);
  if (!await equalSecret(basicCredentials(request), expected)) throw new HttpError(401, 'Tracker authentication failed.');
}
function basicCredentials(request) {
  const header = request.headers.get('authorization') || '';
  try { if (header.startsWith('Basic ') && header.length < 1024) return atob(header.slice(6)); } catch {}
  return '';
}
function isTrackerOwner(request, env) {
  if (env.HOSTING_PROVIDER === 'cloudflare') {
    return Boolean(env.TRACKER_ADMIN_PASSWORD) && equalSecret(basicCredentials(request), 'owner:' + env.TRACKER_ADMIN_PASSWORD);
  }
  return Boolean(env.TRACKER_OWNER_ID && request.headers.get('oai-authenticated-user-id') === env.TRACKER_OWNER_ID);
}
async function readJson(request) {
  const limit = 64 * 1024;
  if (Number(request.headers.get('content-length')) > limit) throw new HttpError(413, 'Tracker message is too large.');
  const reader = request.body?.getReader();
  if (!reader) return null;
  let length = 0;
  const chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) { await reader.cancel(); throw new HttpError(413, 'Tracker message is too large.'); }
    chunks.push(value);
  }
  if (!length) return null;
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new HttpError(400, 'Expected an OwnTracks JSON message.'); }
}
export async function locationRecord(payload, device, now = Date.now()) {
  if (!payload || Array.isArray(payload) || typeof payload !== 'object') throw new HttpError(400, 'Invalid tracker message.');
  if (payload._type === 'encrypted') throw new HttpError(400, 'Use the provided HTTPS configuration without additional payload encryption.');
  if (typeof payload._type !== 'string') throw new HttpError(400, 'Missing OwnTracks message type.');
  if (payload._type !== 'location') return null;
  const { lat, lon, tst, acc } = payload;
  // Accuracy describes uncertainty, not validity. Coarse fixes must not block uploads.
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180
    || !Number.isInteger(tst) || tst < 946684800 || tst > Math.floor(now / 1000) + 86400
    || (acc != null && (!Number.isFinite(acc) || acc < 0))) {
    throw new HttpError(400, 'Invalid location coordinates, timestamp, or accuracy.');
  }
  const fingerprint = `${device}:${tst}:${lat}:${lon}`;
  const id = [...await digest(fingerprint)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return { id, device, observed_at: tst, latitude: lat, longitude: lon, accuracy: acc ?? null, received_at: Math.floor(now / 1000) };
}
function database(env) {
  if (!env.DB) throw new HttpError(503, 'Route storage is unavailable. Please try again later.');
  return env.DB;
}
async function exchangeHistory() {
  const today = new Date();
  const from = new Date(today.getTime() - 366 * 86400000).toISOString().slice(0, 10);
  const to = today.toISOString().slice(0, 10);
  const source = new URL('https://api.frankfurter.dev/v2/rates');
  source.search = new URLSearchParams({ base: 'SGD', quotes: 'MYR', providers: 'MAS', from, to });
  const response = await fetch(source, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new HttpError(503, 'The exchange-rate source is temporarily unavailable.');
  const rows = await response.json();
  const rates = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row?.base === 'SGD' && row.quote === 'MYR' && /^\d{4}-\d{2}-\d{2}$/.test(row.date)
      && row.date >= from && row.date <= to && Number.isFinite(row.rate) && row.rate > 0) {
      rates.set(row.date, row.rate);
    }
  }
  if (!rates.size) throw new HttpError(503, 'The exchange-rate source returned no usable rates.');
  return json({ history: Array.from(rates, ([date, rate]) => ({ date, rate })).sort((a, b) => a.date.localeCompare(b.date)) },
    200, { 'Cache-Control': 'public, max-age=300' });
}

export async function handleApi(request, env) {
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/auth/')) return handleAuth(request, env);
  if (url.pathname === '/api/owntracks') {
    if (request.method !== 'POST') return json({ error: 'Use POST for tracker updates.' }, 405, { Allow: 'POST' });
    await requireTracker(request, env);
    const payload = await readJson(request);
    if (payload == null) return json([]);
    const messages = Array.isArray(payload) ? payload : [payload];
    if (!messages.length || messages.length > 100) throw new HttpError(400, 'Invalid tracker message batch.');
    const device = request.headers.get('x-limit-d') || 'iphone';
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(device)) throw new HttpError(400, 'Invalid tracker device identifier.');
    const records = (await Promise.all(messages.map(message => locationRecord(message, device)))).filter(Boolean);
    // Validate the complete batch before writing; acknowledge only after durable storage succeeds.
    if (records.length) await database(env).batch(records.map(point => database(env).prepare(
      'INSERT INTO tracker_points (id,device,observed_at,latitude,longitude,accuracy,received_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING'
    ).bind(point.id, point.device, point.observed_at, point.latitude, point.longitude, point.accuracy, point.received_at)));
    return json([]);
  }
  if (request.method !== 'GET') return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET' });
  if (url.pathname === '/api/exchange/sgd-myr') return exchangeHistory();
  if (['/api/tracker/status', '/api/tracker/points'].includes(url.pathname) && !await googleSession(request, env)) {
    return json({ error: 'Sign in with Google to view Trip.' }, 401);
  }
  if (url.pathname === '/api/tracker/config' || url.pathname === '/api/tracker/settings') {
    const directHosting = env.HOSTING_PROVIDER === 'cloudflare';
    if (!await isTrackerOwner(request, env)) {
      return json({ error: 'Tracker setup is available to the site owner.' }, 401,
        directHosting ? { 'WWW-Authenticate': 'Basic realm="Tracker setup"' } : {});
    }
    const config = await ownTracksConfig(url.origin, env.OWNTRACKS_SERVICE_TOKEN, !directHosting);
    return json(config, 200, url.pathname === '/api/tracker/config'
      ? { 'Content-Disposition': 'attachment; filename="Iceland-iPhone.otrc"', 'Content-Type': 'application/json; charset=utf-8' }
      : {});
  }
  if (url.pathname === '/api/tracker/status') {
    const status = await database(env).prepare('SELECT COUNT(*) AS count, MAX(observed_at) AS latest, MAX(received_at) AS received FROM tracker_points WHERE device = ?').bind(publicDeviceId).first();
    return json({ canConfigure: await isTrackerOwner(request, env),
      ownerPasswordLogin: env.HOSTING_PROVIDER === 'cloudflare' && !!env.TRACKER_ADMIN_PASSWORD,
      configured: !!env.OWNTRACKS_SERVICE_TOKEN, count: status.count, latest: status.latest, received: status.received });
  }
  if (url.pathname === '/api/tracker/points') {
    const value = url.searchParams.get('after') || '0';
    if (!/^\d{1,15}$/.test(value)) throw new HttpError(400, 'Invalid route cursor.');
    const after = Number(value);
    if (!Number.isSafeInteger(after)) throw new HttpError(400, 'Invalid route cursor.');
    const { results } = await database(env).prepare(
      'SELECT sequence,id,observed_at,latitude,longitude,accuracy,received_at FROM tracker_points INDEXED BY tracker_points_device_sequence_idx WHERE device = ? AND sequence > ? ORDER BY sequence LIMIT 2001'
    ).bind(publicDeviceId, after).all();
    const rows = results.slice(0, 2000);
    return json({ points: rows.map(row => ({
      id: row.id, sequence: row.sequence, device: publicDeviceLabel,
      lat: row.latitude, lng: row.longitude, accuracy: row.accuracy,
      timestamp: new Date(row.observed_at * 1000).toISOString(), receivedAt: new Date(row.received_at * 1000).toISOString(),
    })), next: rows.at(-1)?.sequence ?? after, hasMore: results.length > 2000 });
  }
  return json({ error: 'Not found.' }, 404);
}
export default {
  async fetch(request, env) {
    try {
      const pathname = new URL(request.url).pathname;
      if (pathname.startsWith('/api/')) return await handleApi(request, env);
      const privateAsset = isPrivateAsset(pathname);
      if (privateAsset && !await googleSession(request, env)) return json({ error: 'Sign in with Google to continue.' }, 401);
      if (env.ASSETS) {
        const asset = await env.ASSETS.fetch(request);
        if (!privateAsset) return asset;
        const response = new Response(asset.body, asset);
        response.headers.set('Cache-Control', 'private, no-store');
        return response;
      }
      // Replaced at build time with a map of the compiled web app's static files.
      const file = ICELAND_ASSETS[pathname === '/' ? '/index.html' : pathname];
      if (!file || !['GET','HEAD'].includes(request.method)) return new Response('Not found', { status: 404 });
      const bytes = Uint8Array.from(atob(file.data), character => character.charCodeAt(0));
      return new Response(request.method === 'HEAD' ? null : bytes, { headers: {
        'Content-Type': file.type, 'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Cache-Control': privateAsset ? 'private, no-store' : pathname === '/sw.js' || pathname === '/' || pathname.endsWith('.html') ? 'private, no-cache' : 'private, max-age=86400',
      } });
    } catch (error) {
      // Do not log request bodies, headers, coordinates, or configuration secrets.
      return json({ error: error instanceof HttpError ? error.message : 'Could not save or load route data. Please try again.' }, error.status || 503);
    }
  },
};
const ICELAND_ASSETS = /* ICELAND_ASSETS */ {};
