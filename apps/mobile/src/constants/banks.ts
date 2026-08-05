// Bancos y billeteras de Argentina, con el color de marca de cada uno.
// El color de la tarjeta se deriva automáticamente del banco (decisión del usuario);
// como puede haber varias tarjetas del mismo banco, lo que las distingue es el alias.
export type Bank = { id: string; nombre: string; color: string };

export const BANKS: Bank[] = [
  { id: 'santander',    nombre: 'Santander',     color: '#C7211E' },
  { id: 'galicia',      nombre: 'Galicia',       color: '#E8622C' },
  { id: 'bbva',         nombre: 'BBVA',          color: '#1B4C87' },
  { id: 'nacion',       nombre: 'Banco Nación',  color: '#3B7A4B' },
  { id: 'provincia',    nombre: 'Banco Provincia', color: '#1F7A5A' },
  { id: 'macro',        nombre: 'Macro',         color: '#2E5C8A' },
  { id: 'icbc',         nombre: 'ICBC',          color: '#A81E22' },
  { id: 'hsbc',         nombre: 'HSBC',          color: '#8C1D2C' },
  { id: 'brubank',      nombre: 'Brubank',       color: '#6B3FA0' },
  { id: 'mercadopago',  nombre: 'Mercado Pago',  color: '#2D7DBF' },
  { id: 'otro',         nombre: 'Otro',          color: '#5C6B73' },
];

export const CARD_BRANDS = [
  { id: 'visa',       nombre: 'Visa' },
  { id: 'mastercard', nombre: 'Mastercard' },
  { id: 'amex',       nombre: 'Amex' },
  { id: 'otra',       nombre: 'Otra' },
] as const;

export type CardBrand = (typeof CARD_BRANDS)[number]['id'];

export function bankById(id: string | null | undefined): Bank | undefined {
  if (!id) return undefined;
  return BANKS.find((b) => b.id === id);
}

export function bankColor(id: string | null | undefined, fallback: string): string {
  return bankById(id)?.color ?? fallback;
}
