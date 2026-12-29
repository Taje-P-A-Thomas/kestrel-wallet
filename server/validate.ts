// Input checks shared by the routes. Each one throws a 400 with a message the app can show.
import { HttpError } from './http';

/** Reads whole cents (an integer) between `min` and `max`. */
export function cents(raw: unknown, { min = 1, max = 500_000, label = 'Amount' } = {}) {
  const n = typeof raw === 'string' && /^\d+$/.test(raw.trim()) ? Number(raw) : raw;
  if (typeof n !== 'number' || !Number.isSafeInteger(n)) {
    throw new HttpError(400, `${label} must be a whole number of cents.`, 'bad_amount');
  }
  if (n < min) throw new HttpError(400, `${label} must be at least ${usd(min)}.`, 'bad_amount');
  if (n > max) throw new HttpError(400, `${label} can be at most ${usd(max)}.`, 'bad_amount');
  return n;
}

/** US$ text for messages, e.g. 150000 → "$1,500.00". */
export const usd = (c: number) =>
  `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** An optional short note (60 characters, no control characters). */
export function note(raw: unknown) {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string') throw new HttpError(400, 'A note must be text.', 'bad_note');
  const clean = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (clean.length > 60) throw new HttpError(400, 'Keep the note to 60 characters.', 'bad_note');
  return clean || null;
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[A-Za-z]{2,24}$/;

/** A lower-cased email address. */
export function email(raw: unknown) {
  const v = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!EMAIL.test(v)) throw new HttpError(400, 'Enter a valid email address.', 'bad_email');
  return v;
}

/** A handle like "@maya.c": 3 to 20 letters, digits, dots or underscores, lower-cased. */
export function handle(raw: unknown) {
  const v = typeof raw === 'string' ? raw.trim().toLowerCase().replace(/^@?/, '@') : '';
  if (!/^@[a-z0-9._]{3,20}$/.test(v)) {
    throw new HttpError(400, 'A handle is 3 to 20 letters, numbers, dots or underscores.', 'bad_handle');
  }
  return v;
}

/** A display name of 2 to 60 characters. */
export function name(raw: unknown) {
  const v = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (v.length < 2 || v.length > 60) throw new HttpError(400, 'Enter your name (2 to 60 characters).', 'bad_name');
  return v;
}

/** A password of 8 to 200 characters with at least one letter and one number. */
export function password(raw: unknown) {
  const v = typeof raw === 'string' ? raw : '';
  if (v.length < 8) throw new HttpError(400, 'Use a password of at least 8 characters.', 'weak_password');
  if (v.length > 200) throw new HttpError(400, 'That password is too long.', 'weak_password');
  if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) {
    throw new HttpError(400, 'Use at least one letter and one number in the password.', 'weak_password');
  }
  return v;
}

/** An idempotency key from the app: 8 to 64 letters, digits, dashes or underscores. */
export function idempotencyKey(raw: unknown) {
  const v = typeof raw === 'string' ? raw.trim() : '';
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(v)) {
    throw new HttpError(400, 'Each payment needs an idempotency key.', 'bad_key');
  }
  return v;
}

/** Who to pay or ask: an email address or an @handle. */
export function recipient(raw: unknown): { email: string } | { handle: string } {
  const v = typeof raw === 'string' ? raw.trim() : '';
  if (v.includes('@') && !v.startsWith('@')) return { email: email(v) };
  return { handle: handle(v) };
}
