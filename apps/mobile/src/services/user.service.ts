import * as FileSystem from 'expo-file-system';

import type { UpdateProfileInput } from '@fiaka/shared';

import { supabase } from './supabase';

// Tamaño máximo arbitrario para upload de avatars (#10: sin relación con Anthropic/OCR)
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

// Mapeo de MIME type a extensión de archivo (#3)
const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png':  'png',
  'image/gif':  'gif',
  'image/webp': 'webp',
};

// Caché en memoria de URLs firmadas: path → { url, expiresAt } (#7)
const avatarUrlCache = new Map<string, { url: string; expiresAt: number }>();
// Regenerar la URL cuando queden menos de 5 minutos de validez
const CACHE_REFRESH_MS = 5 * 60 * 1000;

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

  async uploadAvatar(userId: string, uri: string, mimeType = 'image/jpeg') {
    // Fix #3: extensión derivada del mimeType real — no asumir siempre .jpg
    const ext = MIME_TO_EXT[mimeType] ?? 'jpg';
    const path = `avatars/${userId}/avatar.${ext}`;

    // Fix #2: verificar tamaño con getInfoAsync — sin leer el archivo en memoria
    const fileInfo = await FileSystem.getInfoAsync(uri, { size: true });
    if (fileInfo.exists && fileInfo.size > MAX_AVATAR_BYTES) {
      throw new Error('La imagen es demasiado grande. Máximo 5 MB.');
    }

    // Fix #2: uploadAsync nativo — cero base64 en JS, cero bloqueo del hilo principal
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Sesión requerida para subir avatar');

    const supabaseUrl = process.env['EXPO_PUBLIC_SUPABASE_URL']!;
    const supabaseKey = process.env['EXPO_PUBLIC_SUPABASE_ANON_KEY']!;

    const { status, body: responseBody } = await FileSystem.uploadAsync(
      `${supabaseUrl}/storage/v1/object/avatars/${path}`,
      uri,
      {
        httpMethod: 'POST',
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': supabaseKey,
          'Content-Type': mimeType,
          'x-upsert': 'true',
        },
      }
    );

    if (status < 200 || status >= 300) {
      throw new Error(`Error al subir avatar (${status}): ${responseBody}`);
    }

    // Invalidar la caché para este path tras el upload (#7)
    avatarUrlCache.delete(path);

    // Fix #1: si el UPDATE de DB falla, hacer rollback del archivo en Storage
    const { data, error } = await supabase
      .from('users')
      .update({ avatar_url: path })
      .eq('id', userId)
      .select()
      .single();

    if (error) {
      // Rollback best-effort: el throw anterior ya indicó éxito en Storage,
      // eliminar el archivo para evitar estado divergente
      await supabase.storage.from('avatars').remove([path]).catch(() => {});
      throw error;
    }

    return data;
  },

  // Fix #4: null ↔ "sin avatar"; throw ↔ error de Storage (los callers pueden distinguir ambos casos)
  // Fix #7: caché en memoria con TTL de 1 hora y margen de refresco de 5 minutos
  async getAvatarUrl(avatarUrl: string | null): Promise<string | null> {
    if (!avatarUrl) return null;                         // Sin avatar — mostrar placeholder
    if (avatarUrl.startsWith('http')) return avatarUrl;  // URL legacy — devolver tal cual

    const now = Date.now();
    const cached = avatarUrlCache.get(avatarUrl);
    if (cached && cached.expiresAt - now > CACHE_REFRESH_MS) {
      return cached.url;
    }

    const TTL_SECONDS = 60 * 60; // 1 hora
    const { data, error } = await supabase.storage
      .from('avatars')
      .createSignedUrl(avatarUrl, TTL_SECONDS);

    // Fix #4: lanzar en error de Storage; null queda reservado para "sin avatar"
    if (error) throw error;

    avatarUrlCache.set(avatarUrl, {
      url: data.signedUrl,
      expiresAt: now + TTL_SECONDS * 1000,
    });

    return data.signedUrl;
  },

  async completeOnboarding(userId: string) {
    const { data, error } = await supabase
      .from('users')
      .update({ onboarding_completado: true })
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
