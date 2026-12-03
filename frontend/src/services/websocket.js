/**
 * WebSocket client service for communicating with the FastAPI /ws/translate endpoint.
 * Handles automatic reconnection with exponential backoff and clean teardown.
 */

const DEFAULT_WS_URL = import.meta.env.VITE_WS_URL || "ws://localhost:8000/ws/translate";

export class TranslationWebSocketService {
  constructor(url = DEFAULT_WS_URL) {
    this.url = url;
    this.socket = null;
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 10;
    this.shouldReconnect = false;

    this.onStatusChange = null;
    this.onMessage = null;
    this.onError = null;
  }

  connect({ onStatusChange, onMessage, onError } = {}) {
    if (onStatusChange) this.onStatusChange = onStatusChange;
    if (onMessage) this.onMessage = onMessage;
    if (onError) this.onError = onError;

    this.shouldReconnect = true;
    this._clearReconnectTimer();

    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this._emitStatus("connecting");

    try {
      this.socket = new WebSocket(this.url);
    } catch (error) {
      this._emitStatus("error");
      this.onError?.("Failed to initialize WebSocket connection.");
      this._scheduleReconnect();
      return;
    }

    this.socket.onopen = () => {
      this.reconnectAttempts = 0;
      this._emitStatus("connected");
    };

    this.socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        this.onMessage?.(data);
      } catch {
        this.onMessage?.({ text: String(event.data) });
      }
    };

    this.socket.onerror = () => {
      this._emitStatus("error");
      this.onError?.("WebSocket connection error. Verify the backend server is running.");
    };

    this.socket.onclose = () => {
      this.socket = null;
      this._emitStatus("disconnected");
      if (this.shouldReconnect) {
        this._scheduleReconnect();
      }
    };
  }

  sendJson(payload) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  disconnect() {
    this.shouldReconnect = false;
    this._clearReconnectTimer();
    if (this.socket) {
      this.socket.onopen = null;
      this.socket.onmessage = null;
      this.socket.onerror = null;
      this.socket.onclose = null;
      if (
        this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING
      ) {
        this.socket.close();
      }
      this.socket = null;
    }
    this._emitStatus("disconnected");
  }

  _scheduleReconnect() {
    if (!this.shouldReconnect || this.reconnectAttempts >= this.maxReconnectAttempts) {
      return;
    }
    this._clearReconnectTimer();
    const delayMs = Math.min(1000 * 2 ** this.reconnectAttempts, 10000);
    this.reconnectAttempts += 1;

    this.reconnectTimer = setTimeout(() => {
      if (this.shouldReconnect) {
        this.connect();
      }
    }, delayMs);
  }

  _clearReconnectTimer() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  _emitStatus(status) {
    this.onStatusChange?.(status);
  }
}
