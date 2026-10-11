import { z } from 'zod';

import { CurrencySchema } from './user.schema';

export const RecurrenciaConfigSchema = z.object({
  frecuencia: z.enum(['mensual', 'anual']),
  dia_del_mes: z.number().int().min(1).max(31),
});

export const CreateTransactionSchema = z
  .object({
    tipo: z.enum(['ingreso', 'egreso']),
    monto: z.number().positive('El monto debe ser mayor a cero'),
    moneda: CurrencySchema,
    categoria_id: z.string().uuid('Categoría inválida'),
    payment_method_id: z.string({ required_error: 'Elegí un método de pago' }).uuid('Elegí un método de pago'),
    descripcion: z.string().max(255).nullable().optional(),
    nota: z.string().max(1000).nullable().optional(),
    tipo_producto: z.string().max(100).nullable().optional(),
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)'),
    es_recurrente: z.boolean(),
    recurrencia_config: RecurrenciaConfigSchema.nullable().optional(),
    es_compartida: z.boolean(),
    household_id: z.string().uuid().nullable().optional(),
    miembros_split: z.array(z.string().uuid()).nullable().optional(),
  })
  .refine(
    (data) => {
      if (data.es_recurrente && !data.recurrencia_config) return false;
      return true;
    },
    { message: 'Se requiere configuración de recurrencia', path: ['recurrencia_config'] }
  )
  .refine(
    (data) => {
      if (data.es_compartida && !data.household_id) return false;
      return true;
    },
    { message: 'Se requiere hogar para gastos compartidos', path: ['household_id'] }
  );

const BaseTransactionSchema = z.object({
  tipo: z.enum(['ingreso', 'egreso']),
  monto: z.number().positive('El monto debe ser mayor a cero'),
  moneda: CurrencySchema,
  categoria_id: z.string().uuid('Categoría inválida'),
  payment_method_id: z.string().uuid('Elegí un método de pago'),
  descripcion: z.string().max(255).nullable().optional(),
  nota: z.string().max(1000).nullable().optional(),
  tipo_producto: z.string().max(100).nullable().optional(),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)'),
  es_recurrente: z.boolean(),
  recurrencia_config: RecurrenciaConfigSchema.nullable().optional(),
  es_compartida: z.boolean(),
  household_id: z.string().uuid().nullable().optional(),
  miembros_split: z.array(z.string().uuid()).nullable().optional(),
});

export const UpdateTransactionSchema = BaseTransactionSchema.partial();

export type CreateTransactionInput = z.infer<typeof CreateTransactionSchema>;
export type UpdateTransactionInput = z.infer<typeof UpdateTransactionSchema>;
