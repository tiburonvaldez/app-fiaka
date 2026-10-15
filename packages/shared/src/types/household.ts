import type { HouseholdKind } from '../schemas/household.schema';

export type HouseholdMemberRole = 'admin' | 'miembro';

export type Household = {
  id: string;
  nombre: string;
  admin_user_id: string;
  codigo_invitacion: string;
  link_invitacion: string;
  /** Opcional, hasta 280 caracteres. */
  descripcion: string | null;
  /** Ruta en el bucket privado `household-photos` (no una URL: se firma al mostrarla). */
  foto_path: string | null;
  /** Cómo se nombra en la pantalla: hogar, departamento, casa… (lo elige el admin). */
  tipo: HouseholdKind;
  created_at: string;
};

export type HouseholdMember = {
  id: string;
  household_id: string;
  user_id: string;
  rol: HouseholdMemberRole;
  joined_at: string;
};

export type HouseholdMemberWithUser = HouseholdMember & {
  user: {
    id: string;
    nombre: string;
    avatar_url: string | null;
    email: string;
  };
};
