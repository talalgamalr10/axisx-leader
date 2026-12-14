import { configured, getKV } from '@/lib/db';
import Setup from '@/components/Setup';
import Chat from '@/components/Chat';

export const dynamic = 'force-dynamic';

export default async function ChatPage() {
  if (!configured()) return <Setup />;
  const log = await getKV<any[]>('chat', []);
  return <main className="wrap" style={{ maxWidth: 820 }}><Chat initial={log} /></main>;
}
