import { useEffect, useState } from "react";

const SPEECH_RATES = [
  { label: "0.85x", value: 0.85 },
  { label: "1.0x", value: 1 },
  { label: "1.2x", value: 1.2 },
];

function TranslationPanel({
  accumulatedText,
  onAddSpace,
  onBackspace,
  onClear,
  recognitionInfo,
}) {
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechRate, setSpeechRate] = useState(1);
  const [speechError, setSpeechError] = useState("");

  const isSpeechSupported =
    typeof window !== "undefined" && "speechSynthesis" in window;

  const recognitionStatus = recognitionInfo?.status || "Model not installed";
  const modelLoaded = Boolean(recognitionInfo?.modelLoaded);
  const modelVersion = recognitionInfo?.modelVersion;
  const currentLetter = recognitionInfo?.smoothedLetter || recognitionInfo?.currentLetter;
  const confidence = recognitionInfo?.confidence;
  const confidencePct =
    confidence !== null && confidence !== undefined
      ? Math.max(0, Math.min(100, Math.round(confidence * 100)))
      : null;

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

  const hasText = Boolean(accumulatedText && accumulatedText.trim().length > 0);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    return () => {
      if (isSpeechSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isSpeechSupported]);

  const handleCopyText = async () => {
    if (!hasText || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(accumulatedText);
      setCopied(true);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleSpeak = () => {
    setSpeechError("");

    if (!isSpeechSupported) {
      setSpeechError("Web Speech API (SpeechSynthesis) is not supported in this browser.");
      return;
    }

    const trimmed = accumulatedText?.trim();
    if (!trimmed) {
      setSpeechError("No translated text available to speak.");
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(trimmed);
    utterance.lang = "en-US";
    utterance.rate = speechRate;
    utterance.pitch = 1;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => {
      setIsSpeaking(false);
      setSpeechError("Unable to play speech output.");
    };

    window.speechSynthesis.speak(utterance);
  };

  const handleStopAudio = () => {
    if (isSpeechSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  return (
    <section className="card translation-card" aria-label="Translation Output">
      <div className="card-header">
        <div className="card-title-group">
          <span className="card-icon-badge emerald" aria-hidden="true">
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
              <path d="M5 8l6 6" />
              <path d="M4 14l6-6 2-3" />
              <path d="M2 5h12" />
              <path d="M7 2h1" />
              <path d="M22 22l-5-10-5 10" />
              <path d="M14 18h6" />
            </svg>
          </span>
          <h2>Translation Output</h2>
        </div>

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
            {confidencePct !== null ? `${confidencePct}%` : "—"}
          </span>
          <div className="confidence-bar-track" aria-hidden="true">
            <div
              className="confidence-bar-fill"
              style={{ width: `${confidencePct ?? 0}%` }}
            />
          </div>
        </div>

        <div className="prediction-tile">
          <span className="tile-label">Status</span>
          <span className="tile-status">{recognitionStatus}</span>
        </div>
      </div>

      <div className="translation-output-box">
        <div className="translation-output-bar">
          <span>
            {hasText ? `${accumulatedText.length} characters` : "Transcript"}
          </span>
          <button
            type="button"
            className="translation-copy-btn"
            onClick={handleCopyText}
            disabled={!hasText}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            {copied ? "Copied!" : "Copy"}
          </button>
        </div>

        <div className="translation-output" aria-live="polite">
          <p className={`translation-text ${hasText ? "" : "translation-placeholder"}`}>
            {hasText ? accumulatedText : "Waiting for sign input..."}
          </p>
        </div>
      </div>

      {speechError && (
        <p className="error-banner" role="alert">
          {speechError}
        </p>
      )}

      <div className="translation-actions-grid">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onAddSpace}
          disabled={!accumulatedText}
        >
          Add Space
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onBackspace}
          disabled={!accumulatedText}
        >
          Backspace
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onClear}
          disabled={!accumulatedText}
        >
          Clear Text
        </button>
      </div>

      <div className="translation-utility-row">
        <button
          type="button"
          className={`btn ${isSpeaking ? "btn-danger" : "btn-primary"}`}
          onClick={isSpeaking ? handleStopAudio : handleSpeak}
          disabled={!isSpeaking && (!isSpeechSupported || !hasText)}
          aria-pressed={isSpeaking}
        >
          {isSpeaking ? (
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
              <rect x="6" y="6" width="12" height="12" rx="2" />
            </svg>
          ) : (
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
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            </svg>
          )}
          {isSpeaking ? "Stop Audio" : "Start Audio"}
        </button>

        <div className="audio-rate-group" role="group" aria-label="Speech speed">
          <span className="audio-rate-label">Speed</span>
          {SPEECH_RATES.map((option) => (
            <button
              key={option.label}
              type="button"
              className={`audio-rate-btn ${speechRate === option.value ? "active" : ""}`}
              onClick={() => setSpeechRate(option.value)}
              aria-pressed={speechRate === option.value}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export default TranslationPanel;
