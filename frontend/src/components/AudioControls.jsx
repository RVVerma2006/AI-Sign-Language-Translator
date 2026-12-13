import { useEffect, useState } from "react";

const SPEECH_RATES = [
  { label: "0.85x", value: 0.85 },
  { label: "1.0x", value: 1 },
  { label: "1.2x", value: 1.2 },
];

function AudioControls({ text }) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechRate, setSpeechRate] = useState(1);
  const [speechError, setSpeechError] = useState("");
  const isSupported = typeof window !== "undefined" && "speechSynthesis" in window;
  const hasTranslatableText = Boolean(text && text.trim().length > 0);

  const handleSpeak = () => {
    setSpeechError("");

    if (!isSupported) {
      setSpeechError("Web Speech API (SpeechSynthesis) is not supported in this browser.");
      return;
    }

    const trimmed = text?.trim();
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

  const handleStop = () => {
    if (isSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  useEffect(() => {
    return () => {
      if (isSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isSupported]);

  return (
    <section className="card audio-card" aria-label="Audio Controls">
      <div className="card-header">
        <div className="card-title-group">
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
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          </span>
          <h2>Audio Controls</h2>
        </div>

        <span className={`badge ${isSpeaking ? "badge-active" : "badge-idle"}`}>
          {isSpeaking ? "Speaking" : hasTranslatableText ? "Ready" : "Waiting"}
        </span>
      </div>

      <p className="audio-description">
        Read the accumulated translation text aloud using the browser Web Speech API.
      </p>

      {speechError && (
        <p className="error-banner" role="alert">
          {speechError}
        </p>
      )}

      <div className="audio-controls-row">
        <button
          type="button"
          className={`btn ${isSpeaking ? "btn-danger" : "btn-primary"}`}
          onClick={isSpeaking ? handleStop : handleSpeak}
          disabled={!isSpeaking && (!isSupported || !hasTranslatableText)}
          aria-pressed={isSpeaking}
        >
          {isSpeaking ? (
            <svg
              width="15"
              height="15"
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
              width="15"
              height="15"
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

export default AudioControls;
