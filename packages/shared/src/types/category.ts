export type CategoryType = 'ingreso' | 'egreso' | 'ambos';
export type CategoryScope = 'personal' | 'hogar' | 'ambos';

export type Category = {
  id: string;
  nombre: string;
  color: string;
  icono: string;
  tipo: CategoryType;
  scope: CategoryScope;
  household_id: string | null;
  user_id: string | null;
  es_sistema: boolean;
  archivada: boolean;
  created_at: string;
  parent_id: string | null;
  /** Solo tiene sentido en subcategorías de "Ahorro" — monto a juntar. */
  monto_objetivo: number | null;
  /** Fecha límite opcional del objetivo de ahorro. */
  fecha_objetivo: string | null;
  /** Subcategoría de "Ahorro" que es un ahorro (plata guardada) y no un objetivo. */
  es_ahorro?: boolean;
};
