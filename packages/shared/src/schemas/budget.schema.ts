import { z } from 'zod';

// Los presupuestos son siempre del hogar — solo el admin los crea
export const CreateBudgetSchema = z.object({
  household_id: z.string().uuid('Se requiere un hogar para crear presupuestos'),
  category_id: z.string().uuid('Categoría inválida'),
  monto_limite: z.number().positive('El límite debe ser mayor a cero'),
  periodo: z.literal('mensual'),
});

export const UpdateBudgetSchema = z.object({
  monto_limite: z.number().positive('El límite debe ser mayor a cero').optional(),
  activo: z.boolean().optional(),
});

export type CreateBudgetInput = z.infer<typeof CreateBudgetSchema>;
export type UpdateBudgetInput = z.infer<typeof UpdateBudgetSchema>;
