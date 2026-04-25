import type { Currency } from './user';

export type PagoHistorial = {
  monto: number;
  fecha: string;
  nota: string | null;
};

export type Debt = {
  id: string;
  household_id: string;
  deudor_user_id: string;
  acreedor_user_id: string;
  monto: number;
  moneda: Currency;
  transaction_id: string | null;
  pagada: boolean;
  fecha_pago: string | null;
  historial_pagos: PagoHistorial[];
  created_at: string;
};
