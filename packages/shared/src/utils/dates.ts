export function getCurrentMonthRange(): { start: string; end: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);

  return {
    start: formatDate(start),
    end: formatDate(end),
  };
}

export function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function today(): string {
  return formatDate(new Date());
}

/**
 * Parsea una fecha YYYY-MM-DD por componentes en vez de `new Date(string)`,
 * que la interpreta como UTC medianoche y puede mostrar el día anterior en
 * zonas horarias detrás de UTC (ya nos pasó en gráficos: ver CLAUDE.md).
 */
export function parseYMD(dateStr: string): Date {
  const [year, month, day] = dateStr.slice(0, 10).split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1);
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const d = new Date(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + days);
  return formatDate(d);
}

export function isWithinDays(date: string, days: number): boolean {
  const target = new Date(date);
  const now = new Date();
  const diff = (target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
  return diff >= 0 && diff <= days;
}

export function getLast6MonthRanges(): Array<{ label: string; start: string; end: string }> {
  const result = [];
  const now = new Date();

  for (let i = 5; i >= 0; i--) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const start = new Date(date.getFullYear(), date.getMonth(), 1);
    const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);

    result.push({
      label: date.toLocaleString('es-AR', { month: 'short', year: '2-digit' }),
      start: formatDate(start),
      end: formatDate(end),
    });
  }

  return result;
}
