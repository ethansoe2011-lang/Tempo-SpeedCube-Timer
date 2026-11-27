import type { DB } from './types';

/** The signed-in visitor, as reported by the Worker. Only `sub` is guaranteed. */
export interface RemoteUser {
  sub: string;
  name?: string;
  email?: string;
  picture?: string;
}

const credentials: RequestCredentials = 'same-origin';

/** The visitor signed in with Freebuff, or null (signed out, or no Worker present). */
export async function fetchUser(): Promise<RemoteUser | null> {
  try {
    const response = await fetch('/api/me', { headers: { accept: 'application/json' }, credentials });
    if (!response.ok) return null;
    const data = (await response.json()) as { user?: RemoteUser };
    return data.user ?? null;
  } catch {
    return null;
  }
}

/** The account's saved database, or null when it has never synced. */
export async function fetchState(): Promise<DB | null> {
  try {
    const response = await fetch('/api/state', { headers: { accept: 'application/json' }, credentials });
    if (!response.ok) return null;

    const data = (await response.json()) as { payload?: string | null };
    if (!data.payload) return null;

    const parsed = JSON.parse(data.payload) as DB;
    return Array.isArray(parsed.sessions) && parsed.sessions.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

/** Writes the whole database to the account. Returns false when the server refused. */
export async function saveState(db: DB): Promise<boolean> {
  try {
    const response = await fetch('/api/state', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      credentials,
      body: JSON.stringify(db),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export const signInHref = (returnTo = '/'): string =>
  `/auth/freebuff/signin?returnTo=${encodeURIComponent(returnTo)}`;

export const displayName = (user: RemoteUser): string => user.name?.trim() || user.email?.trim() || 'Cuber';
