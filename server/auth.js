import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';

const tokenLifetimeMs = 8 * 60 * 60 * 1000;

function safeEqual(actual, expected) {
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
}

function sign(value) {
  return createHmac('sha256', getSessionSecret()).update(value).digest('base64url');
}

export function getSessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('SESSION_SECRET is not configured');
  return secret;
}

export function verifyPassword(password) {
  const encoded = process.env.ADMIN_PASSWORD_HASH;
  if (encoded) {
    const [scheme, salt, hash] = encoded.split('$');
    if (scheme !== 'scrypt' || !salt || !hash) throw new Error('ADMIN_PASSWORD_HASH is invalid');
    const candidate = scryptSync(password, salt, 64);
    const stored = Buffer.from(hash, 'hex');
    return candidate.length === stored.length && timingSafeEqual(candidate, stored);
  }

  const configured = process.env.ADMIN_PASSWORD;
  return Boolean(configured && safeEqual(password, configured));
}

export function createSessionToken(email) {
  const payload = Buffer.from(JSON.stringify({ email, expiresAt: Date.now() + tokenLifetimeMs })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token) {
  if (!token || !token.includes('.')) return null;
  const [payload, signature] = token.split('.');
  if (!signature || !safeEqual(sign(payload), signature)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (session.expiresAt < Date.now()) return null;
    return session;
  } catch {
    return null;
  }
}
