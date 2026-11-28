/**
 * Keeps a phone's screen on while the timer is armed or running, and lets it sleep again afterwards.
 *
 * The Screen Wake Lock API is not everywhere (Safari before 16.4, some embedded browsers), so this
 * is best-effort: without it the timer still works, the screen just follows the usual timeout. The
 * browser drops the lock whenever the tab is hidden, so a fresh one is requested when it comes back.
 */
interface WakeLockSentinelLike {
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

interface WakeLockApi {
  request: (type: 'screen') => Promise<WakeLockSentinelLike>;
}

let sentinel: WakeLockSentinelLike | null = null;
let wanted = false;

const api = (): WakeLockApi | undefined =>
  (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock;

const acquire = async (): Promise<void> => {
  if (!wanted || sentinel) return;
  const wakeLock = api();
  if (!wakeLock) return;

  try {
    const lock = await wakeLock.request('screen');
    if (!wanted) {
      void lock.release().catch(() => undefined);
      return;
    }
    sentinel = lock;
    lock.addEventListener?.('release', () => {
      sentinel = null;
    });
  } catch {
    // Refused (battery saver, not visible): the timer runs without it.
    sentinel = null;
  }
};

const onVisibilityChange = () => {
  if (document.visibilityState === 'visible') void acquire();
};

/** Ask for the screen to stay awake until `allowScreenSleep`. Safe to call repeatedly. */
export function keepScreenAwake(): void {
  if (wanted) return;
  wanted = true;
  document.addEventListener('visibilitychange', onVisibilityChange);
  void acquire();
}

/** Give the screen back to the device's normal timeout. Safe to call repeatedly. */
export function allowScreenSleep(): void {
  if (!wanted) return;
  wanted = false;
  document.removeEventListener('visibilitychange', onVisibilityChange);
  const lock = sentinel;
  sentinel = null;
  void lock?.release().catch(() => undefined);
}
