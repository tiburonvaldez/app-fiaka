import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

import type { Database } from '@fiaka/database';

async function getMetrics() {
  const cookieStore = await cookies();
  const supabase = createServerClient<Database>(
    process.env['SUPABASE_URL']!,
    process.env['SUPABASE_SERVICE_KEY']!,
    { cookies: { getAll: () => cookieStore.getAll() } }
  );

  const [
    { count: totalUsers },
    { count: totalHouseholds },
    { count: todayTransactions },
  ] = await Promise.all([
    supabase.from('users').select('*', { count: 'exact', head: true }),
    supabase.from('households').select('*', { count: 'exact', head: true }),
    supabase
      .from('transactions')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', new Date().toISOString().split('T')[0] + 'T00:00:00'),
  ]);

  return {
    totalUsers: totalUsers ?? 0,
    totalHouseholds: totalHouseholds ?? 0,
    todayTransactions: todayTransactions ?? 0,
  };
}

export default async function DashboardPage() {
  const metrics = await getMetrics();

  const cards = [
    { label: 'Usuarios totales', value: metrics.totalUsers, emoji: '👥', color: '#2563EB' },
    { label: 'Hogares activos', value: metrics.totalHouseholds, emoji: '🏠', color: '#4CAF50' },
    { label: 'Transacciones hoy', value: metrics.todayTransactions, emoji: '💳', color: '#F59E0B' },
  ];

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <nav style={{
        width: 240,
        backgroundColor: '#1E293B',
        color: '#F8FAFC',
        padding: '24px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}>
        <div style={{ fontSize: 24, fontWeight: 800, color: '#3B82F6', marginBottom: 24 }}>
          Fiaka Admin
        </div>
        {[
          { href: '/dashboard', label: '📊 Dashboard' },
          { href: '/users', label: '👥 Usuarios' },
          { href: '/households', label: '🏠 Hogares' },
          { href: '/logs', label: '📋 Actividad' },
        ].map((item) => (
          <a
            key={item.href}
            href={item.href}
            style={{
              color: '#94A3B8',
              textDecoration: 'none',
              padding: '8px 12px',
              borderRadius: 8,
              fontSize: 14,
            }}
          >
            {item.label}
          </a>
        ))}
      </nav>

      <main style={{ flex: 1, padding: 32 }}>
        <h1 style={{ margin: '0 0 24px', fontSize: 28, fontWeight: 700, color: '#0F172A' }}>
          Dashboard
        </h1>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 32 }}>
          {cards.map((card) => (
            <div
              key={card.label}
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: 16,
                padding: 24,
                boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
                borderLeft: `4px solid ${card.color}`,
              }}
            >
              <div style={{ fontSize: 32, marginBottom: 8 }}>{card.emoji}</div>
              <div style={{ fontSize: 36, fontWeight: 800, color: card.color }}>{card.value}</div>
              <div style={{ fontSize: 14, color: '#64748B', marginTop: 4 }}>{card.label}</div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
