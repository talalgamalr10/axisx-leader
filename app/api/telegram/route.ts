import { NextRequest, NextResponse } from 'next/server';
import { send, tg, fileBlob } from '@/lib/telegram';
import { chatSend, chatSetResult, confirmDraft, reviseDraft, cancelDraft, previewText, Preview } from '@/lib/capture';
import { transcribe } from '@/lib/groq';
import { morningBrief } from '@/lib/brief';
import { radar } from '@/lib/engines';
import { getKV, setKV, db } from '@/lib/db';

async function loginLink() {
  const t = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  await setKV(`login:${t}`, { exp: Date.now() + 10 * 60000 });
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || 'localhost:3000';
  return `https://${host}/api/enter?t=${t}`;
}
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
    if (a === 'ok') { const r = await confirmDraft(b); await chatSetResult(b, r.lines); msg = 'اتسجل'; await send(r.lines.map(l => `✓ ${l}`).join('\n')); }
    if (a === 'no') { msg = await cancelDraft(b); await chatSetResult(b, [msg]); await send(msg); }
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

    if (text.startsWith('/start')) { await send('أهلًا يا طلال. اتكلم معايا عادي: اسأل، أو احكيلي اللي حصل. وقبل ما أسجل أي حاجة هقولك فهمت إيه وإنت توافق.\n\n/today ملخص النهارده\n/follow مين محتاجك\n/link فتح الموقع من غير كلمة سر'); return NextResponse.json({ ok: true }); }
    if (text.startsWith('/link') || text.startsWith('/open')) { await send('افتح الموقع من غير كلمة سر (اللينك صالح 10 دقايق ولمرة واحدة):\n' + (await loginLink())); return NextResponse.json({ ok: true }); }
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
    await tg('sendChatAction', { chat_id: process.env.TELEGRAM_OWNER_ID, action: 'typing' }).catch(() => {});
    const log = await chatSend(text);
    const last = log[log.length - 1];
    if (last.preview && (last.preview.plan.length || last.preview.understood)) {
      if (last.text) await send(last.text);
      await sendPreview(last.preview);
    } else await send(last.text || 'مفهمتش، قولها بشكل تاني؟');
  } catch (e: any) {
    await send('حصلت مشكلة مؤقتة وماسجلتش حاجة: ' + String(e.message).slice(0, 140) + '\nجرّب تبعت الرسالة تاني.');
  }
  return NextResponse.json({ ok: true });
}
