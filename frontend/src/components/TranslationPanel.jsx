function TranslationPanel({
  translationText,
  onClear,
  onTestWebSocket,
  isConnected,
  serverMessage,
}) {
  return (
    <section className="card translation-card" aria-label="Translation Output">
      <div className="card-header">
        <h2>Translation Output</h2>
        <span className="badge badge-idle">Model Pending</span>
      </div>

      <div className="translation-output" aria-live="polite">
        <p className="translation-text">{translationText}</p>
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
