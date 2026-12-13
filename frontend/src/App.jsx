import { useCallback, useEffect, useState } from "react";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import TermsAndConditions from "./pages/TermsAndConditions";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import Toast from "./components/Toast";
import { getActiveSession, logoutUser, verifyStoredSession } from "./services/authService";
import { startBackendWakeup } from "./services/keepAlive";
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
    if (LEGAL_PATHS.has(initial)) {
      window.history.replaceState({}, "", "/register");
      return "/register";
    }
    return initial;
  });
  const [canAccessLegal, setCanAccessLegal] = useState(false);
  const [prefilledEmail, setPrefilledEmail] = useState("");
  const [registerDraft, setRegisterDraft] = useState(INITIAL_REGISTER_DRAFT);
  const [toast, setToast] = useState(null);

  const showToast = useCallback(({ type = "info", message, duration }) => {
    if (!message) return;
    setToast({
      id: Date.now() + Math.random(),
      type,
      message,
      duration,
    });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  useEffect(() => {
    const stopWakeup = startBackendWakeup();
    let active = true;
    verifyStoredSession().then((verifiedSession) => {
      if (active) {
        setSession(verifiedSession);
      }
    });
    return () => {
      active = false;
      stopWakeup();
    };
  }, []);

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

    if (window.location.pathname !== normalized) {
      window.history.pushState({}, "", normalized);
    }
    window.scrollTo(0, 0);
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
    showToast({
      type: "success",
      message: `Welcome back, ${newSession.user.name}! You have signed in successfully.`,
    });
  };

  const handleRegisterSuccess = ({ email, message }) => {
    setRegisterDraft(INITIAL_REGISTER_DRAFT);
    navigate("/login", { email });
    showToast({
      type: "success",
      message,
    });
  };

  const handleResetSuccess = ({ email, message }) => {
    navigate("/login", { email });
    showToast({
      type: "success",
      message,
    });
  };

  const handleLogout = () => {
    logoutUser();
    setSession(null);
    showToast({
      type: "info",
      message: "You have been logged out successfully.",
    });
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

  let pageView = null;

  if (path === "/login") {
    pageView = (
      <Login
        onNavigate={navigate}
        onLoginSuccess={handleLoginSuccess}
        onShowToast={showToast}
        prefilledEmail={prefilledEmail}
      />
    );
  } else if (path === "/register") {
    pageView = (
      <Register
        draft={registerDraft}
        onDraftChange={setRegisterDraft}
        onNavigate={navigate}
        onOpenTerms={handleOpenTerms}
        onOpenPrivacy={handleOpenPrivacy}
        onRegisterSuccess={handleRegisterSuccess}
        onShowToast={showToast}
      />
    );
  } else if (path === "/forgot-password") {
    pageView = (
      <ForgotPassword
        onNavigate={navigate}
        onResetSuccess={handleResetSuccess}
        onShowToast={showToast}
        prefilledEmail={prefilledEmail}
      />
    );
  } else if (path === "/terms" && canAccessLegal) {
    pageView = (
      <TermsAndConditions
        onBackToRegister={handleBackToRegister}
        onSwitchToPrivacy={handleOpenPrivacy}
      />
    );
  } else if (path === "/privacy" && canAccessLegal) {
    pageView = (
      <PrivacyPolicy
        onBackToRegister={handleBackToRegister}
        onSwitchToTerms={handleOpenTerms}
      />
    );
  } else {
    pageView = (
      <Home
        user={session?.user || null}
        onNavigate={navigate}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <>
      <Toast toast={toast} onDismiss={dismissToast} />
      {pageView}
    </>
  );
}

export default App;
