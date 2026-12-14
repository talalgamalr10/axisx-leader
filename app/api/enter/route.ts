// دخول بلينك من البوت: لمرة واحدة وبينتهي بعد 10 دقايق
import { NextRequest, NextResponse } from 'next/server';
import { getKV, db } from '@/lib/db';
import { makeToken } from '@/lib/session';

export async function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get('t') ?? '';
  const home = new URL('/', req.url), login = new URL('/login', req.url);
  if (!/^[a-z0-9]{10,40}$/.test(t)) return NextResponse.redirect(login);
  const v = await getKV<{ exp: number } | null>(`login:${t}`, null);
  await db().from('kv').delete().eq('key', `login:${t}`);
  if (!v || v.exp < Date.now()) return NextResponse.redirect(login);
  const res = NextResponse.redirect(home);
  res.cookies.set('ax_session', await makeToken('app'), { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 90 * 86400, path: '/' });
  return res;
}
