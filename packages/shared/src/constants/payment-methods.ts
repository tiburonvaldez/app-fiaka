import type { PaymentMethodType } from '../types';

export const DEFAULT_PAYMENT_METHODS: Array<{ nombre: string; tipo: PaymentMethodType }> = [
  { nombre: 'Efectivo', tipo: 'efectivo' },
  { nombre: 'Transferencia', tipo: 'transferencia' },
  { nombre: 'Tarjeta débito', tipo: 'debito' },
  { nombre: 'Tarjeta crédito', tipo: 'credito' },
  { nombre: 'Billetera virtual', tipo: 'billetera_virtual' },
];
