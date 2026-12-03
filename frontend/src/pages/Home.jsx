import { useEffect, useRef, useState } from "react";
import Camera from "../components/Camera";
import TranslationPanel from "../components/TranslationPanel";
import AudioControls from "../components/AudioControls";
import { TranslationWebSocketService } from "../services/websocket";

const DEFAULT_MOCK_TEXT = "Waiting for sign input...";

const STATUS_LABELS = {
  connecting: "Connecting...",
  connected: "WebSocket Connected",
  disconnected: "Disconnected",
  error: "Connection Error",
};

function Home() {
  const wsServiceRef = useRef(null);
  const [wsStatus, setWsStatus] = useState("connecting");
  const [wsError, setWsError] = useState("");
  const [translationText, setTranslationText] = useState(DEFAULT_MOCK_TEXT);
  const [serverMessage, setServerMessage] = useState("");

  useEffect(() => {
    const service = new TranslationWebSocketService();
    wsServiceRef.current = service;

    service.connect({
      onStatusChange: (status) => {
        setWsStatus(status);
        if (status === "connected") {
          setWsError("");
        }
      },
      onMessage: (data) => {
        if (data?.text) {
          setTranslationText(data.text);
        }
        if (data?.message) {
          setServerMessage(data.message);
        }
      },
      onError: (message) => {
        setWsError(message);
      },
    });

    return () => {
      service.disconnect();
    };
  }, []);

  const handleClearTranslation = () => {
    setTranslationText(DEFAULT_MOCK_TEXT);
  };

  const handleReconnect = () => {
    setWsError("");
    wsServiceRef.current?.connect();
  };

  const handleTestWebSocket = () => {
    wsServiceRef.current?.sendJson({
      type: "ping",
      timestamp: new Date().toISOString(),
    });
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-brand">
          <h1>AI Sign Language Translator</h1>
          <p className="header-subtitle">
            Real-time webcam preview, WebSocket pipeline, and speech synthesis workspace
          </p>
        </div>

        <div className="header-status">
          <span className={`ws-indicator ws-${wsStatus}`}>
            <span className="ws-dot" aria-hidden="true" />
            {STATUS_LABELS[wsStatus] || wsStatus}
          </span>
          {(wsStatus === "disconnected" || wsStatus === "error") && (
            <button type="button" className="btn btn-small" onClick={handleReconnect}>
              Reconnect
            </button>
          )}
        </div>
      </header>

      {wsError && (
        <div className="global-alert" role="status">
          {wsError}
        </div>
      )}

      <main className="main-grid">
        <div className="left-column">
          <Camera />
        </div>

        <div className="right-column">
          <TranslationPanel
            translationText={translationText}
            onClear={handleClearTranslation}
            onTestWebSocket={handleTestWebSocket}
            isConnected={wsStatus === "connected"}
            serverMessage={serverMessage}
          />
          <AudioControls text={translationText} />
        </div>
      </main>
    </div>
  );
}

export default Home;
