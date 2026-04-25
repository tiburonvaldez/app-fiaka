export type PaymentMethodType =
  | 'efectivo'
  | 'transferencia'
  | 'debito'
  | 'credito'
  | 'billetera_virtual'
  | 'otro';

export type PaymentMethod = {
  id: string;
  nombre: string;
  tipo: PaymentMethodType;
  user_id: string;
  created_at: string;
};
