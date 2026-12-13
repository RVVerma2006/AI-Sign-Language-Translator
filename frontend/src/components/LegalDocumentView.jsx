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
        {sections.map((section, index) => (
          <section key={section.heading} className="legal-section">
            <div className="legal-section-header">
              <span className="legal-section-num" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h2>{section.heading}</h2>
            </div>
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
          {switchLabel} &rarr;
        </button>
      </div>
    </AuthLayout>
  );
}

export default LegalDocumentView;
