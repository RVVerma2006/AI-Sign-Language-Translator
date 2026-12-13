/**
 * Authentication API service connecting the React frontend to FastAPI + MySQL.
 * Persists the JWT session token and user profile in browser storage.
 */

import { API_BASE_URL } from "./apiConfig";

const SESSION_STORAGE_KEY = "isl_translator_session_v1";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function safeGetStorage(storage, key) {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(storage, key, value) {
  try {
    storage.setItem(key, value);
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function safeRemoveStorage(storage, key) {
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function isValidEmail(email) {
  return EMAIL_REGEX.test(normalizeEmail(email));
}

export function isValidPhone(phone) {
  const raw = String(phone || "").trim();
  if (!raw) return false;
  if (!/^[\d\s\-+()]+$/.test(raw)) return false;
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

export function evaluatePasswordStrength(password) {
  const value = String(password || "");
  const checks = {
    minLength: value.length >= 8,
    hasUpper: /[A-Z]/.test(value),
    hasLower: /[a-z]/.test(value),
    hasNumber: /\d/.test(value),
  };

  const score = Object.values(checks).filter(Boolean).length;
  let label = "Weak";
  let tone = "weak";

  if (score === 4) {
    label = "Strong";
    tone = "strong";
  } else if (score >= 3) {
    label = "Good";
    tone = "good";
  } else if (score === 2) {
    label = "Fair";
    tone = "fair";
  }

  return {
    checks,
    score,
    label,
    tone,
    isAcceptable: checks.minLength && checks.hasLower && (checks.hasUpper || checks.hasNumber),
  };
}

function extractApiError(data, fallbackMessage) {
  if (!data) return fallbackMessage;
  if (typeof data.detail === "string" && data.detail.trim()) {
    return data.detail;
  }
  if (Array.isArray(data.detail) && data.detail.length > 0) {
    const first = data.detail[0];
    if (first && typeof first.msg === "string") {
      return first.msg.replace(/^Value error,\s*/i, "");
    }
  }
  if (typeof data.message === "string" && data.message.trim()) {
    return data.message;
  }
  return fallbackMessage;
}

async function apiRequest(path, { method = "GET", body = null, token = null } = {}) {
  const headers = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(
      "Cannot reach the backend server. Please verify FastAPI is running on port 8000."
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new Error(extractApiError(data, "Request failed. Please try again."));
    error.status = response.status;
    throw error;
  }

  return data;
}

function mapUser(apiUser) {
  return {
    id: apiUser.id,
    name: apiUser.full_name || apiUser.name || "",
    full_name: apiUser.full_name || apiUser.name || "",
    email: apiUser.email,
    phone: apiUser.phone || "",
  };
}

export function getActiveSession() {
  const localRaw = safeGetStorage(window.localStorage, SESSION_STORAGE_KEY);
  const sessionRaw = safeGetStorage(window.sessionStorage, SESSION_STORAGE_KEY);
  const raw = localRaw || sessionRaw;
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.accessToken && parsed.user && parsed.user.email) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

function persistSession(accessToken, apiUser, rememberMe = true) {
  const payload = {
    accessToken,
    user: mapUser(apiUser),
    signedInAt: new Date().toISOString(),
  };

  safeRemoveStorage(window.localStorage, SESSION_STORAGE_KEY);
  safeRemoveStorage(window.sessionStorage, SESSION_STORAGE_KEY);

  const targetStorage = rememberMe ? window.localStorage : window.sessionStorage;
  safeSetStorage(targetStorage, SESSION_STORAGE_KEY, JSON.stringify(payload));
  return payload;
}

export async function loginUser({ email, password, rememberMe = true }) {
  const normalized = normalizeEmail(email);
  if (!normalized) {
    throw new Error("Please enter your email address.");
  }
  if (!isValidEmail(normalized)) {
    throw new Error("Please enter a valid email address (for example, name@example.com).");
  }
  if (!password) {
    throw new Error("Please enter your password.");
  }

  const data = await apiRequest("/api/auth/login", {
    method: "POST",
    body: {
      email: normalized,
      password,
      remember_me: rememberMe,
    },
  });

  return persistSession(data.access_token, data.user, rememberMe);
}

export async function registerUser({
  name,
  email,
  phone,
  password,
  agreedToTerms = true,
}) {
  const trimmedName = String(name || "").trim();
  const normalized = normalizeEmail(email);
  const trimmedPhone = String(phone || "").trim();

  if (!trimmedName) {
    throw new Error("Please enter your full name.");
  }
  if (trimmedName.length < 2) {
    throw new Error("Full name must be at least 2 characters long.");
  }
  if (!normalized) {
    throw new Error("Please enter your email address.");
  }
  if (!isValidEmail(normalized)) {
    throw new Error("Please enter a valid email address (for example, name@example.com).");
  }
  if (!trimmedPhone) {
    throw new Error("Please enter your phone number.");
  }
  if (!isValidPhone(trimmedPhone)) {
    throw new Error("Please enter a valid phone number containing 7 to 15 digits.");
  }

  const strength = evaluatePasswordStrength(password);
  if (!password) {
    throw new Error("Please create a password.");
  }
  if (!strength.isAcceptable) {
    throw new Error(
      "Password must be at least 8 characters long and include lowercase letters along with an uppercase letter or number."
    );
  }
  if (!agreedToTerms) {
    throw new Error("Please agree to the Terms & Conditions and Privacy Policy to create your account.");
  }

  const data = await apiRequest("/api/auth/register", {
    method: "POST",
    body: {
      full_name: trimmedName,
      email: normalized,
      phone: trimmedPhone,
      password,
      agreed_to_terms: true,
    },
  });

  return {
    message: data.message,
    user: mapUser(data.user),
  };
}

export async function requestPasswordReset(email) {
  const normalized = normalizeEmail(email);
  if (!normalized) {
    throw new Error("Please enter your registered email address.");
  }
  if (!isValidEmail(normalized)) {
    throw new Error("Please enter a valid email address (for example, name@example.com).");
  }

  const data = await apiRequest("/api/auth/forgot-password", {
    method: "POST",
    body: { email: normalized },
  });

  return {
    email: normalized,
    message: data.message,
    delivery: data.delivery,
    demoCode: data.dev_code || "",
  };
}

export async function resetPassword({ email, code, newPassword }) {
  const normalized = normalizeEmail(email);
  const trimmedCode = String(code || "").trim();

  if (!normalized) {
    throw new Error("Please enter your registered email address.");
  }
  if (!isValidEmail(normalized)) {
    throw new Error("Please enter a valid email address (for example, name@example.com).");
  }
  if (!trimmedCode) {
    throw new Error("Please enter the 6-digit verification code.");
  }
  if (!/^\d{6}$/.test(trimmedCode)) {
    throw new Error("Verification code must be a 6-digit number.");
  }

  const strength = evaluatePasswordStrength(newPassword);
  if (!newPassword) {
    throw new Error("Please enter a new password.");
  }
  if (!strength.isAcceptable) {
    throw new Error(
      "New password must be at least 8 characters long and include lowercase letters along with an uppercase letter or number."
    );
  }

  const data = await apiRequest("/api/auth/reset-password", {
    method: "POST",
    body: {
      email: normalized,
      code: trimmedCode,
      new_password: newPassword,
    },
  });

  return {
    email: normalized,
    message: data.message,
  };
}

export async function verifyStoredSession() {
  const existing = getActiveSession();
  if (!existing?.accessToken) return null;

  try {
    const apiUser = await apiRequest("/api/auth/me", {
      token: existing.accessToken,
    });
    const rememberMe = Boolean(safeGetStorage(window.localStorage, SESSION_STORAGE_KEY));
    return persistSession(existing.accessToken, apiUser, rememberMe);
  } catch (error) {
    if (error.status === 401) {
      logoutUser();
      return null;
    }
    // Keep cached session if backend is temporarily unreachable
    return existing;
  }
}

export function logoutUser() {
  safeRemoveStorage(window.localStorage, SESSION_STORAGE_KEY);
  safeRemoveStorage(window.sessionStorage, SESSION_STORAGE_KEY);
}
