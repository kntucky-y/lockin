const KEY = "lockin-sign-in";

// Changes whenever anyone in this browser reaches the sign-in page. A random value, naming nobody.
export function markSignIn(): void {
  try {
    localStorage.setItem(KEY, crypto.randomUUID());
  } catch {
    // Blocked storage also reads as null below, so nothing is ever remembered there.
  }
}

export function signInMark(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return null;
  }
}
