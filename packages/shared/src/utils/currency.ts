import type { Currency } from '../types';

const LOCALE_MAP: Record<Currency, string> = {
  ARS: 'es-AR',
  USD: 'en-US',
  BRL: 'pt-BR',
  CLP: 'es-CL',
  COP: 'es-CO',
  UYU: 'es-UY',
  PEN: 'es-PE',
  GBP: 'en-GB',
};

const CURRENCY_CODE_MAP: Record<Currency, string> = {
  ARS: 'ARS',
  USD: 'USD',
  BRL: 'BRL',
  CLP: 'CLP',
  COP: 'COP',
  UYU: 'UYU',
  PEN: 'PEN',
  GBP: 'GBP',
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
