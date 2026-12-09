import LegalDocumentView from "../components/LegalDocumentView";

const PRIVACY_SECTIONS = [
  {
    heading: "1. Camera & Hand Landmark Data",
    paragraphs: [
      "Your webcam video stays on your device. MediaPipe extracts 21 hand keypoints per hand directly in your browser, and only normalized numerical landmark coordinates are transmitted for real-time letter recognition.",
    ],
  },
  {
    heading: "2. Information Collected During Registration",
    bullets: [
      "Full Name, Email Address, and Phone Number entered in the registration form.",
      "In the current frontend-only stage, this information is stored locally in your browser (localStorage/sessionStorage) and is not sent to any external database.",
    ],
  },
  {
    heading: "3. Using the Translator Without Login",
    paragraphs: [
      "Logging in is optional. You can use the sign language translator on the home page immediately without creating an account or providing personal contact details.",
    ],
  },
  {
    heading: "4. Text-to-Speech & Output Handling",
    paragraphs: [
      "Translated text and audio playback use your browser's built-in Web Speech API (SpeechSynthesis). Translated text is not permanently archived on our servers.",
    ],
  },
  {
    heading: "5. Your Choices & Data Removal",
    paragraphs: [
      "You can clear your locally stored registration or session data at any time by signing out or clearing your browser storage.",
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
