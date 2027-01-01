export const PASSWORD_RULES = [
  { id: "len", label: "At least 8 characters", test: (p) => p.length >= 8 },
  { id: "lower", label: "One lowercase letter (a–z)", test: (p) => /[a-z]/.test(p) },
  { id: "upper", label: "One uppercase letter (A–Z)", test: (p) => /[A-Z]/.test(p) },
  { id: "digit", label: "One number (0–9)", test: (p) => /[0-9]/.test(p) },
  { id: "symbol", label: "One symbol (!@#$%…)", test: (p) => /[^A-Za-z0-9]/.test(p) },
];

export function passwordValidationError(password) {
  if (typeof password !== "string" || password.length > 128) {
    return "Password must be 8–128 characters.";
  }
  const missing = PASSWORD_RULES.filter((r) => !r.test(password));
  if (missing.length > 0) {
    return "Password needs 8+ characters with lowercase, uppercase, a number, and a symbol.";
  }
  return null;
}

export function normalizePhoneE164(raw) {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/[\s\-().]/g, "");
  const e164 = cleaned.startsWith("+") ? cleaned : `+${cleaned}`;
  if (!/^\+[1-9][0-9]{6,14}$/.test(e164)) return null;
  return e164;
}

export function computeAgeFromDob(dob) {
  if (typeof dob !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const [y, m, d] = dob.split("-").map(Number);
  const birth = new Date(y, m - 1, d);
  if (
    birth.getFullYear() !== y ||
    birth.getMonth() !== m - 1 ||
    birth.getDate() !== d
  ) {
    return null;
  }
  const today = new Date();
  let age = today.getFullYear() - y;
  const md = today.getMonth() - (m - 1);
  if (md < 0 || (md === 0 && today.getDate() < d)) age--;
  if (age < 13 || age > 120) return null;
  return age;
}

export const genderOptions = [
  { id: "prefer_not_to_say", label: "Prefer not to say" },
  { id: "female", label: "Female" },
  { id: "male", label: "Male" },
  { id: "non_binary", label: "Non-binary" },
  { id: "other", label: "Other" },
];

export const SYNTHETIC_EMAIL_DOMAIN = "@phone.moxie.local";
export const isSyntheticEmail = (email) =>
  typeof email === "string" && email.endsWith(SYNTHETIC_EMAIL_DOMAIN);
