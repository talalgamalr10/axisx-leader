import { NextRequest, NextResponse } from 'next/server';
import { checkToken } from './lib/session';

const OPEN = ['/login', '/api/telegram', '/api/cron', '/api/enter', '/_next', '/logo.png', '/favicon'];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (OPEN.some(p => pathname.startsWith(p))) return NextResponse.next();
  if (await checkToken('app', req.cookies.get('ax_session')?.value)) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  return NextResponse.redirect(url);
}

export const config = { matcher: ['/((?!_next/static|_next/image).*)'] };
