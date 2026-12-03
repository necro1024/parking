import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export type AppRole = 'admin' | 'employee';
export interface TokenUser { id: string; username: string; displayName: string; role: AppRole; }

const secret = () => {
  const value = process.env.JWT_SECRET;
  if (!value || value.length < 32) throw new Error('JWT_SECRET debe tener al menos 32 caracteres aleatorios.');
  return value;
};
const b64 = (value: string) => Buffer.from(value).toString('base64url');

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64);
  return `scrypt:${salt}:${derived.toString('hex')}`;
}
export function verifyPassword(password: string, stored: string): boolean {
  const [algorithm, salt, hash] = stored.split(':');
  if (algorithm !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = scryptSync(password, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
export function createToken(user: TokenUser): string {
  const header = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64(JSON.stringify({ ...user, exp: Math.floor(Date.now() / 1000) + 60 * 60 * 8 }));
  const body = `${header}.${payload}`;
  return `${body}.${createHmac('sha256', secret()).update(body).digest('base64url')}`;
}
export function verifyToken(token: string): TokenUser | null {
  try {
    const [header, payload, signature] = token.split('.');
    if (!header || !payload || !signature) return null;
    const body = `${header}.${payload}`;
    const expected = createHmac('sha256', secret()).update(body).digest();
    const actual = Buffer.from(signature, 'base64url');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString()) as TokenUser & { exp?: number };
    if (!data.id || !data.username || !['admin', 'employee'].includes(data.role) || !data.exp || data.exp <= Date.now() / 1000) return null;
    return { id: data.id, username: data.username, displayName: data.displayName, role: data.role };
  } catch { return null; }
}
