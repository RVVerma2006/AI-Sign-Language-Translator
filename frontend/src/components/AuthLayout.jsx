import "../styles/auth.css";

function DefaultShieldIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );
}

function AuthLayout({
  title,
  subtitle,
  icon = null,
  wide = false,
  headerExtra = null,
  children,
  footer = null,
}) {
  return (
    <div className="auth-page">
      <header className="auth-topbar">
        <div className="auth-topbar-inner">
          <div className="auth-topbar-brand">
            <div className="auth-topbar-logo" aria-hidden="true">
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
            <div>
              <div className="auth-topbar-title">AI Sign Language Translator</div>
              <div className="auth-topbar-subtitle">
                Real-time ISL A–Z recognition via MediaPipe landmarks, TensorFlow, and speech synthesis
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="auth-main-wrap">
        <main
          className={`auth-card ${wide ? "auth-card-wide" : ""}`}
          aria-label={title}
        >
          <div className="auth-card-top">
            <div className="auth-badge-circle" aria-hidden="true">
              {icon || <DefaultShieldIcon />}
            </div>
            <h1 className="auth-card-title">{title}</h1>
            {subtitle && <p className="auth-card-subtitle">{subtitle}</p>}
            {headerExtra}
          </div>

          {children}

          {footer && <div className="auth-footer-stack">{footer}</div>}
        </main>
      </div>
    </div>
  );
}

export default AuthLayout;
