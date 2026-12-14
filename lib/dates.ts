const TZ = 'Africa/Cairo';
export const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
export const daysBetween = (a: string | Date, b: string | Date = new Date()) =>
  Math.floor((new Date(b).getTime() - new Date(a).getTime()) / 864e5);
export const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
};
export const fmt = (d?: string | null) => {
  if (!d) return '—';
  return new Intl.DateTimeFormat('ar-EG', { timeZone: TZ, day: 'numeric', month: 'short' }).format(new Date(d));
};
export const ago = (d?: string | null) => {
  if (!d) return 'مفيش';
  const n = daysBetween(d);
  if (n <= 0) return 'النهارده';
  if (n === 1) return 'امبارح';
  if (n === 2) return 'من يومين';
  if (n <= 10) return `من ${n} أيام`;
  return `من ${n} يوم`;
};
