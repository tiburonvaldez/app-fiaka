import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import { Share } from 'react-native';

type ExportRow = {
  fecha: string;
  tipo: string;
  monto: number;
  moneda: string;
  descripcion: string | null;
  categories: { nombre: string } | null;
  es_recurrente?: boolean;
  es_compartida?: boolean;
};

function escapeCSV(value: string | null | undefined): string {
  if (value == null) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCSV(rows: ExportRow[]): string {
  const headers = ['Fecha', 'Tipo', 'Monto', 'Moneda', 'Descripción', 'Categoría', 'Recurrente', 'Compartido'];
  const lines = [headers.join(',')];

  for (const row of rows) {
    lines.push([
      escapeCSV(row.fecha),
      escapeCSV(row.tipo),
      row.monto.toFixed(2),
      escapeCSV(row.moneda),
      escapeCSV(row.descripcion),
      escapeCSV(row.categories?.nombre),
      row.es_recurrente ? 'Sí' : 'No',
      row.es_compartida ? 'Sí' : 'No',
    ].join(','));
  }

  return lines.join('\n');
}

export const ExportService = {
  async shareCSV(rows: ExportRow[], filename: string): Promise<void> {
    const csv = toCSV(rows);

    if (Platform.OS === 'web') {
      // Web: crear blob y descargar
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const fileUri = `${FileSystem.cacheDirectory}${filename}`;
    await FileSystem.writeAsStringAsync(fileUri, csv, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    await Share.share(
      Platform.OS === 'ios'
        ? { url: fileUri, title: filename }
        : { message: csv, title: filename }
    );
  },
};
