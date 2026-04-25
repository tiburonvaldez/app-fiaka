import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Fiaka Admin',
  description: 'Panel de administración de Fiaka',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', backgroundColor: '#F8FAFC' }}>
        {children}
      </body>
    </html>
  );
}
