import './globals.css';
import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans_Arabic, Michroma } from 'next/font/google';
import { cookies } from 'next/headers';
import Nav from '@/components/Nav';
import Effects from '@/components/Effects';
import QuickCapture from '@/components/QuickCapture';
import { checkToken } from '@/lib/session';

const ar = IBM_Plex_Sans_Arabic({ subsets: ['arabic'], weight: ['300', '400', '500', '700'], variable: '--font-ar' });
const brand = Michroma({ subsets: ['latin'], weight: '400', variable: '--font-brand' });

export const metadata: Metadata = { title: 'AXIS-X · القيادة', icons: { icon: '/logo.png' } };
export const viewport: Viewport = { themeColor: '#000000', width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const logged = await checkToken('app', (await cookies()).get('ax_session')?.value);
  return (
    <html lang="ar" dir="rtl" className={`${ar.variable} ${brand.variable}`}>
      <body>
        {logged && (
          <header className="top">
            <a href="/" className="logo brand">AXIS<span className="x">X</span></a>
            <Nav />
          </header>
        )}
        {children}
        {logged && <><QuickCapture /><Effects /></>}
      </body>
    </html>
  );
}
