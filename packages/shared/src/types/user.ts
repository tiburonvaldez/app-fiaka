export type Currency = 'ARS' | 'USD' | 'EUR' | 'otro';

export type NotificationsConfig = {
  egresos_recurrentes: boolean;
  presupuesto_80: boolean;
  presupuesto_100: boolean;
  gasto_compartido: boolean;
  resumen_semanal: boolean;
  limite_personalizado: boolean;
};

export type User = {
  id: string;
  email: string;
  nombre: string;
  avatar_url: string | null;
  telefono: string | null;
  moneda_preferida: Currency;
  notificaciones_config: NotificationsConfig;
  biometrico_activo: boolean;
  created_at: string;
  deleted_at: string | null;
};
