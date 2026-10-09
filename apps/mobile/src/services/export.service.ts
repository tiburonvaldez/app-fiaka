import { Platform, Share } from 'react-native';
// expo-file-system 19 movió esta API a "legacy". Con el import viejo
// ('expo-file-system') la exportación tiraba error en el celular y no generaba nada.
import * as FileSystem from 'expo-file-system/legacy';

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
  { key: 'monto', label: 'Monto', example: '12500,00' },
  { key: 'categoria', label: 'Categoría', example: 'Súper' },
  { key: 'descripcion', label: 'Descripción', example: 'Compra semanal' },
  { key: 'metodo', label: 'Método de pago', example: 'Débito' },
  { key: 'cuota', label: 'Cuota', example: '3/12' },
  { key: 'hogar', label: 'Gasto del hogar', example: 'Sí / No' },
  { key: 'moneda', label: 'Moneda', example: 'ARS' },
];

/** Resultado para que la pantalla avise qué pasó. */
export type ExportResult = 'saved' | 'shared' | 'cancelled';

// Excel en español usa ";" como separador y coma decimal: con "," todo
// quedaba en una sola columna. El BOM hace que los acentos se vean bien.
const SEP = ';';
const BOM = '﻿';

function escapeCSV(value: string | null | undefined): string {
  if (value == null) return '';
  const str = String(value);
  if (str.includes(SEP) || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatDate(ymd: string): string {
  const [y, m, d] = ymd.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function cell(row: ExportRow, col: ExportColumn): string {
  switch (col) {
    case 'fecha': return formatDate(row.fecha);
    case 'tipo': return row.tipo === 'ingreso' ? 'Ingreso' : 'Egreso';
    case 'monto': return Number(row.monto).toFixed(2).replace('.', ',');
    case 'moneda': return escapeCSV(row.moneda);
    case 'descripcion': return escapeCSV(row.descripcion);
    case 'categoria': return escapeCSV(row.categories?.nombre);
    case 'metodo': return escapeCSV(row.payment_methods?.nombre);
    case 'cuota': return row.cuota_numero && row.installment_plans ? `${row.cuota_numero}/${row.installment_plans.cantidad_cuotas}` : '';
    case 'hogar': return row.es_compartida ? 'Sí' : 'No';
  }
}

function toCSV(rows: ExportRow[], columns: ExportColumn[]): string {
  // Siempre en el orden de EXPORT_COLUMNS, no en el orden en que se tildaron.
  const ordered = EXPORT_COLUMNS.filter((c) => columns.includes(c.key));
  const lines = [ordered.map((c) => c.label).join(SEP)];
  for (const row of rows) lines.push(ordered.map((c) => cell(row, c.key)).join(SEP));
  return BOM + lines.join('\r\n');
}

export const ExportService = {
  /**
   * Genera el CSV con las columnas elegidas y lo entrega como ARCHIVO (antes,
   * en Android, se compartía como texto suelto):
   *  · Android: el usuario elige una carpeta (por ej. Descargas) con el
   *    selector del sistema y el archivo se guarda ahí.
   *  · iOS: hoja de compartir con el archivo.
   *  · Web: descarga directa.
   */
  async exportCSV(rows: ExportRow[], columns: ExportColumn[], filename: string): Promise<ExportResult> {
    const csv = toCSV(rows, columns);

    if (Platform.OS === 'web') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      return 'saved';
    }

    if (Platform.OS === 'android') {
      const SAF = FileSystem.StorageAccessFramework;
      const perm = await SAF.requestDirectoryPermissionsAsync();
      if (!perm.granted) return 'cancelled';
      const uri = await SAF.createFileAsync(perm.directoryUri, filename.replace(/\.csv$/, ''), 'text/csv');
      await FileSystem.writeAsStringAsync(uri, csv, { encoding: FileSystem.EncodingType.UTF8 });
      return 'saved';
    }

    const fileUri = `${FileSystem.cacheDirectory}${filename}`;
    await FileSystem.writeAsStringAsync(fileUri, csv, { encoding: FileSystem.EncodingType.UTF8 });
    await Share.share({ url: fileUri, title: filename });
    return 'shared';
  },
};
