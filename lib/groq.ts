// العقل: Groq (مجاني). الموديل بيتغير من GROQ_MODEL
const BASE = 'https://api.groq.com/openai/v1';

export const aiReady = () => Boolean(process.env.GROQ_API_KEY);

export type Msg = { role: 'user' | 'assistant'; content: string };
export async function chat(system: string, user: string, json = false, history: Msg[] = []): Promise<string> {
  if (!aiReady()) throw new Error('GROQ_API_KEY مش موجود');
  const res = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
      temperature: 0.2,
      messages: [{ role: 'system', content: system }, ...history, { role: 'user', content: user }],
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 200)}`);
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
