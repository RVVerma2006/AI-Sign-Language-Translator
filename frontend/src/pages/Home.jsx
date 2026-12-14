import { useCallback, useEffect, useRef, useState } from "react";
import Camera from "../components/Camera";
import TranslationPanel from "../components/TranslationPanel";
import { TranslationWebSocketService } from "../services/websocket";

const STATUS_LABELS = {
  connecting: "Connecting...",
  connected: "WebSocket Connected",
  disconnected: "Disconnected",
  error: "Connection Error",
};

function Home({ user, onNavigate, onLogout }) {
  const wsServiceRef = useRef(null);
  const inFlightFrameRef = useRef({ active: false, sentAt: 0 });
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

  useEffect(() => {
    const service = new TranslationWebSocketService();
    wsServiceRef.current = service;

    service.connect({
      onStatusChange: (status) => {
        setWsStatus(status);
        if (status === "connected") {
          setWsError("");
        }
        if (status !== "connected") {
          inFlightFrameRef.current.active = false;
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

        if (data?.recognition || data?.type === "error") {
          inFlightFrameRef.current.active = false;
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
    const now = performance.now();
    const inFlight = inFlightFrameRef.current;

    // Avoid queuing stale landmark frames when network/backend RTT is slower than frame rate.
    if (payload?.hand_count > 0 && inFlight.active && now - inFlight.sentAt < 600) {
      return;
    }

    const sent = wsServiceRef.current?.sendJson(payload);
    if (sent && payload?.hand_count > 0) {
      inFlightFrameRef.current = { active: true, sentAt: now };
    } else if (payload?.hand_count === 0) {
      inFlightFrameRef.current.active = false;
    }
  }, []);

  const handleDetectionChange = useCallback((summary) => {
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

  const userInitial = user?.name?.trim()?.charAt(0)?.toUpperCase() || "U";

  return (
    <div className="app-page">
      <header className="app-header">
        <div className="app-header-inner">
          <div className="header-brand">
            <div className="header-logo-badge" aria-hidden="true">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 11V6a2 2 0 0 0-4 0v5" />
                <path d="M14 10V4a2 2 0 0 0-4 0v6" />
                <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
                <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
              </svg>
            </div>
            <div className="header-title-wrap">
              <h1>AI Sign Language Translator</h1>
              <p className="header-subtitle">
                Real-time ISL A–Z recognition via MediaPipe landmarks, TensorFlow, and speech synthesis
              </p>
            </div>
          </div>

          <div className="header-status">
            {user ? (
              <div className="user-session-pill">
                <span className="user-avatar-chip" aria-hidden="true">
                  {userInitial}
                </span>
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
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                  <polyline points="10 17 15 12 10 7" />
                  <line x1="15" y1="12" x2="3" y2="12" />
                </svg>
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="app-shell">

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
            recognitionInfo={recognitionInfo}
          />
        </div>
      </main>

      <section className="card connection-section" aria-label="WebSocket Connection Status">
        <div className="connection-info">
          <span className="card-icon-badge" aria-hidden="true">
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
          </span>
          <div>
            <h2>WebSocket Connection &amp; Diagnostics</h2>
            <p className="connection-message">
              {serverMessage ||
                (wsStatus === "connected"
                  ? "Connected to translation WebSocket."
                  : STATUS_LABELS[wsStatus] || "Checking connection...")}
            </p>
          </div>
        </div>

        <div className="connection-actions">
          <span className={`ws-indicator ws-${wsStatus}`}>
            <span className="ws-dot" aria-hidden="true" />
            {STATUS_LABELS[wsStatus] || wsStatus}
          </span>

          <button
            type="button"
            className="btn btn-small btn-outline"
            onClick={handleTestWebSocket}
            disabled={wsStatus !== "connected"}
            title="Send a test ping to the backend WebSocket"
          >
            Test WebSocket
          </button>

          {(wsStatus === "disconnected" || wsStatus === "error") && (
            <button type="button" className="btn btn-small btn-primary" onClick={handleReconnect}>
              Reconnect
            </button>
          )}
        </div>
      </section>
      </div>
    </div>
  );
}

export default Home;
