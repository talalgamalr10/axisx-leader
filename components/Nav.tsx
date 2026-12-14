'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ALL = [
  ['/', 'النهارده', '◉'], ['/brain', 'مخي', '✦'], ['/members', 'الفريق', '◎'], ['/projects', 'المشاريع', '▤'],
  ['/meeting', 'الاجتماع', '◈'],
];
const on = (path: string, href: string) => (href === '/' ? path === '/' : path.startsWith(href));

export default function Nav() {
  const path = usePathname();
  return (
    <>
      <nav className="dnav">
        {ALL.map(([href, label]) => <Link key={href} href={href} className={on(path, href) ? 'on' : ''}>{label}</Link>)}
      </nav>
      <Link href="/settings" className={`gear ${on(path, '/settings') ? 'on' : ''}`} aria-label="الإعدادات" title="الإعدادات">⚙</Link>
      <div className="bnav">
        {ALL.map(([href, label, ic]) => (
          <Link key={href} href={href} className={on(path, href) ? 'on' : ''}><span>{ic}</span>{label}</Link>
        ))}
      </div>
    </>
  );
}
