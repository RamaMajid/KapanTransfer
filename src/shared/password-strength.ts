export type PasswordStrengthLevel = "empty" | "weak" | "fair" | "good" | "strong";

export interface PasswordCriteria {
  minLength: boolean;
  hasUpperAndLower: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  level: PasswordStrengthLevel;
  label: string;
  feedback: string;
  criteria: PasswordCriteria;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const criteria: PasswordCriteria = {
    minLength: password.length >= 8,
    hasUpperAndLower: /[a-z]/.test(password) && /[A-Z]/.test(password),
    hasNumber: /\d/.test(password),
    hasSymbol: /[^A-Za-z0-9]/.test(password),
  };

  if (password.length === 0) {
    return {
      score: 0,
      level: "empty",
      label: "Belum diisi",
      feedback: "Gunakan minimal 8 karakter dengan kombinasi huruf, angka, dan simbol.",
      criteria,
    };
  }

  let rawScore = 0;
  if (criteria.minLength) rawScore += 1;
  if (criteria.hasUpperAndLower) rawScore += 1;
  if (criteria.hasNumber) rawScore += 1;
  if (criteria.hasSymbol) rawScore += 1;

  // Short passwords (< 8 chars) can never exceed score 1 regardless of symbols
  if (!criteria.minLength) {
    rawScore = Math.min(1, Math.max(1, rawScore));
  }

  const score = Math.min(4, Math.max(1, rawScore)) as 1 | 2 | 3 | 4;

  switch (score) {
    case 1:
      return {
        score,
        level: "weak",
        label: "Lemah",
        feedback: criteria.minLength
          ? "Tambahkan huruf besar, angka, atau simbol agar lebih aman."
          : "Panjangkan minimal 8 karakter terlebih dahulu.",
        criteria,
      };
    case 2:
      return {
        score,
        level: "fair",
        label: "Cukup",
        feedback: "Sudah bisa dipakai, tambahkan angka atau simbol agar makin kuat.",
        criteria,
      };
    case 3:
      return {
        score,
        level: "good",
        label: "Bagus",
        feedback: "Kata sandi kuat. Tambahkan simbol unik untuk perlindungan maksimal.",
        criteria,
      };
    case 4:
      return {
        score,
        level: "strong",
        label: "Sangat Kuat",
        feedback: "Kombinasi kata sandi sangat aman dan siap digunakan.",
        criteria,
      };
  }
}
