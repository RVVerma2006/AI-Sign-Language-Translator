/**
 * Shared backend HTTP and WebSocket base URL resolution for local and Vercel deployments.
 */

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

export function getWebSocketUrl() {
  if (import.meta.env.VITE_WS_URL) {
    return import.meta.env.VITE_WS_URL;
  }
  if (API_BASE_URL.startsWith("https://")) {
    return `wss://${API_BASE_URL.slice("https://".length)}/ws/translate`;
  }
  if (API_BASE_URL.startsWith("http://")) {
    return `ws://${API_BASE_URL.slice("http://".length)}/ws/translate`;
  }
  return "ws://localhost:8000/ws/translate";
}
