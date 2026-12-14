import { radar } from './engines';
import { db, rows } from './db';
import { todayISO } from './dates';

export async function morningBrief() {
  const { items, states, settings } = await radar();
  const today = todayISO();
  const tasksToday = await rows(db().from('tasks').select('title,due').eq('due', today).neq('status', 'done'));
  const need = items.filter(i => i.level === 'need').slice(0, settings.morningTop);
  const ready = items.filter(i => i.level === 'ready').slice(0, 2);
  const lines = ['صباح الخير يا طلال', ''];
  if (need.length) { lines.push('محتاج قرارك النهارده:'); need.forEach((i, n) => lines.push(`${n + 1}. ${i.title}\n   ${i.why}`)); }
  else lines.push('مفيش حاجة مستعجلة النهارده.');
  if (tasksToday.length) { lines.push('', 'مواعيد النهارده:'); tasksToday.forEach(t => lines.push(`• ${t.title}`)); }
  if (ready.length) { lines.push('', 'فرص:'); ready.forEach(i => lines.push(`• ${i.title}`)); }
  const okCount = states.filter(s => s.status === 'ok').length;
  lines.push('', `${okCount} من ${states.length} أعضاء ماشيين كويس.`);
  const buttons = need.map(i => [{ text: `مفيد: ${i.title.slice(0, 20)}`, data: `fb:${i.kind}:1` }, { text: 'مش مفيد', data: `fb:${i.kind}:0` }]);
  return { text: lines.join('\n'), buttons };
}
