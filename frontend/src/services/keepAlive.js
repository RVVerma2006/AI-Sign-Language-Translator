import { API_BASE_URL } from "./apiConfig";

export const WAKEUP_INTERVAL_MS = 9 * 60 * 1000; // 9 minutes
export const WAKEUP_TIMEOUT_MS = 70000; // Allow Render cold starts (~50s+) to finish

/**
 * Ping the backend /health endpoint so Render stays warm while the app is open.
 */
export async function wakeUpBackend() {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), WAKEUP_TIMEOUT_MS);

  try {
    await fetch(`${API_BASE_URL}/health`, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    // Ignore transient cold-start or offline errors during background keep-alive
  } finally {
    window.clearTimeout(timeoutId);
  }
}

/**
 * Start periodic 10-minute keep-alive pings to the backend server.
 * Returns a cleanup function to stop the timer and listeners.
 */
export function startBackendWakeup(intervalMs = WAKEUP_INTERVAL_MS) {
  let lastPingAt = Date.now();
  wakeUpBackend();

  const timerId = window.setInterval(() => {
    lastPingAt = Date.now();
    wakeUpBackend();
  }, intervalMs);

  const handleVisibilityChange = () => {
    if (
      document.visibilityState === "visible" &&
      Date.now() - lastPingAt >= intervalMs
    ) {
      lastPingAt = Date.now();
      wakeUpBackend();
    }
  };

  document.addEventListener("visibilitychange", handleVisibilityChange);

  return () => {
    window.clearInterval(timerId);
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  };
}
