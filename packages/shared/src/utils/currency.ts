import type { Currency } from '../types';

const LOCALE_MAP: Record<Currency, string> = {
  ARS: 'es-AR',
  USD: 'en-US',
  EUR: 'de-DE',
  otro: 'es-AR',
};

const CURRENCY_CODE_MAP: Record<Currency, string> = {
  ARS: 'ARS',
  USD: 'USD',
  EUR: 'EUR',
  otro: 'ARS',
};

export function formatCurrency(amount: number, currency: Currency = 'ARS'): string {
  return new Intl.NumberFormat(LOCALE_MAP[currency], {
    style: 'currency',
    currency: CURRENCY_CODE_MAP[currency],
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatAmount(amount: number): string {
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}
