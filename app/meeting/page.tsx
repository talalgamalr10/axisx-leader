import { configured, db, rows, getKV } from '@/lib/db';
import { radar } from '@/lib/engines';
import { todayISO } from '@/lib/dates';
import Setup from '@/components/Setup';
import Meeting from '@/components/Meeting';

export const dynamic = 'force-dynamic';

// النقط المقترحة للاجتماع: من الرادار والمشاريع المتعطلة والأفكار اللي رجعت
export default async function MeetingPage() {
  if (!configured()) return <Setup />;
  const [prep, { items }, ideas] = await Promise.all([
    getKV('prep', null),
    radar(),
    rows(db().from('ideas').select('text').eq('status', 'growing').limit(5)),
  ]);
  const suggestions = [
    ...items.filter(i => ['project_stuck', 'bus_factor', 'task_no_owner'].includes(i.kind)).map(i => ({ title: i.title, why: i.why })),
    ...ideas.map(i => ({ title: i.text.slice(0, 80), why: 'فكرة بتكبر في البنك' })),
  ].slice(0, 8);
  return <main className="wrap"><Meeting initial={prep as any} suggestions={suggestions} /></main>;
}
