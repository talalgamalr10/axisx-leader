// توقيع بسيط للدخول: بيشتغل في الـ middleware وفي السيرفر
const enc = new TextEncoder();

async function hmac(text: string) {
  const secret = process.env.SESSION_SECRET || process.env.APP_PASSWORD || 'dev';
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(text));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function makeToken(scope: 'app' | 'vault') {
  const exp = Date.now() + (scope === 'app' ? 90 : 0.5) * 864e5; // الخزنة 12 ساعة
  return `${exp}.${await hmac(scope + exp)}`;
}

export async function checkToken(scope: 'app' | 'vault', token?: string) {
  if (!token) return false;
  const [exp, sig] = token.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return sig === (await hmac(scope + exp));
}

export function safeEqual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
