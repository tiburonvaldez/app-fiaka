import { z } from 'zod';

export const CreateHouseholdSchema = z.object({
  nombre: z.string().min(1, 'El nombre es requerido').max(100),
  descripcion: z.string().max(280, 'La descripción puede tener hasta 280 caracteres').nullable().optional(),
});

export const JoinHouseholdSchema = z.object({
  codigo_invitacion: z
    .string()
    .length(6, 'El código debe tener 6 dígitos')
    .regex(/^\d{6}$/, 'El código debe ser numérico'),
});

export const JoinHouseholdByLinkSchema = z.object({
  link_invitacion: z.string().uuid('Link inválido'),
});

export type CreateHouseholdInput = z.infer<typeof CreateHouseholdSchema>;
export type JoinHouseholdInput = z.infer<typeof JoinHouseholdSchema>;
export type JoinHouseholdByLinkInput = z.infer<typeof JoinHouseholdByLinkSchema>;
