/** Boot and game saves are independent of service worker and cache permissions. */
export async function enableOffline(): Promise<void> {
  if (!import.meta.env.PROD || !window.isSecureContext || !('serviceWorker' in navigator)) return;
  try {
    const base = import.meta.env.BASE_URL;
    await navigator.serviceWorker.register(base + 'offline.js', { scope: base });
    await navigator.serviceWorker.ready;
    document.documentElement.dataset.offline = 'ready';
  } catch {
    // Embedded pages and private browsers can block service workers.
  }
}
