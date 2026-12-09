/**
 * Client-side authentication service (frontend-only demo mode, no database required).
 * Persists registered accounts and active session in browser storage.
 */

const USERS_STORAGE_KEY = "isl_translator_users_v1";
const SESSION_STORAGE_KEY = "isl_translator_session_v1";
const RESET_CODES_KEY = "isl_translator_reset_codes_v1";

export const DEMO_ACCOUNT = {
  id: "demo-user",
  name: "Demo Signer",
  email: "demo@signtranslate.ai",
  phone: "+91 98765 43210",
  password: "Password123",
};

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

function loadUsers() {
  const raw = safeGetStorage(window.localStorage, USERS_STORAGE_KEY);
  if (!raw) {
    const initial = [DEMO_ACCOUNT];
    safeSetStorage(window.localStorage, USERS_STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Fallback to initial demo account
  }
  const initial = [DEMO_ACCOUNT];
  safeSetStorage(window.localStorage, USERS_STORAGE_KEY, JSON.stringify(initial));
  return initial;
}

function saveUsers(users) {
  safeSetStorage(window.localStorage, USERS_STORAGE_KEY, JSON.stringify(users));
}

function loadResetCodes() {
  const raw = safeGetStorage(window.sessionStorage, RESET_CODES_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveResetCodes(codes) {
  safeSetStorage(window.sessionStorage, RESET_CODES_KEY, JSON.stringify(codes));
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

export function getActiveSession() {
  const localRaw = safeGetStorage(window.localStorage, SESSION_STORAGE_KEY);
  const sessionRaw = safeGetStorage(window.sessionStorage, SESSION_STORAGE_KEY);
  const raw = localRaw || sessionRaw;
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.user && parsed.user.email) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

function persistSession(user, rememberMe = true) {
  const payload = {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone || "",
    },
    signedInAt: new Date().toISOString(),
  };

  safeRemoveStorage(window.localStorage, SESSION_STORAGE_KEY);
  safeRemoveStorage(window.sessionStorage, SESSION_STORAGE_KEY);

  const targetStorage = rememberMe ? window.localStorage : window.sessionStorage;
  safeSetStorage(targetStorage, SESSION_STORAGE_KEY, JSON.stringify(payload));
  return payload;
}

export function loginUser({ email, password, rememberMe = true }) {
  const normalized = normalizeEmail(email);
  if (!isValidEmail(normalized)) {
    throw new Error("Please enter a valid email address.");
  }
  if (!password) {
    throw new Error("Please enter your password.");
  }

  const users = loadUsers();
  const matched = users.find((u) => normalizeEmail(u.email) === normalized);

  if (!matched || matched.password !== password) {
    throw new Error("Invalid email or password. Please check your credentials or create an account.");
  }

  return persistSession(matched, rememberMe);
}

export function registerUser({ name, email, phone, password }) {
  const trimmedName = String(name || "").trim();
  const normalized = normalizeEmail(email);
  const trimmedPhone = String(phone || "").trim();

  if (trimmedName.length < 2) {
    throw new Error("Please enter your full name (at least 2 characters).");
  }
  if (!isValidEmail(normalized)) {
    throw new Error("Please enter a valid email address.");
  }
  if (!isValidPhone(trimmedPhone)) {
    throw new Error("Please enter a valid phone number (7–15 digits).");
  }

  const strength = evaluatePasswordStrength(password);
  if (!strength.isAcceptable) {
    throw new Error(
      "Password must be at least 8 characters and include lowercase letters plus an uppercase letter or number."
    );
  }

  const users = loadUsers();
  const exists = users.some((u) => normalizeEmail(u.email) === normalized);
  if (exists) {
    throw new Error("An account with this email already exists. Please login instead.");
  }

  const newUser = {
    id: `user-${Date.now()}`,
    name: trimmedName,
    email: normalized,
    phone: trimmedPhone,
    password,
  };

  saveUsers([...users, newUser]);

  return {
    id: newUser.id,
    name: newUser.name,
    email: newUser.email,
    phone: newUser.phone,
  };
}

export function requestPasswordReset(email) {
  const normalized = normalizeEmail(email);
  if (!isValidEmail(normalized)) {
    throw new Error("Please enter a valid email address.");
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const codes = loadResetCodes();
  codes[normalized] = {
    code,
    expiresAt: Date.now() + 15 * 60 * 1000,
  };
  saveResetCodes(codes);

  return {
    email: normalized,
    demoCode: code,
  };
}

export function resetPassword({ email, code, newPassword }) {
  const normalized = normalizeEmail(email);
  const trimmedCode = String(code || "").trim();

  if (!isValidEmail(normalized)) {
    throw new Error("Please enter a valid email address.");
  }

  const codes = loadResetCodes();
  const entry = codes[normalized];
  if (!entry || entry.code !== trimmedCode) {
    throw new Error("Invalid verification code. Please check the recovery code shown above.");
  }
  if (Date.now() > entry.expiresAt) {
    throw new Error("Verification code expired. Please request a new recovery email.");
  }

  const strength = evaluatePasswordStrength(newPassword);
  if (!strength.isAcceptable) {
    throw new Error(
      "New password must be at least 8 characters and include lowercase letters plus an uppercase letter or number."
    );
  }

  const users = loadUsers();
  const existingIndex = users.findIndex((u) => normalizeEmail(u.email) === normalized);
  if (existingIndex >= 0) {
    users[existingIndex] = {
      ...users[existingIndex],
      password: newPassword,
    };
  } else {
    users.push({
      id: `user-${Date.now()}`,
      name: normalized.split("@")[0],
      email: normalized,
      phone: "",
      password: newPassword,
    });
  }
  saveUsers(users);

  delete codes[normalized];
  saveResetCodes(codes);

  return { email: normalized };
}

export function logoutUser() {
  safeRemoveStorage(window.localStorage, SESSION_STORAGE_KEY);
  safeRemoveStorage(window.sessionStorage, SESSION_STORAGE_KEY);
}
