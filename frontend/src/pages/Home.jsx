import { useCallback, useEffect, useRef, useState } from "react";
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
  const [recognitionInfo, setRecognitionInfo] = useState({
    status: "Model not installed",
    confidence: null,
    mode: "static",
  });
  const [detectionState, setDetectionState] = useState({
    extractionStatus: "idle",
    handCount: 0,
    hands: [],
  });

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
        if (data?.recognition) {
          const rec = data.recognition;
          setRecognitionInfo({
            status: rec.status || "Model not installed",
            confidence: rec.predicted_sign ? rec.confidence ?? null : null,
            mode: rec.mode || "static",
          });
          if (rec.status === "Recognition ready" && rec.predicted_sign) {
            setTranslationText(rec.predicted_sign);
          }
        } else if (data?.recognition_status) {
          setRecognitionInfo((prev) => ({
            ...prev,
            status: data.recognition_status,
            confidence: null,
          }));
        }

        if (data?.text && !data?.recognition) {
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

  const handleLandmarksFrame = useCallback((payload) => {
    wsServiceRef.current?.sendJson(payload);
  }, []);

  const handleDetectionChange = useCallback((summary) => {
    setDetectionState(summary);
  }, []);

  const handleClearTranslation = () => {
    setTranslationText(DEFAULT_MOCK_TEXT);
    setRecognitionInfo((prev) => ({ ...prev, confidence: null }));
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
            Real-time MediaPipe hand landmark extraction, WebSocket pipeline, and speech synthesis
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
          <Camera
            onLandmarksFrame={handleLandmarksFrame}
            onDetectionChange={handleDetectionChange}
          />
        </div>

        <div className="right-column">
          <TranslationPanel
            translationText={translationText}
            onClear={handleClearTranslation}
            onTestWebSocket={handleTestWebSocket}
            isConnected={wsStatus === "connected"}
            serverMessage={serverMessage}
            detectionState={detectionState}
            recognitionInfo={recognitionInfo}
          />
          <AudioControls text={translationText} />
        </div>
      </main>
    </div>
  );
}

export default Home;
