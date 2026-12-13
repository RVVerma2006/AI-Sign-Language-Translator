import LegalDocumentView from "../components/LegalDocumentView";

const TERMS_SECTIONS = [
  {
    heading: "Acceptance of Terms",
    paragraphs: [
      "By creating an account or using AI Sign Language Translator, you agree to comply with these Terms & Conditions. You may also use the sign language translator directly from the home page without logging in.",
    ],
  },
  {
    heading: "Service Description",
    paragraphs: [
      "AI Sign Language Translator provides real-time Indian Sign Language (ISL) A–Z gesture recognition using MediaPipe hand landmarks, TensorFlow/Keras inference, and browser-based speech synthesis.",
    ],
  },
  {
    heading: "Acceptable Use",
    bullets: [
      "Use the webcam translation features responsibly and lawfully.",
      "Do not attempt to disrupt or overload the WebSocket or API endpoints.",
      "Do not rely on automated sign predictions for emergency, medical, or legal communications.",
    ],
  },
  {
    heading: "Account Security",
    paragraphs: [
      "You are responsible for keeping your login credentials and password recovery codes confidential. Passwords are stored exclusively as salted cryptographic hashes.",
    ],
  },
  {
    heading: "Accuracy & Availability",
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
      badgeText="Terms of Service"
      sections={TERMS_SECTIONS}
      onBackToRegister={onBackToRegister}
      switchLabel="Privacy Policy"
      onSwitch={onSwitchToPrivacy}
    />
  );
}

export default TermsAndConditions;
