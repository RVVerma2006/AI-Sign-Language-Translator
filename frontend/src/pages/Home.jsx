import { useCallback, useEffect, useRef, useState } from "react";
import Camera from "../components/Camera";
import TranslationPanel from "../components/TranslationPanel";
import AudioControls from "../components/AudioControls";
import { TranslationWebSocketService } from "../services/websocket";

const STATUS_LABELS = {
  connecting: "Connecting...",
  connected: "WebSocket Connected",
  disconnected: "Disconnected",
  error: "Connection Error",
};

function Home({ user, onNavigate, onLogout }) {
  const wsServiceRef = useRef(null);
  const [wsStatus, setWsStatus] = useState("connecting");
  const [wsError, setWsError] = useState("");
  const [accumulatedText, setAccumulatedText] = useState("");
  const [serverMessage, setServerMessage] = useState("");
  const [recognitionInfo, setRecognitionInfo] = useState({
    status: "Model not installed",
    modelLoaded: false,
    modelVersion: null,
    currentLetter: null,
    smoothedLetter: null,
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
        if (data?.type === "text_update") {
          setAccumulatedText(data.accumulated_text || "");
          if (data.smoothed_letter !== undefined) {
            setRecognitionInfo((prev) => ({
              ...prev,
              smoothedLetter: data.smoothed_letter,
            }));
          }
          return;
        }

        if (data?.recognition) {
          const rec = data.recognition;
          setRecognitionInfo({
            status: rec.status || "Model not installed",
            modelLoaded: Boolean(rec.model_loaded),
            modelVersion: rec.model_version || data.model_version || null,
            currentLetter: rec.predicted_sign || null,
            smoothedLetter: data.smoothed_letter || null,
            confidence:
              rec.confidence !== null && rec.confidence !== undefined
                ? rec.confidence
                : null,
            mode: rec.mode || "static",
          });
        } else if (data?.recognition_status) {
          setRecognitionInfo((prev) => ({
            ...prev,
            status: data.recognition_status,
            modelLoaded: Boolean(data.model_loaded),
            modelVersion: data.model_version || prev.modelVersion,
            currentLetter: null,
            confidence: null,
          }));
        }

        if (typeof data?.accumulated_text === "string") {
          setAccumulatedText(data.accumulated_text);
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
    if (summary?.handCount === 0) {
      setRecognitionInfo((prev) => ({
        ...prev,
        currentLetter: null,
        smoothedLetter: null,
        confidence: null,
      }));
    }
  }, []);

  const sendTextControl = (action) => {
    const sent = wsServiceRef.current?.sendJson({
      type: "text_control",
      action,
    });
    if (!sent) {
      if (action === "clear") setAccumulatedText("");
      if (action === "backspace") setAccumulatedText((prev) => prev.slice(0, -1));
      if (action === "space") {
        setAccumulatedText((prev) => (prev && !prev.endsWith(" ") ? `${prev} ` : prev));
      }
    }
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
            Real-time ISL A–Z recognition via MediaPipe landmarks, TensorFlow, and speech synthesis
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
          {user ? (
            <div className="user-session-pill">
              <span className="user-session-name" title={user.email}>
                {user.name}
              </span>
              {onLogout && (
                <button
                  type="button"
                  className="btn btn-small btn-outline"
                  onClick={onLogout}
                >
                  Logout
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-small btn-primary"
              onClick={() => onNavigate?.("/login")}
            >
              Sign In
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
            accumulatedText={accumulatedText}
            onAddSpace={() => sendTextControl("space")}
            onBackspace={() => sendTextControl("backspace")}
            onClear={() => sendTextControl("clear")}
            onConfirmRepeat={() => sendTextControl("confirm_repeat")}
            onTestWebSocket={handleTestWebSocket}
            isConnected={wsStatus === "connected"}
            serverMessage={serverMessage}
            detectionState={detectionState}
            recognitionInfo={recognitionInfo}
          />
          <AudioControls text={accumulatedText} />
        </div>
      </main>
    </div>
  );
}

export default Home;
