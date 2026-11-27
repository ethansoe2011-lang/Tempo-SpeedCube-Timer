/**
 * Tempo worker: Sign in with Freebuff, per-account state in D1, static assets after.
 * No secrets — FREEBUFF_CLIENT_ID, FREEBUFF_ISSUER and APP_ORIGIN are public config
 * injected by the platform on deploy, and the DB binding comes from Sites storage.
 */
import { createFreebuffAuth, isSameOriginRequest } from '@freebuff/auth';

let auth;
let schemaReady = false;

const isLoopback = (origin) => /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin ?? '');

function getAuth(env) {
  auth ??= createFreebuffAuth({
    clientId: env.FREEBUFF_CLIENT_ID,
    issuer: env.FREEBUFF_ISSUER,
    baseUrl: env.APP_ORIGIN,
    allowInsecureLocalhost: isLoopback(env.APP_ORIGIN),
  });
  return auth;
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' },
  });

async function ensureSchema(db) {
  if (schemaReady) return;
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS user_state (sub TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at INTEGER NOT NULL)',
    )
    .run();
  schemaReady = true;
}

export default {
  async fetch(request, env) {
    const freebuff = getAuth(env);

    const handle = async (req) => {
      const url = new URL(req.url);

      if (url.pathname === '/api/ping') {
        return json({ ok: true, worker: 'reached' });
      }

      if (url.pathname === '/api/me') {
        const user = await freebuff.getUser(req);
        return user ? json({ user }) : json({ error: 'sign-in-required' }, 401);
      }

      if (url.pathname === '/api/state') {
        const user = await freebuff.getUser(req);
        if (!user) return json({ error: 'sign-in-required' }, 401);

        if (req.method === 'GET') {
          await ensureSchema(env.DB);
          const row = await env.DB.prepare('SELECT payload, updated_at FROM user_state WHERE sub = ?')
            .bind(user.sub)
            .first();
          return json({ payload: row ? row.payload : null, updatedAt: row ? row.updated_at : null });
        }

        if (req.method === 'PUT') {
          if (!isSameOriginRequest(req, env.APP_ORIGIN)) return json({ error: 'cross-origin' }, 403);

          const body = await req.text();
          if (body.length > 2000000) return json({ error: 'too-large' }, 413);
          try {
            JSON.parse(body);
          } catch {
            return json({ error: 'invalid-json' }, 400);
          }

          await ensureSchema(env.DB);
          const now = Date.now();
          await env.DB.prepare(
            'INSERT INTO user_state (sub, payload, updated_at) VALUES (?, ?, ?) ' +
              'ON CONFLICT(sub) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at',
          )
            .bind(user.sub, body, now)
            .run();

          return json({ ok: true, updatedAt: now });
        }

        return json({ error: 'method-not-allowed' }, 405);
      }

      return env.ASSETS.fetch(req);
    };

    return freebuff.wrap(handle)(request, env);
  },
};
