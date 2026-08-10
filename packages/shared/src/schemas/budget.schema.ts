import { z } from 'zod';

// Un presupuesto es de hogar (household_id) o personal (user_id) — nunca
// ninguno de los dos, porque entonces no habría contra qué medir el gasto.
export const CreateBudgetSchema = z.object({
  household_id: z.string().uuid().nullable().optional(),
  user_id: z.string().uuid().nullable().optional(),
  category_id: z.string().uuid('Categoría inválida'),
  monto_limite: z.number().positive('El límite debe ser mayor a cero'),
  periodo: z.literal('mensual'),
}).refine((data) => !!data.household_id || !!data.user_id, {
  message: 'Se requiere un hogar o un usuario para crear el presupuesto',
});

export const UpdateBudgetSchema = z.object({
  category_id: z.string().uuid('Categoría inválida').optional(),
  monto_limite: z.number().positive('El límite debe ser mayor a cero').optional(),
  activo: z.boolean().optional(),
});

export type CreateBudgetInput = z.infer<typeof CreateBudgetSchema>;
export type UpdateBudgetInput = z.infer<typeof UpdateBudgetSchema>;
