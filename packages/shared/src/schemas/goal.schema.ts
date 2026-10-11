import { z } from 'zod';

// Un objetivo es una subcategoría de "Ahorro" — mismo criterio que
// presupuestos: es de hogar (household_id) o personal (user_id), nunca
// ninguno de los dos.
export const CreateGoalSchema = z.object({
  nombre: z.string().min(1, 'El nombre es requerido').max(100),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Color hex inválido'),
  icono: z.string().min(1).max(50),
  monto_objetivo: z.number().positive('El monto debe ser mayor a cero'),
  fecha_objetivo: z.string().nullable().optional(),
  household_id: z.string().uuid().nullable().optional(),
  user_id: z.string().uuid().nullable().optional(),
}).refine((data) => !!data.household_id || !!data.user_id, {
  message: 'Se requiere un hogar o un usuario para crear el objetivo',
});

export const UpdateGoalSchema = z.object({
  nombre: z.string().min(1).max(100).optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  icono: z.string().min(1).max(50).optional(),
  monto_objetivo: z.number().positive('El monto debe ser mayor a cero').optional(),
  fecha_objetivo: z.string().nullable().optional(),
});

export type CreateGoalInput = z.infer<typeof CreateGoalSchema>;
export type UpdateGoalInput = z.infer<typeof UpdateGoalSchema>;
