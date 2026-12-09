import LegalDocumentView from "../components/LegalDocumentView";

const TERMS_SECTIONS = [
  {
    heading: "1. Acceptance of Terms",
    paragraphs: [
      "By creating an account or using the AI Sign Language Translator, you agree to comply with these Terms & Conditions. You may also use the sign language translator directly from the home page without logging in.",
    ],
  },
  {
    heading: "2. Service Description",
    paragraphs: [
      "AI Sign Language Translator provides real-time Indian Sign Language (ISL) A–Z gesture recognition using MediaPipe hand landmarks, machine learning inference, and browser-based speech synthesis.",
    ],
  },
  {
    heading: "3. Acceptable Use",
    bullets: [
      "Use the webcam translation features responsibly and lawfully.",
      "Do not attempt to disrupt or overload the WebSocket or API endpoints.",
      "Do not rely on automated sign predictions for emergency, medical, or legal communications.",
    ],
  },
  {
    heading: "4. Account & Demo Mode Notice",
    paragraphs: [
      "During this frontend-only preview phase, account registration details are stored locally in your browser storage without a remote database. When backend authentication is introduced, updated storage terms will apply.",
    ],
  },
  {
    heading: "5. Accuracy & Availability",
    paragraphs: [
      "Sign recognition accuracy depends on lighting, camera framing, and hand visibility. Predictions are provided as-is without warranty of uninterrupted availability.",
    ],
  },
];

function TermsAndConditions({ onBackToRegister, onSwitchToPrivacy }) {
  return (
    <LegalDocumentView
      title="Terms & Conditions"
      subtitle="Please review our terms before completing your account registration."
      badgeText="AI Sign Language Translator"
      sections={TERMS_SECTIONS}
      onBackToRegister={onBackToRegister}
      switchLabel="Privacy Policy"
      onSwitch={onSwitchToPrivacy}
    />
  );
}

export default TermsAndConditions;
