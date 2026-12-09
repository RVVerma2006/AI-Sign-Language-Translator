import AuthLayout from "./AuthLayout";
import { DocumentIcon } from "./authIcons";

function LegalDocumentView({
  title,
  subtitle,
  badgeText,
  sections,
  onBackToRegister,
  switchLabel,
  onSwitch,
}) {
  return (
    <AuthLayout
      wide
      icon={<DocumentIcon />}
      title={title}
      subtitle={subtitle}
      headerExtra={
        <div className="legal-meta">
          <span className="legal-pill">{badgeText}</span>
          <span>Last updated: December 2026</span>
        </div>
      }
    >
      <div className="legal-scroll-body" tabIndex={0}>
        {sections.map((section) => (
          <section key={section.heading} className="legal-section">
            <h2>{section.heading}</h2>
            {section.paragraphs?.map((text, idx) => (
              <p key={idx}>{text}</p>
            ))}
            {section.bullets && (
              <ul>
                {section.bullets.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <div className="legal-actions-row">
        <button
          type="button"
          className="auth-secondary-btn"
          onClick={onBackToRegister}
        >
          &larr; Back to Registration
        </button>

        <button
          type="button"
          className="auth-submit-btn"
          onClick={onSwitch}
        >
          {switchLabel}
        </button>
      </div>
    </AuthLayout>
  );
}

export default LegalDocumentView;
