// Keeps the screen on during a measurement (T4.9).

/**
 * Ask for a screen wake lock and return its release function. Does nothing where wake locks are
 * unsupported or refused (e.g. battery saver): a measurement works without one.
 */
export async function keepScreenOn(): Promise<() => Promise<void>> {
  try {
    const lock = await navigator.wakeLock.request('screen');
    return () => lock.release().catch(() => {});
  } catch {
    return async () => {};
  }
}
