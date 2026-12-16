// بداية الحساب + إجازات الفريق كله (امتحانات مثلًا): في الإجازة مفيش غياب ولا سكوت ولا تأخير ولا ملخص صبح
import { getKV } from './db';
import { addDays, todayISO } from './dates';

export type Break = { id: string; from: string; to: string; label: string };
export const getBreaks = () => getKV<Break[]>('breaks', []);
export const inBreak = (d: string, bs: Break[]) => bs.some(b => d >= b.from && d <= b.to);
export const activeBreak = (bs: Break[], d = todayISO()) => bs.find(b => d >= b.from && d <= b.to);
// عدد أيام الإجازة بين تاريخين (شامل)
export function breakDays(a: string, b: string, bs: Break[]) {
  if (a > b) return 0;
  let n = 0;
  for (const x of bs) { const f = x.from > a ? x.from : a, t = x.to < b ? x.to : b; if (f <= t) n += Math.round((Date.parse(t) - Date.parse(f)) / 86400000) + 1; }
  return n;
}
export const startDate = async () => (await getKV<any>('settings', {})).startDate as string | undefined;
export const clampSince = (since: string, start?: string) => (start && start > since ? start : since);
export { addDays };
