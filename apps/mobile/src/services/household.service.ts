import type { CreateHouseholdInput } from '@fiaka/shared';

import { supabase } from './supabase';

export const HouseholdService = {
  async create(input: CreateHouseholdInput, userId: string) {
    const { data: codeData, error: codeError } = await supabase
      .rpc('generate_invite_code');

    if (codeError) throw codeError;

    const { data: household, error } = await supabase
      .from('households')
      .insert({
        nombre: input.nombre,
        admin_user_id: userId,
        codigo_invitacion: codeData as string,
        link_invitacion: crypto.randomUUID(),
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

    return household;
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

    return { household, pendingApproval: true };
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

    return { household, pendingApproval: true };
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
    const { data: code, error: codeError } = await supabase.rpc('generate_invite_code');
    if (codeError) throw codeError;

    const { data, error } = await supabase
      .from('households')
      .update({
        codigo_invitacion: code as string,
        link_invitacion: crypto.randomUUID(),
      })
      .eq('id', householdId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async getDebts(householdId: string) {
    const { data, error } = await supabase
      .from('debts')
      .select('*, deudor:users!deudor_user_id(nombre, avatar_url), acreedor:users!acreedor_user_id(nombre, avatar_url)')
      .eq('household_id', householdId)
      .eq('pagada', false);

    if (error) throw error;
    return data ?? [];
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

  async markDebtPaid(debtId: string) {
    const { error } = await supabase
      .from('debts')
      .update({ pagada: true, fecha_pago: new Date().toISOString() })
      .eq('id', debtId);

    if (error) throw error;
  },
};
