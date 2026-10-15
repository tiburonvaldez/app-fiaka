import { z } from 'zod';

export const CreateHouseholdSchema = z.object({
  nombre: z.string().min(1, 'El nombre es requerido').max(100),
  descripcion: z.string().max(280, 'La descripción puede tener hasta 280 caracteres').nullable().optional(),
});

/** Tipos de hogar: cambia cómo se nombra en la pantalla (2026-10-15). */
export const HOUSEHOLD_KINDS = ['hogar', 'departamento', 'casa', 'pareja', 'familia', 'amigos'] as const;
export type HouseholdKind = (typeof HOUSEHOLD_KINDS)[number];

export const UpdateHouseholdSchema = z.object({
  nombre: z.string().trim().min(1, 'Poné un nombre').max(100),
  descripcion: z.string().max(280, 'La descripción puede tener hasta 280 caracteres').nullable(),
  tipo: z.enum(HOUSEHOLD_KINDS),
});

/** "Saldar" en Hogar: un pago entre dos miembros para quedar mitad y mitad. */
export const SettleHouseholdSchema = z.object({
  householdId: z.string().uuid(),
  otherUserId: z.string().uuid(),
  iPaid: z.boolean(),
  monto: z.number().positive('El monto tiene que ser mayor a cero'),
  periodo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paymentMethodId: z.string().uuid('Elegí una cuenta'),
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
export type UpdateHouseholdInput = z.infer<typeof UpdateHouseholdSchema>;
export type SettleHouseholdInput = z.infer<typeof SettleHouseholdSchema>;
export type JoinHouseholdInput = z.infer<typeof JoinHouseholdSchema>;
export type JoinHouseholdByLinkInput = z.infer<typeof JoinHouseholdByLinkSchema>;
