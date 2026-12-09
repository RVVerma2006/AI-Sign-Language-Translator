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
  );
}

export default AuthLayout;
