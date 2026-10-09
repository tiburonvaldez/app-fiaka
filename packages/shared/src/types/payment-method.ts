export type PaymentMethodType =
  | 'efectivo'
  | 'transferencia'
  | 'debito'
  | 'credito'
  | 'billetera_virtual'
  | 'otro';

export type CardBrand = 'visa' | 'mastercard' | 'amex' | 'otra';

export type PaymentMethod = {
  id: string;
  nombre: string;
  tipo: PaymentMethodType;
  user_id: string;
  created_at: string;
  /** Plata que había en este método al empezar a usar Fiaka. En tarjetas de crédito, la deuda inicial. */
  saldo_inicial: number;
  /** Los métodos no se borran (arrastraría cuotas y movimientos): se archivan. */
  archivado: boolean;

  // Campos de tarjeta de crédito: solo tienen valor cuando tipo === 'credito'.
  // Nunca se guarda el número de tarjeta (decisión explícita de producto).
  banco: string | null;
  marca: CardBrand | null;
  dia_cierre: number | null;
  dia_vencimiento: number | null;
  limite: number | null;
  alerta_porcentaje: number | null;
  color: string | null;
};
