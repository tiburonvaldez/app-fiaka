import { z } from 'zod';

export const CreateBudgetSchema = z.object({
  category_id: z.string().uuid('Categoría inválida'),
  monto_limite: z.number().positive('El límite debe ser mayor a cero'),
  periodo: z.literal('mensual'),
  household_id: z.string().uuid().nullable().optional(),
});

export const UpdateBudgetSchema = CreateBudgetSchema.partial();

export type CreateBudgetInput = z.infer<typeof CreateBudgetSchema>;
export type UpdateBudgetInput = z.infer<typeof UpdateBudgetSchema>;
