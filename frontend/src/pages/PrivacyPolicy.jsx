import LegalDocumentView from "../components/LegalDocumentView";

const PRIVACY_SECTIONS = [
  {
    heading: "Camera & Hand Landmark Data",
    paragraphs: [
      "Your webcam video stays on your device. MediaPipe extracts 21 hand keypoints per hand directly in your browser, and only normalized numerical landmark coordinates are transmitted for real-time letter recognition.",
    ],
  },
  {
    heading: "Account Information Collected",
    bullets: [
      "Full Name, Email Address, and Phone Number provided during registration.",
      "Your password is never stored in plain text and is hashed with bcrypt before database storage.",
      "Email addresses are used only for authentication and delivering password-reset verification codes.",
    ],
  },
  {
    heading: "Using the Translator Without Login",
    paragraphs: [
      "Logging in is optional. You can use the sign language translator on the home page immediately without creating an account or providing personal contact details.",
    ],
  },
  {
    heading: "Text-to-Speech & Output Handling",
    paragraphs: [
      "Translated text and audio playback use your browser's built-in Web Speech API (SpeechSynthesis). Translated text is not permanently archived on our servers.",
    ],
  },
  {
    heading: "Your Choices & Session Control",
    paragraphs: [
      "You can sign out at any time from the header to clear your active JWT session token from browser storage.",
    ],
  },
];

function PrivacyPolicy({ onBackToRegister, onSwitchToTerms }) {
  return (
    <LegalDocumentView
      title="Privacy Policy"
      subtitle="How AI Sign Language Translator handles your camera landmarks and account info."
      badgeText="Privacy & Data Protection"
      sections={PRIVACY_SECTIONS}
      onBackToRegister={onBackToRegister}
      switchLabel="Terms & Conditions"
      onSwitch={onSwitchToTerms}
    />
  );
}

export default PrivacyPolicy;
