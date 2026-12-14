import { createClient, SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

export function configured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function db(): SupabaseClient {
  if (!configured()) throw new Error('Supabase مش متظبط: حط SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY');
  if (!client) client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  return client;
}

export async function rows<T = any>(q: PromiseLike<{ data: any; error: any }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

export async function one<T = any>(q: PromiseLike<{ data: any; error: any }>): Promise<T | null> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (Array.isArray(data) ? data[0] : data) ?? null;
}

export async function audit(action: string, detail: any = {}) {
  try { await db().from('audit').insert({ action, detail }); } catch {}
}

export async function getKV<T = any>(key: string, fallback: T): Promise<T> {
  const r = await one<{ value: T }>(db().from('kv').select('value').eq('key', key).maybeSingle());
  return (r?.value ?? fallback) as T;
}

export async function setKV(key: string, value: any) {
  const { error } = await db().from('kv').upsert({ key, value, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}
