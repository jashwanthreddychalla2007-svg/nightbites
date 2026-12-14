import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function hashPasscode(raw: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(raw, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPasscode(raw: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt' || !parts[1] || !parts[2]) {
    return false;
  }
  const candidate = scryptSync(raw, parts[1], 64);
  const expected = Buffer.from(parts[2], 'hex');
  if (candidate.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(candidate, expected);
}
