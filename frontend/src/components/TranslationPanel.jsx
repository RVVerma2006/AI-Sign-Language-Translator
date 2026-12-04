function TranslationPanel({
  accumulatedText,
  onAddSpace,
  onBackspace,
  onClear,
  onConfirmRepeat,
  onTestWebSocket,
  isConnected,
  serverMessage,
  detectionState,
  recognitionInfo,
}) {
  const { extractionStatus = "idle", handCount = 0, hands = [] } = detectionState || {};
  const recognitionStatus = recognitionInfo?.status || "Model not installed";
  const modelLoaded = Boolean(recognitionInfo?.modelLoaded);
  const modelVersion = recognitionInfo?.modelVersion;
  const currentLetter = recognitionInfo?.smoothedLetter || recognitionInfo?.currentLetter;
  const confidence = recognitionInfo?.confidence;

  const isReady = recognitionStatus === "Recognition ready";
  const isUncertain = recognitionStatus === "Uncertain";
  const isUnavailable = recognitionStatus === "Recognition unavailable";

  const badgeClass = isReady
    ? "badge-active"
    : isUnavailable
    ? "badge-error"
    : isUncertain
    ? "badge-warn"
    : "badge-idle";

  const hasText = Boolean(accumulatedText && accumulatedText.length > 0);

  return (
    <section className="card translation-card" aria-label="Translation Output">
      <div className="card-header">
        <h2>Translation Output</h2>
        <div className="badge-group">
          <span className={`badge ${modelLoaded ? "badge-active" : "badge-idle"}`}>
            {modelLoaded
              ? `Model Ready${modelVersion ? ` (v${modelVersion})` : ""}`
              : "Model Unavailable"}
          </span>
          <span className={`badge ${badgeClass}`}>{recognitionStatus}</span>
        </div>
      </div>

      <div className="live-prediction-row" aria-live="polite">
        <div className="prediction-tile">
          <span className="tile-label">Current Sign</span>
          <span className="tile-letter">{currentLetter || "—"}</span>
        </div>
        <div className="prediction-tile">
          <span className="tile-label">Confidence</span>
          <span className="tile-value">
            {confidence !== null && confidence !== undefined
              ? `${Math.round(confidence * 100)}%`
              : "—"}
          </span>
        </div>
        <div className="prediction-tile">
          <span className="tile-label">Status</span>
          <span className="tile-status">{recognitionStatus}</span>
        </div>
      </div>

      <div className="translation-output" aria-live="polite">
        <p className={`translation-text ${hasText ? "" : "translation-placeholder"}`}>
          {hasText ? accumulatedText : "Waiting for sign input..."}
        </p>
      </div>

      <div className="landmark-summary">
        <span>
          Landmarks: <strong>{extractionStatus.replace("_", " ")}</strong>
        </span>
        <span>
          Hands: <strong>{handCount}</strong>
          {hands.length > 0 ? ` (${hands.map((h) => h.handedness).join(", ")})` : ""}
        </span>
      </div>

      {serverMessage && <p className="server-note">{serverMessage}</p>}

      <div className="button-group">
        <button
          type="button"
          className="btn btn-primary"
          onClick={onAddSpace}
          disabled={!hasText}
        >
          Add Space
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onBackspace}
          disabled={!hasText}
        >
          Backspace
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onClear}
          disabled={!hasText}
        >
          Clear Text
        </button>
        <button
          type="button"
          className="btn btn-outline"
          onClick={onConfirmRepeat}
          disabled={!isConnected || !currentLetter}
          title="Commit the currently held letter again for intentional repeats"
        >
          Repeat Letter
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
