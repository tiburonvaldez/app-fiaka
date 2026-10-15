export type Currency = 'ARS' | 'USD' | 'BRL' | 'CLP' | 'COP' | 'UYU' | 'PEN' | 'GBP';

export type NotificationsConfig = {
  egresos_recurrentes: boolean;
  presupuesto_80: boolean;
  presupuesto_100: boolean;
  gasto_compartido: boolean;
  resumen_semanal: boolean;
  limite_personalizado: boolean;
  /** Recordatorios diarios (14 y 21 h) para cargar gastos. Opcional: si falta, cuenta como activado. */
  recordatorio_diario?: boolean;
};

export type User = {
  id: string;
  email: string;
  nombre: string;
  apellido: string | null;
  apodo: string | null;
  avatar_url: string | null;
  telefono: string | null;
  moneda_preferida: Currency;
  notificaciones_config: NotificationsConfig;
  biometrico_activo: boolean;
  onboarding_completado: boolean;
  created_at: string;
  deleted_at: string | null;
};
