import type { Metadata } from 'next';

import './globals.css';

export const metadata: Metadata = {
  title: 'Fiaka',
  description: 'Tus finanzas personales y las de tu hogar, en la web.',
};

// Aplica el tema elegido (Claro / Oscuro) antes de pintar; "Sistema" no guarda nada.
const THEME_SCRIPT = "try{var t=localStorage.getItem('fiaka_theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400..700&display=swap" />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <div className="field" aria-hidden="true" />
        {children}
      </body>
    </html>
  );
}
