import { useCallback, useEffect, useState } from "react";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import TermsAndConditions from "./pages/TermsAndConditions";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import { getActiveSession, logoutUser } from "./services/authService";
import "./App.css";

const KNOWN_PATHS = new Set([
  "/",
  "/login",
  "/register",
  "/forgot-password",
  "/terms",
  "/privacy",
]);

const LEGAL_PATHS = new Set(["/terms", "/privacy"]);

const INITIAL_REGISTER_DRAFT = {
  name: "",
  email: "",
  phone: "",
  password: "",
  confirmPassword: "",
  agreedToTerms: false,
};

function normalizePath(pathname) {
  if (!pathname || pathname === "/") return "/";
  const trimmed = pathname.replace(/\/+$/, "");
  return KNOWN_PATHS.has(trimmed) ? trimmed : "/";
}

function App() {
  const [session, setSession] = useState(() => getActiveSession());
  const [path, setPath] = useState(() => {
    const initial = normalizePath(window.location.pathname);
    // Terms & Conditions / Privacy Policy are only accessible from Registration
    if (LEGAL_PATHS.has(initial)) {
      window.history.replaceState({}, "", "/register");
      return "/register";
    }
    return initial;
  });
  const [canAccessLegal, setCanAccessLegal] = useState(false);
  const [authNotice, setAuthNotice] = useState("");
  const [prefilledEmail, setPrefilledEmail] = useState("");
  const [registerDraft, setRegisterDraft] = useState(INITIAL_REGISTER_DRAFT);

  const navigate = useCallback((nextPath, options = {}) => {
    const normalized = normalizePath(nextPath);
    const allowLegal = Boolean(options.allowLegal);

    if (LEGAL_PATHS.has(normalized) && !allowLegal) {
      if (window.location.pathname !== "/register") {
        window.history.replaceState({}, "", "/register");
      }
      setCanAccessLegal(false);
      setPath("/register");
      return;
    }

    setCanAccessLegal(allowLegal);

    if (options.email !== undefined) {
      setPrefilledEmail(options.email);
    }
    if (options.notice !== undefined) {
      setAuthNotice(options.notice);
    } else {
      setAuthNotice("");
    }

    if (window.location.pathname !== normalized) {
      window.history.pushState({}, "", normalized);
    }
    setPath(normalized);
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const next = normalizePath(window.location.pathname);
      if (LEGAL_PATHS.has(next) && !canAccessLegal) {
        window.history.replaceState({}, "", "/register");
        setPath("/register");
        return;
      }
      if (!LEGAL_PATHS.has(next)) {
        setCanAccessLegal(false);
      }
      setPath(next);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [canAccessLegal]);

  const handleLoginSuccess = (newSession) => {
    setSession(newSession);
    navigate("/");
  };

  const handleRegisterSuccess = ({ email, message }) => {
    setRegisterDraft(INITIAL_REGISTER_DRAFT);
    navigate("/login", { email, notice: message });
  };

  const handleResetSuccess = ({ email, message }) => {
    navigate("/login", { email, notice: message });
  };

  const handleLogout = () => {
    logoutUser();
    setSession(null);
  };

  const handleOpenTerms = () => {
    navigate("/terms", { allowLegal: true });
  };

  const handleOpenPrivacy = () => {
    navigate("/privacy", { allowLegal: true });
  };

  const handleBackToRegister = () => {
    navigate("/register");
  };

  if (path === "/login") {
    return (
      <Login
        onNavigate={navigate}
        onLoginSuccess={handleLoginSuccess}
        noticeMessage={authNotice}
        prefilledEmail={prefilledEmail}
      />
    );
  }

  if (path === "/register") {
    return (
      <Register
        draft={registerDraft}
        onDraftChange={setRegisterDraft}
        onNavigate={navigate}
        onOpenTerms={handleOpenTerms}
        onOpenPrivacy={handleOpenPrivacy}
        onRegisterSuccess={handleRegisterSuccess}
      />
    );
  }

  if (path === "/forgot-password") {
    return (
      <ForgotPassword
        onNavigate={navigate}
        onResetSuccess={handleResetSuccess}
        prefilledEmail={prefilledEmail}
      />
    );
  }

  if (path === "/terms" && canAccessLegal) {
    return (
      <TermsAndConditions
        onBackToRegister={handleBackToRegister}
        onSwitchToPrivacy={handleOpenPrivacy}
      />
    );
  }

  if (path === "/privacy" && canAccessLegal) {
    return (
      <PrivacyPolicy
        onBackToRegister={handleBackToRegister}
        onSwitchToTerms={handleOpenTerms}
      />
    );
  }

  return (
    <Home
      user={session?.user || null}
      onNavigate={navigate}
      onLogout={handleLogout}
    />
  );
}

export default App;
