import { redirect } from 'next/navigation';

import { Sidebar } from '@/components/Sidebar';
import { getContext } from '@/lib/data';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getContext();
  if (!ctx) redirect('/login');

  return (
    <div className="app">
      <Sidebar name={ctx.user.nombre} household={ctx.household?.nombre ?? null} scope={ctx.scope} />
      <main className="main">
        <div className="view">{children}</div>
      </main>
    </div>
  );
}
