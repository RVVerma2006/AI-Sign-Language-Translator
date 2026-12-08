import { useCallback, useEffect, useState } from "react";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import { getActiveSession, logoutUser } from "./services/authService";
import "./App.css";

const AUTH_PATHS = new Set(["/login", "/register", "/forgot-password"]);

function normalizePath(pathname) {
  if (!pathname || pathname === "/") return "/";
  const trimmed = pathname.replace(/\/+$/, "");
  return AUTH_PATHS.has(trimmed) ? trimmed : "/";
}

function App() {
  const [session, setSession] = useState(() => getActiveSession());
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));
  const [authNotice, setAuthNotice] = useState("");
  const [prefilledEmail, setPrefilledEmail] = useState("");

  const navigate = useCallback((nextPath, options = {}) => {
    const normalized = normalizePath(nextPath);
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
      setPath(normalizePath(window.location.pathname));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Keep URL aligned with auth state on initial load or path changes
  useEffect(() => {
    if (!session && path === "/") {
      window.history.replaceState({}, "", "/login");
      setPath("/login");
    } else if (session && AUTH_PATHS.has(path)) {
      window.history.replaceState({}, "", "/");
      setPath("/");
    }
  }, [session, path]);

  const handleLoginSuccess = (newSession) => {
    setSession(newSession);
    setAuthNotice("");
    setPrefilledEmail("");
    window.history.pushState({}, "", "/");
    setPath("/");
  };

  const handleRegisterSuccess = ({ email, message }) => {
    navigate("/login", { email, notice: message });
  };

  const handleResetSuccess = ({ email, message }) => {
    navigate("/login", { email, notice: message });
  };

  const handleLogout = () => {
    logoutUser();
    setSession(null);
    navigate("/login", { notice: "You have been signed out." });
  };

  if (session) {
    return <Home user={session.user} onLogout={handleLogout} />;
  }

  if (path === "/register") {
    return (
      <Register
        onNavigate={navigate}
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

  return (
    <Login
      onNavigate={navigate}
      onLoginSuccess={handleLoginSuccess}
      noticeMessage={authNotice}
      prefilledEmail={prefilledEmail}
    />
  );
}

export default App;
