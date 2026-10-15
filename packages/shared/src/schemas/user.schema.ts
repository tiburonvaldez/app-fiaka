import { z } from 'zod';

export const CurrencySchema = z.enum(['ARS', 'USD', 'BRL', 'CLP', 'COP', 'UYU', 'PEN', 'GBP']);

export const NotificationsConfigSchema = z.object({
  egresos_recurrentes: z.boolean(),
  presupuesto_80: z.boolean(),
  presupuesto_100: z.boolean(),
  gasto_compartido: z.boolean(),
  resumen_semanal: z.boolean(),
  limite_personalizado: z.boolean(),
  recordatorio_diario: z.boolean().optional(),
});

export const UpdateProfileSchema = z.object({
  nombre: z.string().min(1, 'El nombre es requerido').max(100),
  apellido: z.string().max(100).nullable().optional(),
  apodo: z.string().max(50).nullable().optional(),
  telefono: z.string().nullable().optional(),
  moneda_preferida: CurrencySchema,
  notificaciones_config: NotificationsConfigSchema,
  biometrico_activo: z.boolean(),
});

export const RegisterSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres'),
  nombre: z.string().min(1, 'El nombre es requerido').max(100),
  apellido: z.string().max(100).optional(),
});

export const LoginSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(1, 'La contraseña es requerida'),
});

export type RegisterInput = z.infer<typeof RegisterSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;
