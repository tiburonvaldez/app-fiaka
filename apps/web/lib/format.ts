import { parseYMD } from '@fiaka/shared';

const NUM = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });

/** "$ 19.750" (sin centavos, como en la maqueta). */
export function money(n: number, signed = false): string {
  const s = `$ ${NUM.format(Math.abs(Math.round(n)))}`;
  if (n < 0) return `−${s}`;
  return signed && n > 0 ? `+${s}` : s;
}

export function plain(n: number): string {
  return NUM.format(Math.round(n));
}

export function shortDate(iso: string): string {
  return parseYMD(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }).replace('.', '');
}

export function longToday(): string {
  const s = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function pct(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}
