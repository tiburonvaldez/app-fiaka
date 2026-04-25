import type { UpdateProfileInput } from '@fiaka/shared';

import { supabase } from './supabase';

export const UserService = {
  async getProfile(userId: string) {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();

    if (error) throw error;
    return data;
  },

  async updateProfile(userId: string, input: UpdateProfileInput) {
    const { data, error } = await supabase
      .from('users')
      .update(input)
      .eq('id', userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async uploadAvatar(userId: string, uri: string, base64: string) {
    const path = `avatars/${userId}/avatar.jpg`;

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(path, Buffer.from(base64, 'base64'), {
        contentType: 'image/jpeg',
        upsert: true,
      });

    if (uploadError) throw uploadError;

    const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(path);

    const { data, error } = await supabase
      .from('users')
      .update({ avatar_url: urlData.publicUrl })
      .eq('id', userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async softDeleteAccount(userId: string) {
    const { error } = await supabase
      .from('users')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', userId);

    if (error) throw error;

    await supabase.auth.signOut();
  },

  async savePushToken(userId: string, token: string, platform: 'ios' | 'android') {
    const { error } = await supabase
      .from('push_tokens')
      .upsert({ user_id: userId, token, plataforma: platform }, { onConflict: 'token' });

    if (error) throw error;
  },
};
