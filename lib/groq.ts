// العقل: Groq (مجاني). الموديل بيتغير من GROQ_MODEL
import { getKV } from './db';
const BASE = 'https://api.groq.com/openai/v1';

export const aiReady = () => Boolean(process.env.GROQ_API_KEY);

export type Msg = { role: 'user' | 'assistant'; content: string };
export async function chat(system: string, user: string, json = false, history: Msg[] = []): Promise<string> {
  if (!aiReady()) throw new Error('GROQ_API_KEY مش موجود');
  const cfg = await getKV<any>('settings', {}).catch(() => ({}));
  const model = cfg.model || process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
  const temperature = typeof cfg.temperature === 'number' ? cfg.temperature : 0.2;
  const call = (strict: boolean, m = model) => fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: m,
      temperature,
      messages: [{ role: 'system', content: system + (json && !strict ? '\nرجّع JSON صالح فقط، من غير أي كلام برّاه.' : '') }, ...history, { role: 'user', content: user }],
      ...(json && strict ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  let res = await call(true);
  // لو الوضع الصارم فشل في توليد JSON (400)، نجرب من غيره ونقرا الرد بنفسنا
  if (res.status === 400 && json) res = await call(false);
  // الحد المجاني: استنى ثانيتين وجرب تاني، وبعدين موديل أصغر بحد أعلى
  if (res.status === 429) { await new Promise(r => setTimeout(r, 2500)); res = await call(json, model); }
  for (const fb of ['openai/gpt-oss-20b', 'llama-3.3-70b-versatile']) if (res.status === 429 && fb !== model) res = await call(json, fb);
  if (res.status === 429) throw new Error('وصلت للحد المجاني لـ Groq لدقيقة أو يوم. جرّب بعد شوية.');
  if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 160)}`);
  const j = await res.json();
  return j.choices?.[0]?.message?.content ?? '';
}

export function parseJSON(text: string) {
  try { return JSON.parse(text); } catch {}
  const m = text.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch {} }
  return null;
}

export async function transcribe(audio: Blob, filename = 'voice.ogg'): Promise<string> {
  const form = new FormData();
  form.append('file', audio, filename);
  form.append('model', 'whisper-large-v3');
  form.append('language', 'ar');
  const res = await fetch(`${BASE}/audio/transcriptions`, { method: 'POST', headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` }, body: form });
  if (!res.ok) throw new Error(`Whisper ${res.status}`);
  return (await res.json()).text ?? '';
}
