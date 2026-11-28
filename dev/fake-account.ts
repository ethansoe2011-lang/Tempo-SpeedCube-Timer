import type { Plugin } from 'vite';

/**
 * A stand-in for the Worker's account API, so the signed-in merge can be exercised with
 * `npm run dev` instead of a real Freebuff sign-in. It only exists in the dev server: the
 * plugin is applied in `serve` mode, so nothing here reaches the app bundle or production.
 *
 *   POST /api/dev/signin  {"sub":"dev-alice"}   sign in as that account (sets a cookie)
 *   POST /api/dev/signout                       sign out again
 *   GET  /api/dev/state?sub=dev-alice           read a stored payload
 *   DELETE /api/dev/state?sub=dev-alice         forget a stored payload
 *
 * `/api/me` and `/api/state` answer the way the Worker does: 401 while signed out, and one
 * opaque JSON payload per `sub`, kept in memory for the life of the dev server.
 */

const COOKIE = 'tempo_dev_sub';
const MAX_PAYLOAD = 2000000;

function readCookie(header: string | undefined): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === COOKIE) return decodeURIComponent(rest.join('='));
  }
  return null;
}

function readBody(req: { on: (event: string, cb: (chunk?: unknown) => void) => void }): Promise<string> {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk) => {
      body += String(chunk ?? '');
    });
    req.on('end', () => resolve(body));
  });
}

export function fakeAccountApi(): Plugin {
  const states = new Map<string, string>();

  return {
    name: 'tempo-fake-account',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        const path = url.pathname;
        if (!path.startsWith('/api/')) return next();

        const send = (status: number, body: unknown) => {
          res.statusCode = status;
          res.setHeader('content-type', 'application/json');
          res.setHeader('cache-control', 'private, no-store');
          res.end(JSON.stringify(body));
        };

        const sub = readCookie(req.headers.cookie);
        const log = (line: string) => server.config.logger.info(`[fake-account] ${line}`);

        void (async () => {
          if (path === '/api/me') {
            return sub ? send(200, { user: { sub, name: sub } }) : send(401, { error: 'sign-in-required' });
          }

          if (path === '/api/state') {
            if (!sub) return send(401, { error: 'sign-in-required' });

            if (req.method === 'GET') {
              const payload = states.get(sub) ?? null;
              return send(200, { payload, updatedAt: payload ? Date.now() : null });
            }

            if (req.method === 'PUT') {
              const body = await readBody(req);
              if (body.length > MAX_PAYLOAD) return send(413, { error: 'too-large' });
              try {
                JSON.parse(body);
              } catch {
                return send(400, { error: 'invalid-json' });
              }
              states.set(sub, body);
              log(`stored ${body.length} bytes for ${sub}`);
              return send(200, { ok: true, updatedAt: Date.now() });
            }

            return send(405, { error: 'method-not-allowed' });
          }

          if (path === '/api/dev/signin' && req.method === 'POST') {
            const body = await readBody(req);
            let wanted = 'dev-account';
            try {
              const parsed = JSON.parse(body || '{}') as { sub?: unknown };
              if (typeof parsed.sub === 'string' && parsed.sub) wanted = parsed.sub;
            } catch {
              return send(400, { error: 'invalid-json' });
            }
            res.setHeader('set-cookie', `${COOKIE}=${encodeURIComponent(wanted)}; Path=/; HttpOnly; SameSite=Lax`);
            log(`signed in as ${wanted}`);
            return send(200, { user: { sub: wanted, name: wanted } });
          }

          if (path === '/api/dev/signout' && req.method === 'POST') {
            res.setHeader('set-cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
            log('signed out');
            return send(200, { ok: true });
          }

          if (path === '/api/dev/state') {
            const target = url.searchParams.get('sub') ?? '';
            if (req.method === 'DELETE') {
              states.delete(target);
              return send(200, { ok: true });
            }
            return send(200, { sub: target, payload: states.get(target) ?? null });
          }

          return send(404, { error: 'no such dev route' });
        })().catch((error: unknown) => {
          send(500, { error: 'dev-route-failed', detail: String(error) });
        });
      });
    },
  };
}
