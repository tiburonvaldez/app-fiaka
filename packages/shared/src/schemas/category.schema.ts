import { z } from 'zod';

export const HexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Color hex inválido (ej: #FF5722)');

export const CreateCategorySchema = z.object({
  nombre: z.string().min(1, 'El nombre es requerido').max(100),
  color: HexColorSchema,
  icono: z.string().min(1).max(50),
  tipo: z.enum(['ingreso', 'egreso', 'ambos']),
  scope: z.enum(['personal', 'hogar', 'ambos']),
  household_id: z.string().uuid().nullable().optional(),
});

export const UpdateCategorySchema = CreateCategorySchema.partial();

export type CreateCategoryInput = z.infer<typeof CreateCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof UpdateCategorySchema>;
