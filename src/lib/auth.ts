/** Admin accounts: PBKDF2 passwords, random session tokens (only their hash is stored), login throttling. */
import type { APIContext } from 'astro';
import { db } from './db';

const COOKIE = 'gp_admin';
const DAYS = 14;
const ITERATIONS = 100_000; // the most Cloudflare Workers allow
const now = () => Math.floor(Date.now() / 1000);
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => new Uint8Array(s.match(/../g)!.map((x) => parseInt(x, 16)));
export const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

async function derive(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 256));
}
export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2-sha256$${ITERATIONS}$${hex(salt)}$${hex(await derive(password, salt, ITERATIONS))}`;
}
const same = (a: Uint8Array, b: Uint8Array) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };
export async function verifyPassword(password: string, stored: string) {
  const [, n, salt, hash] = stored.split('$');
  return same(await derive(password, unhex(salt), Number(n)), unhex(hash));
}
/** Compares two secrets without leaking where they differ. */
export const sameSecret = async (a: string, b: string) => (await sha256(a)) === (await sha256(b));

export const passwordProblem = (p: string, again: string) => (p.length < 12 ? 'Use at least 12 characters for the password.' : p.length > 200 ? 'That password is too long.' : p !== again ? 'The two passwords do not match.' : '');

/** True when this bucket (an IP or a username) has had too many tries in the last 15 minutes; otherwise counts this one. */
export async function throttled(bucket: string, max = 10) {
  await db().prepare('DELETE FROM admin_attempts WHERE at < ?').bind(now() - 900).run();
  const n = await db().prepare('SELECT COUNT(*) AS n FROM admin_attempts WHERE bucket=?').bind(bucket).first<number>('n');
  if ((n ?? 0) >= max) return true;
  await db().prepare('INSERT INTO admin_attempts (bucket, at) VALUES (?, ?)').bind(bucket, now()).run();
  return false;
}
export const clearAttempts = (bucket: string) => db().prepare('DELETE FROM admin_attempts WHERE bucket=?').bind(bucket).run();
export const clientIp = (r: Request) => r.headers.get('CF-Connecting-IP') || 'local';

export async function login(ctx: Pick<APIContext, 'cookies' | 'url'>, userId: number) {
  const token = randomToken();
  await db().batch([
    db().prepare('DELETE FROM admin_sessions WHERE expires < ?').bind(now()),
    db().prepare('INSERT INTO admin_sessions (token_hash, user_id, expires) VALUES (?, ?, ?)').bind(await sha256(token), userId, now() + DAYS * 86400),
  ]);
  ctx.cookies.set(COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', secure: ctx.url.protocol === 'https:', maxAge: DAYS * 86400 });
}
export async function logout(ctx: Pick<APIContext, 'cookies'>) {
  const token = ctx.cookies.get(COOKIE)?.value;
  if (token) await db().prepare('DELETE FROM admin_sessions WHERE token_hash=?').bind(await sha256(token)).run();
  ctx.cookies.delete(COOKIE, { path: '/' });
}
export async function userFromRequest(ctx: Pick<APIContext, 'cookies'>) {
  const token = ctx.cookies.get(COOKIE)?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  return db().prepare('SELECT u.id, u.username, u.email FROM admin_sessions s JOIN admin_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires > ?').bind(await sha256(token), now()).first<{ id: number; username: string; email: string }>();
}
export const userCount = async () => (await db().prepare('SELECT COUNT(*) AS n FROM admin_users').first<number>('n')) ?? 0;
/** A valid-looking hash, so an unknown username takes as long to refuse as a wrong password. */
export const DUMMY_HASH = `pbkdf2-sha256$${ITERATIONS}$${'00'.repeat(16)}$${'00'.repeat(32)}`;
