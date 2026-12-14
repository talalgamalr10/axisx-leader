'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  ['/', 'النهارده'], ['/chat', 'كلّمه'], ['/follow', 'المتابعة'], ['/members', 'الأعضاء'], ['/projects', 'المشاريع'],
  ['/ideas', 'الأفكار'], ['/notes', 'الملاحظات'], ['/meeting', 'الاجتماع'], ['/present', 'العرض'],
  ['/team', 'الفريق'], ['/vault', 'الخزنة'], ['/guide', 'الإرشاد'], ['/settings', 'الإعدادات'],
];

export default function Nav() {
  const path = usePathname();
  return (
    <nav>
      {LINKS.map(([href, label]) => (
        <Link key={href} href={href} className={(href === '/' ? path === '/' : path.startsWith(href)) ? 'on' : ''}>{label}</Link>
      ))}
    </nav>
  );
}
