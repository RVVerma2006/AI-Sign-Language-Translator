function TranslationPanel({
  translationText,
  onClear,
  onTestWebSocket,
  isConnected,
  serverMessage,
  detectionState,
  recognitionInfo,
}) {
  const { extractionStatus = "idle", handCount = 0, hands = [] } = detectionState || {};
  const recognitionStatus = recognitionInfo?.status || "Model not installed";
  const confidence = recognitionInfo?.confidence;
  const isReady = recognitionStatus === "Recognition ready";
  const isUnavailable = recognitionStatus === "Recognition unavailable";

  return (
    <section className="card translation-card" aria-label="Translation Output">
      <div className="card-header">
        <h2>Translation Output</h2>
        <span
          className={`badge ${
            isReady ? "badge-active" : isUnavailable ? "badge-error" : "badge-idle"
          }`}
        >
          {recognitionStatus}
        </span>
      </div>

      <div className="translation-output" aria-live="polite">
        <p className="translation-text">{translationText}</p>
      </div>

      <div className="landmark-summary">
        <span>
          Landmark Status: <strong>{extractionStatus.replace("_", " ")}</strong>
        </span>
        <span>
          Hands: <strong>{handCount}</strong>
          {hands.length > 0
            ? ` (${hands.map((h) => h.handedness).join(", ")})`
            : ""}
        </span>
        {confidence !== null && confidence !== undefined && (
          <span>
            Confidence: <strong>{Math.round(confidence * 100)}%</strong>
          </span>
        )}
      </div>

      {serverMessage && <p className="server-note">{serverMessage}</p>}

      <div className="button-group">
        <button type="button" className="btn btn-secondary" onClick={onClear}>
          Clear Translation
        </button>
        <button
          type="button"
          className="btn btn-outline"
          onClick={onTestWebSocket}
          disabled={!isConnected}
          title="Send a test ping to the backend WebSocket"
        >
          Test WebSocket
        </button>
      </div>
    </section>
  );
}

export default TranslationPanel;
