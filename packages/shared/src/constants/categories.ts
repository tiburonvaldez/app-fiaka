import type { Category } from '../types';

type SystemCategoryData = Omit<
  Category,
  // parent_id / monto_objetivo / fecha_objetivo son de subcategorías y objetivos
  // de ahorro: las categorías del sistema no los usan.
  'id' | 'household_id' | 'user_id' | 'created_at' | 'archivada' | 'parent_id' | 'monto_objetivo' | 'fecha_objetivo'
> & { slug: string };

export const SYSTEM_INCOME_CATEGORIES: SystemCategoryData[] = [
  {
    slug: 'sueldo',
    nombre: 'Sueldo',
    color: '#4CAF50',
    icono: 'briefcase-outline',
    tipo: 'ingreso',
    scope: 'ambos',
    es_sistema: true,
  },
  {
    slug: 'negocio_propio',
    nombre: 'Negocio propio',
    color: '#2196F3',
    icono: 'storefront-outline',
    tipo: 'ingreso',
    scope: 'ambos',
    es_sistema: true,
  },
  {
    slug: 'inversion',
    nombre: 'Inversión',
    color: '#9C27B0',
    icono: 'trending-up-outline',
    tipo: 'ingreso',
    scope: 'ambos',
    es_sistema: true,
  },
  {
    slug: 'familiar',
    nombre: 'Familiar',
    color: '#FF9800',
    icono: 'ribbon-outline',
    tipo: 'ingreso',
    scope: 'ambos',
    es_sistema: true,
  },
  {
    slug: 'beca',
    nombre: 'Beca',
    color: '#00BCD4',
    icono: 'school-outline',
    tipo: 'ingreso',
    scope: 'personal',
    es_sistema: true,
  },
  {
    slug: 'ingreso_otro',
    nombre: 'Otro',
    color: '#607D8B',
    icono: 'ellipsis-horizontal-outline',
    tipo: 'ingreso',
    scope: 'ambos',
    es_sistema: true,
  },
];

export const SYSTEM_EXPENSE_CATEGORIES: SystemCategoryData[] = [
  {
    slug: 'hogar',
    nombre: 'Hogar',
    color: '#F44336',
    icono: 'home-outline',
    tipo: 'egreso',
    scope: 'ambos',
    es_sistema: true,
  },
  {
    slug: 'comida',
    nombre: 'Comida',
    color: '#FF5722',
    icono: 'restaurant-outline',
    tipo: 'egreso',
    scope: 'ambos',
    es_sistema: true,
  },
  {
    slug: 'transporte',
    nombre: 'Transporte',
    color: '#3F51B5',
    icono: 'car-outline',
    tipo: 'egreso',
    scope: 'ambos',
    es_sistema: true,
  },
  {
    slug: 'salud',
    nombre: 'Salud',
    color: '#E91E63',
    icono: 'heart-outline',
    tipo: 'egreso',
    scope: 'ambos',
    es_sistema: true,
  },
  {
    slug: 'educacion',
    nombre: 'Educación',
    color: '#009688',
    icono: 'book-outline',
    tipo: 'egreso',
    scope: 'ambos',
    es_sistema: true,
  },
  {
    slug: 'ropa',
    nombre: 'Ropa',
    color: '#795548',
    icono: 'shirt-outline',
    tipo: 'egreso',
    scope: 'personal',
    es_sistema: true,
  },
  {
    slug: 'ocio',
    nombre: 'Ocio',
    color: '#FFC107',
    icono: 'musical-notes-outline',
    tipo: 'egreso',
    scope: 'ambos',
    es_sistema: true,
  },
  {
    slug: 'suscripciones',
    nombre: 'Suscripciones',
    color: '#673AB7',
    icono: 'refresh-outline',
    tipo: 'egreso',
    scope: 'personal',
    es_sistema: true,
  },
  {
    slug: 'deporte',
    nombre: 'Deporte',
    color: '#8BC34A',
    icono: 'walk-outline',
    tipo: 'egreso',
    scope: 'personal',
    es_sistema: true,
  },
  {
    slug: 'egreso_otro',
    nombre: 'Otro',
    color: '#9E9E9E',
    icono: 'ellipsis-horizontal-outline',
    tipo: 'egreso',
    scope: 'ambos',
    es_sistema: true,
  },
];

export const ALL_SYSTEM_CATEGORIES = [
  ...SYSTEM_INCOME_CATEGORIES,
  ...SYSTEM_EXPENSE_CATEGORIES,
];
