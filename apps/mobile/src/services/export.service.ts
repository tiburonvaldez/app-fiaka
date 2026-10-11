import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
// expo-file-system 19 movió esta API a "legacy". Con el import viejo
// ('expo-file-system') la exportación tiraba error en el celular y no generaba nada.
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as XLSX from 'xlsx-js-style';

export type ExportRow = {
  fecha: string;
  tipo: string;
  monto: number;
  moneda: string;
  descripcion: string | null;
  cuota_numero?: number | null;
  categories: { nombre: string } | null;
  payment_methods?: { nombre: string } | null;
  installment_plans?: { cantidad_cuotas: number } | null;
  es_compartida?: boolean;
};

/** Columnas que el usuario puede elegir (checklist en la pantalla Exportar). */
export type ExportColumn = 'fecha' | 'tipo' | 'monto' | 'moneda' | 'descripcion' | 'categoria' | 'metodo' | 'cuota' | 'hogar';

export const EXPORT_COLUMNS: { key: ExportColumn; label: string; example: string }[] = [
  { key: 'fecha', label: 'Fecha', example: '09/10/2026' },
  { key: 'tipo', label: 'Tipo', example: 'Egreso' },
  { key: 'monto', label: 'Monto', example: '$ 12.500' },
  { key: 'categoria', label: 'Categoría', example: 'Súper' },
  { key: 'descripcion', label: 'Descripción', example: 'Compra semanal' },
  { key: 'metodo', label: 'Método de pago', example: 'Débito' },
  { key: 'cuota', label: 'Cuota', example: '3/12' },
  { key: 'hogar', label: 'Gasto del hogar', example: 'Sí / No' },
  { key: 'moneda', label: 'Moneda', example: 'ARS' },
];

/** PDF para leer y mandar; Excel para hacer cuentas. */
export type ExportFormat = 'pdf' | 'xlsx';

export type ExportMeta = {
  /** "Octubre 2026", "Últimos 3 meses", etc. */
  periodo: string;
  /** "Movimientos", "Ingresos" o "Egresos". */
  titulo: string;
  nombre: string;
};

export type SaveResult = 'saved' | 'cancelled';

// Paleta de Fiaka (modo claro: los archivos se leen/imprimen sobre blanco).
const C = {
  logo: '#147A4A',
  primary: '#1F5B3A',
  cream: '#FAF7F2',
  sand: '#F0EBE2',
  border: '#E8E0D4',
  text: '#1A1A15',
  textSecondary: '#6E6656',
  textTertiary: '#8C8570',
  income: '#1F5B3A',
  expense: '#7A1F1F',
};

const MIME: Record<ExportFormat, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
const UTI: Record<ExportFormat, string> = { pdf: 'com.adobe.pdf', xlsx: 'org.openxmlformats.spreadsheetml.sheet' };

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// ── Formato ────────────────────────────────────────────────────────────────

function formatDate(ymd: string): string {
  const [y, m, d] = ymd.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function today(): string {
  const n = new Date();
  return `${String(n.getDate()).padStart(2, '0')}/${String(n.getMonth() + 1).padStart(2, '0')}/${n.getFullYear()}`;
}

/** $ 12.500,50 — a mano porque Intl en Hermes no siempre trae es-AR. */
function money(n: number): string {
  const abs = Math.abs(n);
  const [int, dec] = abs.toFixed(2).split('.');
  const withDots = int!.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${n < 0 ? '−' : ''}$ ${withDots}${dec === '00' ? '' : ',' + dec}`;
}

function textCell(row: ExportRow, col: ExportColumn): string {
  switch (col) {
    case 'fecha': return formatDate(row.fecha);
    case 'tipo': return row.tipo === 'ingreso' ? 'Ingreso' : 'Egreso';
    case 'monto': return money(Number(row.monto));
    case 'moneda': return row.moneda ?? '';
    case 'descripcion': return row.descripcion ?? '';
    case 'categoria': return row.categories?.nombre ?? '';
    case 'metodo': return row.payment_methods?.nombre ?? '';
    case 'cuota': return row.cuota_numero && row.installment_plans ? `${row.cuota_numero}/${row.installment_plans.cantidad_cuotas}` : '';
    case 'hogar': return row.es_compartida ? 'Sí' : 'No';
  }
}

function orderedColumns(columns: ExportColumn[]) {
  // Siempre en el orden de EXPORT_COLUMNS, no en el orden en que se tildaron.
  return EXPORT_COLUMNS.filter((c) => columns.includes(c.key));
}

function totals(rows: ExportRow[]) {
  let ingresos = 0;
  let egresos = 0;
  for (const r of rows) {
    if (r.tipo === 'ingreso') ingresos += Number(r.monto);
    else egresos += Number(r.monto);
  }
  return { ingresos, egresos, balance: ingresos - egresos };
}

function groupByMonth(rows: ExportRow[]) {
  const groups: { key: string; label: string; rows: ExportRow[] }[] = [];
  for (const r of rows) {
    const key = r.fecha.slice(0, 7);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) {
      const [y, m] = key.split('-');
      g = { key, label: `${MONTHS[Number(m) - 1]} ${y}`, rows: [] };
      groups.push(g);
    }
    g.rows.push(r);
  }
  return groups;
}

// ── PDF ────────────────────────────────────────────────────────────────────

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// El ícono de la app (cuadrado verde con la F crema), dibujado en SVG para no
// depender de cargar imágenes dentro del PDF.
const LOGO_SVG = `<svg width="38" height="38" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
  <rect width="1024" height="1024" rx="220" fill="${C.logo}"/>
  <rect x="409" y="352" width="76" height="320" rx="16" fill="${C.cream}"/>
  <rect x="409" y="352" width="207" height="75" rx="16" fill="${C.cream}"/>
  <rect x="409" y="474" width="150" height="75" rx="16" fill="${C.cream}"/>
</svg>`;

export function buildHTML(rows: ExportRow[], columns: ExportColumn[], meta: ExportMeta): string {
  const cols = orderedColumns(columns);
  const t = totals(rows);
  const groups = groupByMonth(rows);
  const numeric = (k: ExportColumn) => k === 'monto' || k === 'cuota';

  const head = cols.map((c) => `<th class="${numeric(c.key) ? 'num' : ''}">${esc(c.label)}</th>`).join('');

  const sections = groups.map((g) => {
    const gt = totals(g.rows);
    const body = g.rows.map((r) => {
      const cells = cols.map((c) => {
        if (c.key === 'monto') {
          const isIn = r.tipo === 'ingreso';
          return `<td class="num amount ${isIn ? 'in' : 'out'}">${isIn ? '+' : '−'} ${esc(money(Number(r.monto)))}</td>`;
        }
        if (c.key === 'tipo') {
          const isIn = r.tipo === 'ingreso';
          return `<td><span class="tag ${isIn ? 'in' : 'out'}">${isIn ? 'Ingreso' : 'Egreso'}</span></td>`;
        }
        const v = textCell(r, c.key);
        return `<td class="${numeric(c.key) ? 'num' : ''} ${c.key === 'descripcion' ? 'desc' : ''}">${v ? esc(v) : '<span class="muted">—</span>'}</td>`;
      }).join('');
      return `<tr>${cells}</tr>`;
    }).join('');

    return `
    <section class="month">
      <div class="month-head">
        <div>
          <div class="overline">${esc(g.label.toUpperCase())}</div>
          <div class="month-count">${g.rows.length} ${g.rows.length === 1 ? 'movimiento' : 'movimientos'}</div>
        </div>
        <div class="month-total ${gt.balance >= 0 ? 'in' : 'out'}">${esc(money(gt.balance))}</div>
      </div>
      <table>
        <thead><tr>${head}</tr></thead>
        <tbody>${body}</tbody>
      </table>
    </section>`;
  }).join('');

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap">
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 44px 46px 40px; font-family: 'Geist', 'Helvetica Neue', Helvetica, Arial, sans-serif;
         color: ${C.text}; background: #FFFFFF; font-size: 11px; line-height: 1.45; -webkit-print-color-adjust: exact; }
  .brand { display: flex; align-items: center; justify-content: space-between; }
  .brand-left { display: flex; align-items: center; gap: 12px; }
  .wordmark { font-size: 22px; font-weight: 700; letter-spacing: -0.4px; color: ${C.primary}; }
  .brand-right { text-align: right; color: ${C.textSecondary}; font-size: 10px; }
  .hero { margin-top: 30px; padding-bottom: 22px; border-bottom: 0.5px solid ${C.border}; }
  .overline { font-size: 9px; font-weight: 600; letter-spacing: 1.4px; color: ${C.textTertiary}; }
  h1 { margin: 6px 0 4px; font-size: 28px; font-weight: 700; letter-spacing: -0.6px; line-height: 1.1; }
  .sub { color: ${C.textSecondary}; font-size: 12px; }
  .summary { display: flex; margin-top: 22px; background: ${C.cream}; border: 0.5px solid ${C.border}; border-radius: 4px; }
  .stat { flex: 1; padding: 16px 18px; }
  .stat + .stat { border-left: 0.5px solid ${C.border}; }
  .stat-value { margin-top: 6px; font-size: 19px; font-weight: 700; letter-spacing: -0.3px; font-variant-numeric: tabular-nums; }
  .in { color: ${C.income}; }
  .out { color: ${C.expense}; }
  .month { margin-top: 30px; }
  .month-head { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 10px; }
  .month-count { margin-top: 3px; color: ${C.textSecondary}; font-size: 10px; }
  .month-total { font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  th { background: ${C.primary}; color: ${C.cream}; text-align: left; font-size: 8.5px; font-weight: 600;
       letter-spacing: 1.1px; text-transform: uppercase; padding: 9px 10px; }
  th:first-child { border-top-left-radius: 4px; }
  th:last-child { border-top-right-radius: 4px; }
  td { padding: 10px 10px; border-bottom: 0.5px solid ${C.border}; vertical-align: top; }
  tbody tr:nth-child(even) td { background: ${C.cream}; }
  tr { page-break-inside: avoid; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .amount { font-weight: 600; }
  .desc { color: ${C.textSecondary}; }
  .muted { color: ${C.border}; }
  .tag { display: inline-block; padding: 2px 7px; border-radius: 3px; font-size: 9px; font-weight: 600; }
  .tag.in { background: #EBF5F0; }
  .tag.out { background: #F9EDED; }
  footer { margin-top: 36px; padding-top: 14px; border-top: 0.5px solid ${C.border}; display: flex;
           justify-content: space-between; color: ${C.textTertiary}; font-size: 9px; }
</style></head>
<body>
  <div class="brand">
    <div class="brand-left">${LOGO_SVG}<span class="wordmark">Fiaka</span></div>
    <div class="brand-right">${esc(meta.nombre)}<br>Generado el ${today()}</div>
  </div>

  <div class="hero">
    <div class="overline">RESUMEN DE ${esc(meta.titulo.toUpperCase())}</div>
    <h1>${esc(meta.periodo)}</h1>
    <div class="sub">${rows.length} ${rows.length === 1 ? 'movimiento' : 'movimientos'}</div>
    <div class="summary">
      <div class="stat"><div class="overline">INGRESOS</div><div class="stat-value in">${esc(money(t.ingresos))}</div></div>
      <div class="stat"><div class="overline">EGRESOS</div><div class="stat-value out">${esc(money(t.egresos))}</div></div>
      <div class="stat"><div class="overline">BALANCE</div><div class="stat-value ${t.balance >= 0 ? 'in' : 'out'}">${esc(money(t.balance))}</div></div>
    </div>
  </div>

  ${sections}

  <footer><span>Fiaka · tus finanzas, en orden</span><span>${today()}</span></footer>
</body></html>`;
}

// ── Excel ──────────────────────────────────────────────────────────────────

type Style = Record<string, unknown>;
type Cell = { v: string | number; t: 's' | 'n'; s?: Style; z?: string };

const COL_WIDTH: Record<ExportColumn, number> = {
  fecha: 13, tipo: 11, monto: 16, categoria: 20, descripcion: 34, metodo: 18, cuota: 9, hogar: 15, moneda: 9,
};
const MONEY_FMT = '"$" #,##0.00';
const hair = { style: 'thin', color: { rgb: C.border.slice(1) } };
const rgb = (hex: string) => ({ rgb: hex.slice(1) });

function buildXLSXBase64(rows: ExportRow[], columns: ExportColumn[], meta: ExportMeta): string {
  const cols = orderedColumns(columns);
  const t = totals(rows);
  const width = Math.max(cols.length, 3);
  const font = (o: Style = {}) => ({ name: 'Calibri', sz: 11, color: rgb(C.text), ...o });
  const blank = (): Cell => ({ v: '', t: 's' });
  const pad = (cells: Cell[], fill?: Style) => {
    while (cells.length < width) cells.push({ v: '', t: 's', s: fill });
    return cells;
  };

  const aoa: Cell[][] = [];
  // Encabezado de marca
  aoa.push(pad([{ v: 'Fiaka', t: 's', s: { font: font({ sz: 20, bold: true, color: rgb(C.logo) }) } }]));
  aoa.push(pad([{ v: `Resumen de ${meta.titulo.toLowerCase()} · ${meta.periodo}`, t: 's', s: { font: font({ sz: 13, bold: true }) } }]));
  aoa.push(pad([{ v: `${meta.nombre} · Generado el ${today()} · ${rows.length} movimientos`, t: 's', s: { font: font({ sz: 10, color: rgb(C.textSecondary) }) } }]));
  aoa.push(pad([blank()]));

  // Totales
  const statFill = { fill: { fgColor: rgb(C.cream) } };
  const label = (v: string): Cell => ({ v, t: 's', s: { ...statFill, font: font({ sz: 9, bold: true, color: rgb(C.textTertiary) }), alignment: { vertical: 'bottom' } } });
  const stat = (v: number, color: string): Cell => ({ v, t: 'n', z: MONEY_FMT, s: { ...statFill, numFmt: MONEY_FMT, font: font({ sz: 14, bold: true, color: rgb(color) }), alignment: { horizontal: 'left' } } });
  aoa.push(pad([label('INGRESOS'), label('EGRESOS'), label('BALANCE')], statFill));
  aoa.push(pad([stat(t.ingresos, C.income), stat(t.egresos, C.expense), stat(t.balance, t.balance >= 0 ? C.income : C.expense)], statFill));
  aoa.push(pad([blank()]));

  // Tabla
  const headerRow = aoa.length;
  aoa.push(cols.map((c) => ({
    v: c.label.toUpperCase(),
    t: 's',
    s: {
      font: font({ sz: 10, bold: true, color: rgb(C.cream) }),
      fill: { fgColor: rgb(C.primary) },
      alignment: { vertical: 'center', horizontal: c.key === 'monto' ? 'right' : 'left', indent: 1 },
    },
  })));

  rows.forEach((r, i) => {
    const fill = i % 2 === 1 ? { fill: { fgColor: rgb(C.cream) } } : {};
    const base = (o: Style = {}): Style => ({ ...fill, border: { bottom: hair }, alignment: { vertical: 'center', indent: 1 }, font: font(), ...o });
    aoa.push(cols.map((c): Cell => {
      if (c.key === 'monto') {
        const isIn = r.tipo === 'ingreso';
        return { v: Number(r.monto), t: 'n', z: MONEY_FMT, s: base({ numFmt: MONEY_FMT, font: font({ bold: true, color: rgb(isIn ? C.income : C.expense) }), alignment: { vertical: 'center', horizontal: 'right', indent: 1 } }) };
      }
      if (c.key === 'tipo') {
        const isIn = r.tipo === 'ingreso';
        return { v: isIn ? 'Ingreso' : 'Egreso', t: 's', s: base({ font: font({ color: rgb(isIn ? C.income : C.expense) }) }) };
      }
      return { v: textCell(r, c.key), t: 's', s: base(c.key === 'descripcion' ? { font: font({ color: rgb(C.textSecondary) }) } : {}) };
    }));
  });

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = Array.from({ length: width }, (_, i) => ({ wch: Math.max(cols[i] ? COL_WIDTH[cols[i]!.key] : 0, i < 3 ? 16 : 0) }));
  ws['!rows'] = aoa.map((_, i) => ({ hpt: i === 0 ? 30 : i === 5 ? 24 : i >= headerRow ? 22 : 18 }));
  ws['!merges'] = [0, 1, 2].map((r) => ({ s: { r, c: 0 }, e: { r, c: width - 1 } }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Movimientos');
  return XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }) as string;
}

// ── Guardar / enviar ───────────────────────────────────────────────────────

// v2: ahora se guarda la subcarpeta "Fiaka", no la carpeta elegida.
const DIR_KEY = 'fiaka_export_dir_v2';
const FOLDER_NAME = 'Fiaka';

/**
 * Android no deja escribir en Descargas sin permiso: la primera vez el usuario
 * autoriza Descargas (el selector ya arranca ahí) y adentro Fiaka crea —o
 * reutiliza— su propia carpeta "Fiaka". Las siguientes veces se guarda directo.
 */
async function pickDirectory(): Promise<string | null> {
  const SAF = FileSystem.StorageAccessFramework;
  const perm = await SAF.requestDirectoryPermissionsAsync(SAF.getUriForDirectoryInRoot('Download'));
  if (!perm.granted) return null;

  let folder = perm.directoryUri;
  // Si el usuario ya eligió una carpeta llamada Fiaka, no anidar otra adentro.
  if (!decodeURIComponent(folder).endsWith(`/${FOLDER_NAME}`)) {
    const entries = await SAF.readDirectoryAsync(folder).catch(() => [] as string[]);
    const existing = entries.find((uri) => decodeURIComponent(uri).endsWith(`/${FOLDER_NAME}`));
    folder = existing ?? (await SAF.makeDirectoryAsync(folder, FOLDER_NAME));
  }
  await AsyncStorage.setItem(DIR_KEY, folder).catch(() => {});
  return folder;
}

export const ExportService = {
  /** Arma el archivo en la caché del celular y devuelve su ruta. */
  async build(rows: ExportRow[], columns: ExportColumn[], format: ExportFormat, filename: string, meta: ExportMeta): Promise<string> {
    const target = `${FileSystem.cacheDirectory}${filename}`;
    if (format === 'pdf') {
      const { uri } = await Print.printToFileAsync({ html: buildHTML(rows, columns, meta), width: 595, height: 842 });
      await FileSystem.deleteAsync(target, { idempotent: true });
      await FileSystem.moveAsync({ from: uri, to: target });
    } else {
      await FileSystem.writeAsStringAsync(target, buildXLSXBase64(rows, columns, meta), { encoding: FileSystem.EncodingType.Base64 });
    }
    return target;
  },

  /** Hoja de compartir del sistema: WhatsApp, Gmail, Drive, etc. */
  async share(uri: string, format: ExportFormat): Promise<void> {
    await Sharing.shareAsync(uri, { mimeType: MIME[format], UTI: UTI[format], dialogTitle: 'Enviar movimientos' });
  },

  /**
   * Guardado rápido. En Android la primera vez se elige la carpeta (arranca en
   * Descargas) y después se guarda ahí directo, sin preguntar. En iOS no hay
   * carpetas sueltas: se abre la hoja del sistema con "Guardar en Archivos".
   */
  async save(uri: string, format: ExportFormat, filename: string): Promise<SaveResult> {
    if (Platform.OS !== 'android') {
      await this.share(uri, format);
      return 'saved';
    }
    const SAF = FileSystem.StorageAccessFramework;
    const data = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    const name = filename.replace(/\.(pdf|xlsx)$/, '');

    let dir = await AsyncStorage.getItem(DIR_KEY).catch(() => null);
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!dir) dir = await pickDirectory();
      if (!dir) return 'cancelled';
      try {
        const dest = await SAF.createFileAsync(dir, name, MIME[format]);
        await FileSystem.writeAsStringAsync(dest, data, { encoding: FileSystem.EncodingType.Base64 });
        return 'saved';
      } catch {
        // La carpeta guardada ya no se puede usar (se borró o se revocó el permiso): pedir otra.
        await AsyncStorage.removeItem(DIR_KEY).catch(() => {});
        dir = null;
      }
    }
    throw new Error('No se pudo guardar el archivo');
  },

  /** Web: descarga directa (Excel) o diálogo de impresión (PDF). */
  async exportWeb(rows: ExportRow[], columns: ExportColumn[], format: ExportFormat, filename: string, meta: ExportMeta): Promise<void> {
    if (format === 'pdf') {
      await Print.printAsync({ html: buildHTML(rows, columns, meta) });
      return;
    }
    const a = document.createElement('a');
    a.href = `data:${MIME.xlsx};base64,${buildXLSXBase64(rows, columns, meta)}`;
    a.download = filename;
    a.click();
  },
};
