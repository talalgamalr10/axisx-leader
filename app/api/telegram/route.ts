import { NextRequest, NextResponse } from 'next/server';
import { send, tg, fileBlob } from '@/lib/telegram';
import { capture, confirmDraft, reviseDraft, cancelDraft, previewText, Preview } from '@/lib/capture';
import { transcribe } from '@/lib/groq';
import { morningBrief } from '@/lib/brief';
import { radar } from '@/lib/engines';
import { getKV, setKV, db } from '@/lib/db';

const draftButtons = (id: string) => [[{ text: '✓ سجّل', data: `ok:${id}` }, { text: '✎ صحّح', data: `fix:${id}` }, { text: '✕ إلغاء', data: `no:${id}` }]];
async function sendPreview(p: Preview) {
  const body = previewText(p);
  if (p.answers.length) await send(p.answers.join('\n\n'));
  if (body) await send(body, p.id ? draftButtons(p.id) : undefined);
}

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  if (req.headers.get('x-telegram-bot-api-secret-token') !== process.env.TELEGRAM_WEBHOOK_SECRET) return new NextResponse('no', { status: 401 });
  const u = await req.json();
  const owner = process.env.TELEGRAM_OWNER_ID;

  // الأزرار
  if (u.callback_query) {
    const q = u.callback_query;
    if (String(q.from.id) !== owner) return NextResponse.json({ ok: true });
    const [a, b, c] = String(q.data).split(':');
    let msg = 'تمام';
    if (a === 'ok') { const r = await confirmDraft(b); msg = 'اتسجل'; await send(r.lines.map(l => `✓ ${l}`).join('\n')); }
    if (a === 'no') { msg = await cancelDraft(b); await send(msg); }
    if (a === 'fix') { await setKV('awaiting_fix', b); msg = 'ابعت التصحيح'; await send('قولي الصح إيه، وهفهمها تاني (وهفتكر التصحيح ده بعد كده)'); }
    if (a === 'fb') { await db().from('feedback').insert({ kind: b, useful: c === '1' }); msg = c === '1' ? 'هطلّعلك زيه أكتر' : 'هقلل من النوع ده'; }
    await tg('answerCallbackQuery', { callback_query_id: q.id, text: msg });
    return NextResponse.json({ ok: true });
  }

  const m = u.message;
  if (!m) return NextResponse.json({ ok: true });
  const from = String(m.from?.id ?? '');
  if (!owner) { await send(`رقمك في تليجرام: ${from}\nحطه في TELEGRAM_OWNER_ID في إعدادات Vercel.`, undefined, m.chat.id); return NextResponse.json({ ok: true }); }
  if (from !== owner) return NextResponse.json({ ok: true }); // البوت ليك إنت بس

  try {
    let text: string = m.text ?? m.caption ?? '';
    if (m.voice || m.audio) {
      const f = await fileBlob((m.voice ?? m.audio).file_id);
      text = await transcribe(f.blob, f.name);
      await send(`سمعت: ${text}`);
    }
    if (!text.trim()) return NextResponse.json({ ok: true });

    if (text.startsWith('/start')) { await send('أهلًا يا طلال. ابعتلي أي حاجة في دماغك: ملاحظة، فكرة، مهمة، أو سؤال.\n/today ملخص النهارده\n/follow مين محتاجك'); return NextResponse.json({ ok: true }); }
    if (text.startsWith('/today')) { const b = await morningBrief(); await send(b.text, b.buttons); return NextResponse.json({ ok: true }); }
    if (text.startsWith('/follow')) {
      const { states } = await radar();
      const list = states.filter(s => s.status !== 'ok').map(s => `${s.status === 'need' ? '!' : '+'} ${s.name}: ${s.reasons[0]}`);
      await send(list.length ? list.join('\n') : 'كله ماشي كويس'); return NextResponse.json({ ok: true });
    }

    // لو مستني تصحيح، الرسالة دي تصحيح للمسودة
    const fixing = await getKV<string>('awaiting_fix', '');
    if (fixing) {
      await db().from('kv').delete().eq('key', 'awaiting_fix');
      const p = await reviseDraft(fixing, text);
      if (p) { await sendPreview(p); return NextResponse.json({ ok: true }); }
    }
    await sendPreview(await capture(text, 'telegram'));
  } catch (e: any) {
    await send('حصلت مشكلة: ' + e.message);
  }
  return NextResponse.json({ ok: true });
}
