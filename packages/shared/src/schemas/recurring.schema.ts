import { z } from 'zod';

// Una plantilla recurrente es de hogar (household_id) o personal (user_id)
// — nunca ninguno de los dos, mismo criterio que presupuestos/objetivos.
export const CreateRecurringTemplateSchema = z.object({
  household_id: z.string().uuid().nullable().optional(),
  user_id: z.string().uuid().nullable().optional(),
  tipo: z.enum(['ingreso', 'egreso']),
  monto: z.number().positive('El monto debe ser mayor a cero'),
  moneda: z.enum(['ARS', 'USD', 'EUR', 'otro']).default('ARS'),
  categoria_id: z.string().uuid('Categoría inválida'),
  payment_method_id: z.string().uuid().nullable().optional(),
  descripcion: z.string().max(200).nullable().optional(),
  frecuencia: z.enum(['mensual', 'anual']).default('mensual'),
  dia_del_mes: z.number().int().min(1).max(31),
  mes_del_anio: z.number().int().min(1).max(12).nullable().optional(),
  monto_variable: z.boolean().default(false),
}).refine((data) => !!data.household_id || !!data.user_id, {
  message: 'Se requiere un hogar o un usuario para crear la plantilla',
}).refine((data) => data.frecuencia !== 'anual' || !!data.mes_del_anio, {
  message: 'Las plantillas anuales necesitan el mes',
  path: ['mes_del_anio'],
});

export const UpdateRecurringTemplateSchema = z.object({
  tipo: z.enum(['ingreso', 'egreso']).optional(),
  monto: z.number().positive('El monto debe ser mayor a cero').optional(),
  moneda: z.enum(['ARS', 'USD', 'EUR', 'otro']).optional(),
  categoria_id: z.string().uuid('Categoría inválida').optional(),
  payment_method_id: z.string().uuid().nullable().optional(),
  descripcion: z.string().max(200).nullable().optional(),
  frecuencia: z.enum(['mensual', 'anual']).optional(),
  dia_del_mes: z.number().int().min(1).max(31).optional(),
  mes_del_anio: z.number().int().min(1).max(12).nullable().optional(),
  monto_variable: z.boolean().optional(),
  activa: z.boolean().optional(),
});

export type CreateRecurringTemplateInput = z.infer<typeof CreateRecurringTemplateSchema>;
export type UpdateRecurringTemplateInput = z.infer<typeof UpdateRecurringTemplateSchema>;
