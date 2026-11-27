/**
 * Local accounts. Names, salted password hashes and the signed-in id live in
 * localStorage, so this separates profiles on one device — it is not a security
 * boundary and it never talks to a server.
 */

export interface Account {
  id: string;
  name: string;
  salt: string;
  hash: string;
  created: number;
}

const ACCOUNTS_KEY = 'tempo.accounts.v1';
const SESSION_KEY = 'tempo.auth.v1';

const randomHex = (bytes: number): string => {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return Array.from(buffer, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const toHex = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');

async function hashPassword(salt: string, password: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  return toHex(await crypto.subtle.digest('SHA-256', data));
}

const normalise = (name: string): string => name.trim().toLowerCase();

export function listAccounts(): Account[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Account[];
    return Array.isArray(parsed) ? parsed.filter((account) => Boolean(account?.id && account?.name && account?.hash)) : [];
  } catch {
    return [];
  }
}

function writeAccounts(accounts: Account[]): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    /* storage unavailable — the account still works for this page load */
  }
}

export async function signUp(name: string, password: string): Promise<Account> {
  const accounts = listAccounts();
  const clean = name.trim();

  if (clean.length < 2) throw new Error('Pick a name with at least 2 characters.');
  if (password.length < 4) throw new Error('Use a password with at least 4 characters.');
  if (accounts.some((account) => normalise(account.name) === normalise(clean))) {
    throw new Error('That name is already taken on this device.');
  }

  const salt = randomHex(16);
  const account: Account = {
    id: `u_${randomHex(5)}`,
    name: clean,
    salt,
    hash: await hashPassword(salt, password),
    created: Date.now(),
  };

  writeAccounts([...accounts, account]);
  return account;
}

export async function signIn(name: string, password: string): Promise<Account> {
  const account = listAccounts().find((entry) => normalise(entry.name) === normalise(name));
  if (!account) throw new Error('No account with that name on this device.');

  const attempt = await hashPassword(account.salt, password);
  if (attempt !== account.hash) throw new Error('That password does not match.');

  return account;
}

export function rememberSession(id: string): void {
  try {
    localStorage.setItem(SESSION_KEY, id);
  } catch {
    /* ignore */
  }
}

export function forgetSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

/** The account that is signed in on this device, if any. */
export function currentUser(): Account | null {
  try {
    const id = localStorage.getItem(SESSION_KEY);
    return id ? (listAccounts().find((account) => account.id === id) ?? null) : null;
  } catch {
    return null;
  }
}
