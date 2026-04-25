import type { Currency } from './user';

export type TransactionType = 'ingreso' | 'egreso';
export type SyncStatus = 'synced' | 'pending' | 'conflict';
export type RecurrenciaFrecuencia = 'mensual' | 'anual';

export type RecurrenciaConfig = {
  frecuencia: RecurrenciaFrecuencia;
  dia_del_mes: number;
};

export type Transaction = {
  id: string;
  user_id: string;
  household_id: string | null;
  tipo: TransactionType;
  monto: number;
  moneda: Currency;
  categoria_id: string;
  payment_method_id: string | null;
  descripcion: string | null;
  nota: string | null;
  tipo_producto: string | null;
  fecha: string;
  es_recurrente: boolean;
  recurrencia_config: RecurrenciaConfig | null;
  es_compartida: boolean;
  estado_sync: SyncStatus;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type TransactionSplit = {
  id: string;
  transaction_id: string;
  user_id: string;
  monto: number;
  porcentaje: number;
  pagado: boolean;
  fecha_pago: string | null;
};

export type AttachmentType = 'imagen' | 'pdf';

export type OcrResultado = {
  monto_detectado: number | null;
  texto: string;
  confianza: number;
  fecha_detectada: string | null;
  establecimiento: string | null;
};

export type Attachment = {
  id: string;
  transaction_id: string;
  url: string;
  tipo: AttachmentType;
  nombre_archivo: string;
  tamano_bytes: number;
  ocr_resultado: OcrResultado | null;
  created_at: string;
};
