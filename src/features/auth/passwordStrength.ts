/**
 * Password strength for the registration and change-password forms.
 *
 * The only hard rule is the server's: at least {@link MIN_PASSWORD_LENGTH} characters. Everything else (mixed case,
 * a number, a symbol, extra length) raises the strength score but is a recommendation, so the form never rejects a
 * password the server would accept.
 */

export const MIN_PASSWORD_LENGTH = 8;
export const RECOMMENDED_PASSWORD_LENGTH = 12;

export type StrengthLevel = 0 | 1 | 2 | 3 | 4;

export const STRENGTH_LABELS: Record<StrengthLevel, string> = {
  0: "Too short",
  1: "Weak",
  2: "Fair",
  3: "Good",
  4: "Strong",
};

export interface PasswordRule {
  id: "length" | "case" | "number" | "symbol" | "long" | "different";
  label: string;
  met: boolean;
  /** Required rules must pass before the form submits; the others only raise the score. */
  required: boolean;
}

export interface PasswordStrength {
  level: StrengthLevel;
  label: string;
  rules: PasswordRule[];
  /** Advice shown under the checklist when the password is guessable in a way the rules don't catch. */
  warning: string | null;
  /** True when every required rule passes. */
  acceptable: boolean;
}

/** Words that make a password easy to guess even with digits or symbols around them. */
const COMMON_WORDS = [
  "password",
  "passw0rd",
  "qwerty",
  "qwertyuiop",
  "asdfgh",
  "letmein",
  "welcome",
  "iloveyou",
  "admin",
  "abc",
  "abcd",
  "abcdef",
  "monkey",
  "dragon",
  "football",
  "tradebuddy",
  "trading",
  "trader",
  "nifty",
  "sensex",
  "banknifty",
  "stock",
  "stocks",
];

const SEQUENCES = ["0123456789", "abcdefghijklmnopqrstuvwxyz", "qwertyuiop", "asdfghjkl", "zxcvbnm"];

/** The password with leading/trailing digits and symbols removed, lowercased: "Password123!" -> "password". */
function core(password: string): string {
  return password.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, "");
}

function isCommon(password: string): boolean {
  const lower = password.toLowerCase();
  if (/^\d+$/.test(lower)) return true;
  return COMMON_WORDS.includes(core(password)) || COMMON_WORDS.includes(lower);
}

/** "12345678", "abcdefgh", "87654321", "qwertyui": one run along the keyboard or alphabet. */
function isSequence(password: string): boolean {
  const lower = password.toLowerCase();
  if (lower.length < 4) return false;
  return SEQUENCES.some((seq) => {
    const rev = [...seq].reverse().join("");
    return seq.includes(lower) || rev.includes(lower);
  });
}

/** Few distinct characters for the length ("aaaaaaaa", "abababab"). */
function isRepetitive(password: string): boolean {
  return new Set(password).size <= Math.max(2, Math.floor(password.length / 3));
}

/** Parts of the user's name or email (3+ letters) that appear in the password. */
function containsPersonalInfo(password: string, userInputs: ReadonlyArray<string | null | undefined>): boolean {
  const lower = password.toLowerCase();
  return userInputs.some((input) => {
    if (!input) return false;
    const pieces = input
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((p) => p.length >= 3);
    return pieces.some((p) => lower.includes(p));
  });
}

export interface EvaluateOptions {
  /** The user's name, email and similar: a password containing them is marked weak. */
  userInputs?: ReadonlyArray<string | null | undefined>;
  /** For a password change: the current password, which the new one must differ from. */
  differentFrom?: string;
}

export function evaluatePassword(password: string, options: EvaluateOptions = {}): PasswordStrength {
  const { userInputs = [], differentFrom } = options;
  const length = [...password].length;
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  const rules: PasswordRule[] = [
    { id: "length", label: `${MIN_PASSWORD_LENGTH}+ characters`, met: length >= MIN_PASSWORD_LENGTH, required: true },
  ];
  if (differentFrom) {
    rules.push({
      id: "different",
      label: "Not your current password",
      met: password.length > 0 && password !== differentFrom,
      required: true,
    });
  }
  rules.push(
    { id: "case", label: "Upper & lowercase letters", met: hasLower && hasUpper, required: false },
    { id: "number", label: "A number (0–9)", met: hasNumber, required: false },
    { id: "symbol", label: "A symbol (! @ # $ …)", met: hasSymbol, required: false },
    {
      id: "long",
      label: `${RECOMMENDED_PASSWORD_LENGTH}+ characters (stronger)`,
      met: length >= RECOMMENDED_PASSWORD_LENGTH,
      required: false,
    },
  );

  const acceptable = rules.every((r) => !r.required || r.met);

  let warning: string | null = null;
  if (length > 0) {
    if (isCommon(password)) warning = "This is a commonly used password. Pick something less predictable.";
    else if (isSequence(password)) warning = "Avoid runs like 12345678 or abcdefgh.";
    else if (isRepetitive(password)) warning = "Avoid repeating the same few characters.";
    else if (containsPersonalInfo(password, userInputs)) warning = "Avoid using your name or email in your password.";
  }

  let level: StrengthLevel;
  if (length < MIN_PASSWORD_LENGTH) {
    level = 0;
  } else {
    const classes = [hasLower, hasUpper, hasNumber, hasSymbol].filter(Boolean).length;
    let points = 1; // meets the minimum length
    if (length >= RECOMMENDED_PASSWORD_LENGTH) points += 1;
    if (length >= 16) points += 1;
    if (length >= 20) points += 1;
    points += classes - 1;
    level = points >= 5 ? 4 : points === 4 ? 3 : points === 3 ? 2 : 1;
    if (warning) level = 1;
  }

  return { level, label: STRENGTH_LABELS[level], rules, warning, acceptable };
}
