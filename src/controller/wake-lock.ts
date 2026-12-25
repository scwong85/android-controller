/** Keeps the screen on, asking again whenever the page becomes visible. */
export function keepScreenOn(onChange: (on: boolean) => void): void {
  const request = async () => {
    if (document.visibilityState !== 'visible') return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      onChange(true);
      lock.addEventListener('release', () => onChange(false));
    } catch {
      // Not supported, or refused, for example by battery saver.
      onChange(false);
    }
  };
  document.addEventListener('visibilitychange', () => void request());
  void request();
}
