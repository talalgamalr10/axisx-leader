// تخزين غرفة التفكير ووضع العرض
import { NextRequest, NextResponse } from 'next/server';
import { getKV, setKV } from '@/lib/db';

const ALLOWED = ['prep', 'present'];
const ok = (k: string) => ALLOWED.includes(k) || /^map:[0-9a-f-]{36}$/.test(k);

export async function GET(req: NextRequest) {
  const key = req.nextUrl.searchParams.get('key') ?? '';
  if (!ok(key)) return new NextResponse('no', { status: 400 });
  return NextResponse.json(await getKV(key, null));
}

export async function POST(req: NextRequest) {
  const key = req.nextUrl.searchParams.get('key') ?? '';
  if (!ok(key)) return new NextResponse('no', { status: 400 });
  await setKV(key, await req.json());
  return NextResponse.json({ ok: true });
}
