const encoder = new TextEncoder();
const sessionLifetime = 8 * 60 * 60;
const flowLifetime = 10 * 60;
const callbackPath = '/api/auth/google/callback';
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function randomToken() {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

async function hash(value) {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))));
}

function cookieName(url, name) {
  return (url.protocol === 'https:' ? '__Host-' : '') + 'lwk-' + name;
}

function readCookie(request, name) {
  const prefix = cookieName(new URL(request.url), name) + '=';
  return request.headers.get('cookie')?.split(';').map(value => value.trim())
    .find(value => value.startsWith(prefix))?.slice(prefix.length) || '';
}

function cookie(url, name, value, lifetime) {
  return cookieName(url, name) + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + lifetime
    + (url.protocol === 'https:' ? '; Secure' : '');
}

function configured(url, env) {
  return Boolean(env.DB && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    && (url.protocol === 'https:' || url.origin.startsWith('http://127.0.0.1:')));
}

function allowedEmail(email, env) {
  if (!env.TRIP_ALLOWED_EMAILS) return true;
  return env.TRIP_ALLOWED_EMAILS.split(',').some(allowed => allowed.trim().toLowerCase() === email.toLowerCase());
}

const now = () => Math.floor(Date.now() / 1000);

export async function googleSession(request, env) {
  const token = readCookie(request, 'session');
  if (!tokenPattern.test(token) || !configured(new URL(request.url), env)) return null;
  const timestamp = now();
  const session = await env.DB.prepare('SELECT email, expires_at FROM google_sessions WHERE token_hash = ? AND expires_at > ?')
    .bind(await hash(token), timestamp).first();
  return session && allowedEmail(session.email, env)
    ? { email: session.email, expiresIn: session.expires_at - timestamp }
    : null;
}

export function isPrivateAsset(pathname) {
  let path;
  try {
    const decoded = decodeURIComponent(pathname).replace(/[\\/]+/g, '/');
    path = new URL('https://assets.invalid' + decoded).pathname;
  } catch {
    return true;
  }
  return path.startsWith('/assets/itinerary/') || path.startsWith('/assets/TripPage-') || path.startsWith('/assets/Finance-')
    || path.startsWith('/assets/maplibre-gl-worker-');
}

function authJson(body, status = 200, extra = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', ...extra } });
}

function redirect(location, ...cookies) {
  const headers = new Headers({ Location: location, 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' });
  for (const value of cookies) headers.append('Set-Cookie', value);
  return new Response(null, { status: 303, headers });
}

async function googleIdentity(code, verifier, redirectUri, env) {
  const tokens = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code, code_verifier: verifier, redirect_uri: redirectUri, grant_type: 'authorization_code',
      client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
    }),
    redirect: 'manual',
    signal: AbortSignal.timeout(8000),
  });
  if (!tokens.ok) {
    const error = await tokens.json().catch(() => ({}));
    const knownErrors = ['invalid_client', 'invalid_grant', 'invalid_request', 'redirect_uri_mismatch'];
    console.warn('Trip OAuth: token exchange rejected', tokens.status,
      knownErrors.includes(error?.error) ? error.error : 'other');
    return null;
  }
  const { access_token: accessToken } = await tokens.json();
  if (typeof accessToken !== 'string' || !accessToken) {
    console.warn('Trip OAuth: token exchange returned no access token');
    return null;
  }
  const userInfo = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: 'Bearer ' + accessToken },
    redirect: 'manual',
    signal: AbortSignal.timeout(8000),
  });
  if (!userInfo.ok) {
    console.warn('Trip OAuth: user info request rejected', userInfo.status);
    return null;
  }
  return userInfo.json();
}

export async function handleAuth(request, env) {
  const url = new URL(request.url);
  const { pathname } = url;
  const method = pathname === '/api/auth/logout' ? 'POST' : 'GET';
  if (request.method !== method) return authJson({ error: 'Method not allowed.' }, 405, { Allow: method });

  if (pathname === '/api/auth/session') {
    return authJson({ configured: configured(url, env), user: await googleSession(request, env) });
  }
  if (pathname === '/api/auth/logout') {
    if (request.headers.get('origin') !== url.origin) return authJson({ error: 'Invalid request origin.' }, 403);
    const token = readCookie(request, 'session');
    if (env.DB && tokenPattern.test(token)) {
      await env.DB.prepare('DELETE FROM google_sessions WHERE token_hash = ?').bind(await hash(token)).run();
    }
    return redirect('/#portfolio', cookie(url, 'session', '', 0), cookie(url, 'oauth', '', 0));
  }
  if (pathname !== '/api/auth/google' && pathname !== callbackPath) return authJson({ error: 'Not found.' }, 404);
  const starting = pathname === '/api/auth/google';
  const [state, verifier, savedSection] = starting ? [] : readCookie(request, 'oauth').split('.');
  const requestedSection = starting ? url.searchParams.get('return') : savedSection;
  const section = ['finance', 'finance-snapshots'].includes(requestedSection) ? requestedSection : 'trip';
  const destination = '#' + section;
  if (!configured(url, env)) return redirect('/?auth=unavailable' + destination);
  const redirectUri = url.origin + callbackPath;

  if (starting) {
    const flowState = randomToken();
    const flowVerifier = randomToken();
    const google = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    google.search = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirectUri, response_type: 'code',
      scope: 'openid email', state: flowState, code_challenge: await hash(flowVerifier), code_challenge_method: 'S256',
      prompt: 'select_account',
    });
    return redirect(google.href, cookie(url, 'oauth', [flowState, flowVerifier, section].join('.'), flowLifetime));
  }

  const clearFlow = cookie(url, 'oauth', '', 0);
  const code = url.searchParams.get('code');
  const failure = () => redirect('/?auth=failed' + destination, clearFlow);
  if (url.searchParams.has('error') || !code) {
    console.warn('Trip OAuth: callback has no usable authorization code');
    return failure();
  }
  if (!tokenPattern.test(state) || !tokenPattern.test(verifier) || state !== url.searchParams.get('state')) {
    console.warn('Trip OAuth: callback state cookie missing or different');
    return redirect('/?auth=restart' + destination, clearFlow);
  }

  let stage = 'Google identity request';
  try {
    const identity = await googleIdentity(code, verifier, redirectUri, env);
    if (!identity) return failure();
    if (identity.email_verified !== true || typeof identity.email !== 'string' || !identity.email
      || typeof identity.sub !== 'string' || !identity.sub) {
      console.warn('Trip OAuth: Google identity missing required claims');
      return failure();
    }
    if (!allowedEmail(identity.email, env)) return redirect('/?auth=denied' + destination, clearFlow);

    stage = 'session storage';
    const token = randomToken();
    const previousToken = readCookie(request, 'session');
    const timestamp = now();
    const statements = [
      env.DB.prepare('DELETE FROM google_sessions WHERE expires_at <= ?').bind(timestamp),
      env.DB.prepare('INSERT INTO google_sessions (token_hash, email, expires_at) VALUES (?, ?, ?)')
        .bind(await hash(token), identity.email, timestamp + sessionLifetime),
    ];
    if (tokenPattern.test(previousToken)) {
      statements.push(env.DB.prepare('DELETE FROM google_sessions WHERE token_hash = ?').bind(await hash(previousToken)));
    }
    await env.DB.batch(statements);
    return redirect('/' + destination, clearFlow, cookie(url, 'session', token, sessionLifetime));
  } catch {
    console.warn('Trip OAuth: exception during ' + stage);
    return failure();
  }
}
