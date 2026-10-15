import * as FileSystem from 'expo-file-system/legacy';

import {
  SettleHouseholdSchema,
  UpdateHouseholdSchema,
  type CreateHouseholdInput,
  type Household,
  type SettleHouseholdInput,
  type UpdateHouseholdInput,
} from '@fiaka/shared';

import { supabase } from './supabase';

const PHOTO_BUCKET = 'household-photos';

/** Un pago entre miembros ("Saldar"). Una cuenta en null = ese miembro todavía no eligió la suya. */
export type Settlement = {
  id: string;
  periodo: string;
  fecha: string;
  monto: number;
  from_user_id: string;
  to_user_id: string;
  from_payment_method_id: string | null;
  to_payment_method_id: string | null;
};

const SETTLEMENT_COLUMNS = 'id, periodo, fecha, monto, from_user_id, to_user_id, from_payment_method_id, to_payment_method_id';
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MIME_TO_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export const HouseholdService = {
  async create(input: CreateHouseholdInput, userId: string) {
    const { data: codeData, error: codeError } = await supabase
      .rpc('generate_invite_code');

    if (codeError) throw codeError;

    const { data: household, error } = await supabase
      .from('households')
      .insert({
        nombre: input.nombre,
        descripcion: input.descripcion?.trim() || null,
        admin_user_id: userId,
        codigo_invitacion: codeData as string,
        // link_invitacion lo genera la base (default gen_random_uuid()).
        // Antes se mandaba crypto.randomUUID(), que no existe en el celular
        // (Hermes): tiraba error y el hogar nunca se creaba.
      })
      .select()
      .single();

    if (error) throw error;

    const { error: memberError } = await supabase.from('household_members').insert({
      household_id: household.id,
      user_id: userId,
      rol: 'admin',
      estado: 'aceptado',
    });

    if (memberError) throw memberError;

    return household as Household;
  },

  async joinByCode(codigo: string, userId: string) {
    const { data: household, error: findError } = await supabase
      .from('households')
      .select('*')
      .eq('codigo_invitacion', codigo)
      .single();

    if (findError) throw new Error('Código de invitación inválido');

    const { error } = await supabase.from('household_members').insert({
      household_id: household.id,
      user_id: userId,
      rol: 'miembro',
      estado: 'pendiente',
    });

    if (error) {
      if (error.code === '23505') throw new Error('Ya enviaste una solicitud a este hogar');
      throw error;
    }

    return { household: household as Household, pendingApproval: true };
  },

  async joinByLink(linkId: string, userId: string) {
    const { data: household, error: findError } = await supabase
      .from('households')
      .select('*')
      .eq('link_invitacion', linkId)
      .single();

    if (findError) throw new Error('Link de invitación inválido');

    const { error } = await supabase.from('household_members').insert({
      household_id: household.id,
      user_id: userId,
      rol: 'miembro',
      estado: 'pendiente',
    });

    if (error) {
      if (error.code === '23505') throw new Error('Ya enviaste una solicitud a este hogar');
      throw error;
    }

    return { household: household as Household, pendingApproval: true };
  },

  /** Nombre, descripción y tipo (solo el admin: lo exige la política de la tabla). */
  async update(householdId: string, input: UpdateHouseholdInput): Promise<Household> {
    const parsed = UpdateHouseholdSchema.parse(input);
    const { data, error } = await supabase
      .from('households')
      .update({ nombre: parsed.nombre, descripcion: parsed.descripcion?.trim() || null, tipo: parsed.tipo })
      .eq('id', householdId)
      .select()
      .single();
    if (error) throw error;
    return data as Household;
  },

  async getMyHousehold(userId: string) {
    const { data, error } = await supabase
      .from('household_members')
      .select('household_id, rol, households(*)')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) return null;
    return data;
  },

  async getMembers(householdId: string) {
    const { data, error } = await supabase
      .from('household_members')
      .select('*, users(id, nombre, avatar_url, email)')
      .eq('household_id', householdId);

    if (error) throw error;
    return data ?? [];
  },

  async removeMember(householdId: string, userId: string) {
    const { error } = await supabase
      .from('household_members')
      .delete()
      .eq('household_id', householdId)
      .eq('user_id', userId);

    if (error) throw error;
  },

  async regenerateInviteCode(householdId: string) {
    // Código y link nuevos se generan en la base: antes se usaba
    // crypto.randomUUID(), que no existe en el celular y hacía fallar todo.
    const { data, error } = await supabase.rpc('regenerate_household_invite', { p_household_id: householdId });
    if (error) throw error;
    return data as Household;
  },

  /**
   * Sube (o reemplaza) la foto del hogar y guarda su ruta. El bucket es
   * privado: para mostrarla se pide una URL firmada con `getPhotoUrl`.
   * Usa la API "legacy" de expo-file-system (la nueva no tiene uploadAsync).
   */
  async uploadPhoto(householdId: string, uri: string, mimeType = 'image/jpeg'): Promise<string> {
    const ext = MIME_TO_EXT[mimeType] ?? 'jpg';
    const path = `${householdId}/foto.${ext}`;

    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists && 'size' in info && typeof info.size === 'number' && info.size > MAX_PHOTO_BYTES) {
      throw new Error('La foto es demasiado grande. Máximo 5 MB.');
    }

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Tenés que iniciar sesión para subir la foto');

    const supabaseUrl = process.env['EXPO_PUBLIC_SUPABASE_URL']!;
    const supabaseKey = process.env['EXPO_PUBLIC_SUPABASE_ANON_KEY']!;
    const { status, body } = await FileSystem.uploadAsync(
      `${supabaseUrl}/storage/v1/object/${PHOTO_BUCKET}/${path}`,
      uri,
      {
        httpMethod: 'POST',
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          apikey: supabaseKey,
          'Content-Type': mimeType,
          'x-upsert': 'true',
        },
      },
    );
    if (status < 200 || status >= 300) throw new Error(`No se pudo subir la foto (${status}): ${body}`);

    const { error } = await supabase.from('households').update({ foto_path: path }).eq('id', householdId);
    if (error) throw error;
    return path;
  },

  /** URL firmada (1 hora) para mostrar la foto del hogar. */
  async getPhotoUrl(path: string): Promise<string | null> {
    const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrl(path, 60 * 60);
    if (error) return null;
    return data.signedUrl;
  },

  /** Pagos entre miembros de los meses entre `from` y `to` (fechas YYYY-MM-DD). */
  async getSettlements(householdId: string, from: string, to: string): Promise<Settlement[]> {
    const { data, error } = await supabase
      .from('household_settlements')
      .select(SETTLEMENT_COLUMNS)
      .eq('household_id', householdId)
      .is('deleted_at', null)
      .gte('periodo', from)
      .lte('periodo', to)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map((r) => ({ ...r, monto: Number(r.monto) }));
  },

  /** Pagos donde falta que `userId` elija su cuenta (de dónde salió o dónde entró). */
  async getPendingSettlements(householdId: string, userId: string): Promise<Settlement[]> {
    const { data, error } = await supabase
      .from('household_settlements')
      .select(SETTLEMENT_COLUMNS)
      .eq('household_id', householdId)
      .is('deleted_at', null)
      .or(`and(from_user_id.eq.${userId},from_payment_method_id.is.null),and(to_user_id.eq.${userId},to_payment_method_id.is.null)`);
    if (error) throw error;
    return (data ?? []).map((r) => ({ ...r, monto: Number(r.monto) }));
  },

  /** Carga un pago: mueve la plata en la cuenta de quien lo carga (no es gasto ni ingreso). */
  async settle(input: SettleHouseholdInput): Promise<void> {
    const p = SettleHouseholdSchema.parse(input);
    const { error } = await supabase.rpc('settle_household', {
      p_household_id: p.householdId,
      p_other_user_id: p.otherUserId,
      p_i_paid: p.iPaid,
      p_monto: p.monto,
      p_periodo: p.periodo,
      p_payment_method_id: p.paymentMethodId,
    });
    if (error) throw error;
  },

  /** El otro miembro elige su cuenta y se mueve su lado de la plata. */
  async completeSettlement(settlementId: string, paymentMethodId: string): Promise<void> {
    const { error } = await supabase.rpc('complete_settlement', { p_settlement_id: settlementId, p_payment_method_id: paymentMethodId });
    if (error) throw error;
  },

  /** Deshace el pago y devuelve la plata a las dos cuentas. */
  async undoSettlement(settlementId: string): Promise<void> {
    const { error } = await supabase.rpc('undo_settlement', { p_settlement_id: settlementId });
    if (error) throw error;
  },

  async getPendingMembers(householdId: string) {
    const { data, error } = await supabase
      .from('household_members')
      .select('*, users(id, nombre, avatar_url, email)')
      .eq('household_id', householdId)
      .eq('estado', 'pendiente');

    if (error) throw error;
    return data ?? [];
  },

  async approveMember(householdId: string, userId: string) {
    const { error } = await supabase.rpc('approve_member', {
      p_household_id: householdId,
      p_user_id: userId,
    });
    if (error) throw error;
  },

  async rejectMember(householdId: string, userId: string) {
    const { error } = await supabase.rpc('reject_member', {
      p_household_id: householdId,
      p_user_id: userId,
    });
    if (error) throw error;
  },
};
