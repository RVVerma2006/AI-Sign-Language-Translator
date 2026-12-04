import { useEffect, useState } from "react";

function AudioControls({ text }) {
  const [isSpeaking, setIsSpeaking] = useState(false);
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
    utterance.rate = 1;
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
        <h2>Audio Controls</h2>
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

      <div className="button-group">
        <button
          type="button"
          className={`btn ${isSpeaking ? "btn-danger" : "btn-primary"}`}
          onClick={isSpeaking ? handleStop : handleSpeak}
          disabled={!isSpeaking && (!isSupported || !hasTranslatableText)}
          aria-pressed={isSpeaking}
        >
          {isSpeaking ? "Stop Audio" : "Start Audio"}
        </button>
      </div>
    </section>
  );
}

export default AudioControls;
