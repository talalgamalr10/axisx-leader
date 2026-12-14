'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

const ALL = [
  ['/', 'النهارده', '🏠'], ['/chat', 'كلّمه', '💬'], ['/follow', 'المتابعة', '👁'], ['/members', 'الأعضاء', '👥'], ['/projects', 'المشاريع', '📋'],
  ['/ideas', 'الأفكار', '💡'], ['/notes', 'الملاحظات', '📝'], ['/meeting', 'الاجتماع', '🎯'], ['/present', 'العرض', '📺'],
  ['/team', 'الفريق', '🧭'], ['/vault', 'الخزنة', '🔒'], ['/guide', 'الإرشاد', '📖'], ['/settings', 'الإعدادات', '⚙️'],
];
const MAIN = ['/', '/chat', '/follow', '/members'];
const on = (path: string, href: string) => (href === '/' ? path === '/' : path.startsWith(href));

export default function Nav() {
  const path = usePathname();
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [path]);
  const inMore = !MAIN.some(h => on(path, h));
  return (
    <>
      <nav className="dnav">
        {ALL.map(([href, label]) => <Link key={href} href={href} className={on(path, href) ? 'on' : ''}>{label}</Link>)}
      </nav>
      <div className="bnav">
        {ALL.filter(([h]) => MAIN.includes(h)).map(([href, label, ic]) => (
          <Link key={href} href={href} className={on(path, href) ? 'on' : ''}><span>{ic}</span>{label}</Link>
        ))}
        <button className={`${more || inMore ? 'on' : ''}`} onClick={() => setMore(m => !m)}><span>☰</span>المزيد</button>
      </div>
      {more && (
        <div className="more" onClick={() => setMore(false)}>
          <div className="grid" onClick={e => e.stopPropagation()}>
            {ALL.filter(([h]) => !MAIN.includes(h)).map(([href, label, ic]) => (
              <Link key={href} href={href} className={on(path, href) ? 'on' : ''}><span>{ic}</span>{label}</Link>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
