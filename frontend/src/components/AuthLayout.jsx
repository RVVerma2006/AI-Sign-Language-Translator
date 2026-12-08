import "../styles/auth.css";

function AuthLayout({ title, subtitle, stepLabel, children, footer }) {
  return (
    <div className="auth-page">
      <div className="auth-backdrop-glow auth-glow-blue" aria-hidden="true" />
      <div className="auth-backdrop-glow auth-glow-emerald" aria-hidden="true" />

      <div className="auth-container">
        <aside className="auth-brand-panel">
          <div className="auth-logo-row">
            <div className="auth-logo-mark" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 11V6a2 2 0 0 0-4 0v5" />
                <path d="M14 10V4a2 2 0 0 0-4 0v6" />
                <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
                <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
              </svg>
            </div>
            <div>
              <div className="auth-brand-name">AI Sign Language Translator</div>
              <div className="auth-brand-sub">Indian Sign Language (ISL) A–Z Studio</div>
            </div>
          </div>

          <h2 className="auth-hero-title">
            Bridge communication with <span className="auth-hero-accent">real-time sign recognition</span>
          </h2>

          <p className="auth-hero-copy">
            Stream hand landmarks from your webcam, translate static ISL gestures with TensorFlow,
            and hear spoken output instantly in your browser.
          </p>

          <ul className="auth-feature-list">
            <li className="auth-feature-item">
              <span className="auth-feature-dot" aria-hidden="true">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </span>
              MediaPipe 21-point dual-hand landmark extraction
            </li>
            <li className="auth-feature-item">
              <span className="auth-feature-dot" aria-hidden="true">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </span>
              Smoothed live A–Z predictions over WebSockets
            </li>
            <li className="auth-feature-item">
              <span className="auth-feature-dot" aria-hidden="true">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </span>
              Built-in Web Speech text-to-speech playback
            </li>
          </ul>

          <span className="auth-mode-pill">
            Local Demo Auth · No Database Connected
          </span>
        </aside>

        <section className="auth-card" aria-label={title}>
          <div className="auth-card-header">
            {stepLabel && <div className="auth-step-indicator">{stepLabel}</div>}
            <h1>{title}</h1>
            {subtitle && <p>{subtitle}</p>}
          </div>

          {children}

          {footer && <div className="auth-card-footer">{footer}</div>}
        </section>
      </div>
    </div>
  );
}

export default AuthLayout;
