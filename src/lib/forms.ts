// Checks for the sign-in and sign-up form, with the same rules the server uses, so most
// mistakes are explained before anything is sent.

export type AuthMode = 'signin' | 'signup';

/** Checks the form before it is sent, with the same rules as the server. */
export function formProblem(mode: AuthMode, f: { name: string; email: string; password: string; handle: string }) {
  if (mode === 'signup' && f.name.trim().length < 2) return 'Enter your name.';
  if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(f.email.trim())) return 'Enter a valid email address.';
  if (mode === 'signin') return f.password ? '' : 'Enter your password.';
  if (f.password.length < 8) return 'Use a password of at least 8 characters.';
  if (!/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) return 'Use at least one letter and one number.';
  if (f.handle && !/^@?[a-zA-Z0-9._]{3,20}$/.test(f.handle.trim())) {
    return 'A handle is 3 to 20 letters, numbers, dots or underscores.';
  }
  return '';
}
