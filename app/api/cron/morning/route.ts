import { getKV } from '@/lib/db';
import { NextRequest, NextResponse } from 'next/server';
import { morningBrief } from '@/lib/brief';
import { send } from '@/lib/telegram';
import { db } from '@/lib/db';
import { todayISO, addDays } from '@/lib/dates';

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  if (req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return new NextResponse('no', { status: 401 });
  const b = await morningBrief();
  const { getBreaks, activeBreak } = await import('@/lib/breaks');
  if ((await getKV<any>('settings', {})).morningOn !== false && !activeBreak(await getBreaks())) await send(b.text, b.buttons);
  // إحياء الأفكار: كل فكرة بترجع على فترات متباعدة 3، 7، 14، 30 يوم
  const today = todayISO();
  const { data } = await db().from('ideas').select('id,resurface_step,next_resurface').lte('next_resurface', today).in('status', ['new', 'growing']);
  const steps = [3, 7, 14, 30, 60];
  for (const i of data ?? []) {
    const s = Math.min((i.resurface_step ?? 0) + 1, steps.length - 1);
    await db().from('ideas').update({ resurface_step: s, next_resurface: addDays(today, steps[s]) }).eq('id', i.id);
  }
  return NextResponse.json({ ok: true });
}
