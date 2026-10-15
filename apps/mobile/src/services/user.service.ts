// API "legacy": en expo-file-system 19 uploadAsync/FileSystemUploadType solo
// existen ahí (igual que HouseholdService.uploadPhoto).
import * as FileSystem from 'expo-file-system/legacy';
import * as Notifications from 'expo-notifications';

import { UpdateProfileSchema, type UpdateProfileInput } from '@fiaka/shared';

import { supabase } from './supabase';

// Bucket privado (migración 20261006000002_avatars_bucket): 5 MB y solo
// jpeg/png/webp — estos valores tienen que coincidir con los del bucket.
const AVATAR_BUCKET = 'avatars';
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

// Mapeo de MIME type a extensión de archivo (#3)
const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png':  'png',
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

  /** Actualiza solo los campos que se pasan (nombre, moneda, biometría, etc.). */
  async updateProfile(userId: string, input: Partial<UpdateProfileInput>) {
    const fields = UpdateProfileSchema.partial().parse(input);
    const { data, error } = await supabase
      .from('users')
      .update(fields)
      .eq('id', userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async uploadAvatar(userId: string, uri: string, mimeType = 'image/jpeg') {
    // Fix #3: extensión derivada del mimeType real — no asumir siempre .jpg
    const ext = MIME_TO_EXT[mimeType];
    if (!ext) throw new Error('Formato no soportado. Usá una imagen JPG, PNG o WEBP.');
    // Ruta relativa al bucket: `<userId>/...` (la RLS exige que la primera
    // carpeta sea el id del usuario). Sin prefijo `avatars/`: el bucket ya va
    // en la URL de upload y en `.from(AVATAR_BUCKET)`.
    // Nombre nuevo en cada subida: si se reusara siempre `avatar.jpg`,
    // users.avatar_url no cambiaría y ninguna pantalla (perfil, sidebar,
    // inicio, hogar) se enteraría de la foto nueva hasta reiniciar la app.
    const path = `${userId}/avatar-${Date.now()}.${ext}`;

    // Fix #2: verificar tamaño con getInfoAsync — sin leer el archivo en memoria
    const fileInfo = await FileSystem.getInfoAsync(uri);
    if (fileInfo.exists && 'size' in fileInfo && typeof fileInfo.size === 'number' && fileInfo.size > MAX_AVATAR_BYTES) {
      throw new Error('La imagen es demasiado grande. Máximo 5 MB.');
    }

    // Fix #2: uploadAsync nativo — cero base64 en JS, cero bloqueo del hilo principal
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Sesión requerida para subir avatar');

    const supabaseUrl = process.env['EXPO_PUBLIC_SUPABASE_URL']!;
    const supabaseKey = process.env['EXPO_PUBLIC_SUPABASE_ANON_KEY']!;

    const { status, body: responseBody } = await FileSystem.uploadAsync(
      `${supabaseUrl}/storage/v1/object/${AVATAR_BUCKET}/${path}`,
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
      await supabase.storage.from(AVATAR_BUCKET).remove([path]).catch(() => {});
      throw error;
    }

    // Las fotos anteriores quedan huérfanas: borrarlas best-effort.
    const { data: files } = await supabase.storage.from(AVATAR_BUCKET).list(userId);
    const stale = (files ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== path);
    stale.forEach((p) => avatarUrlCache.delete(p));
    if (stale.length) await supabase.storage.from(AVATAR_BUCKET).remove(stale).catch(() => {});

    return data;
  },

  /** Quita la foto de perfil: borra el archivo (best-effort) y limpia users.avatar_url. */
  async removeAvatar(userId: string, avatarPath: string | null) {
    const { data, error } = await supabase
      .from('users')
      .update({ avatar_url: null })
      .eq('id', userId)
      .select()
      .single();
    if (error) throw error;

    if (avatarPath && !avatarPath.startsWith('http')) {
      avatarUrlCache.delete(avatarPath);
      await supabase.storage.from(AVATAR_BUCKET).remove([avatarPath]).catch(() => {});
    }
    return data;
  },

  // Fix #4: null ↔ "sin avatar"; throw ↔ error de Storage (los callers pueden distinguir ambos casos)
  // Fix #7: caché en memoria con TTL de 1 hora y margen de refresco de 5 minutos
  async getAvatarUrl(avatarUrl: string | null): Promise<string | null> {
    if (!avatarUrl) return null;                         // Sin avatar — mostrar placeholder
    // Nunca servir URLs directas (CLAUDE.md): `avatar_url` debe ser una ruta
    // dentro del bucket. Una URL guardada por error se trata como "sin avatar".
    if (avatarUrl.startsWith('http')) return null;

    const now = Date.now();
    const cached = avatarUrlCache.get(avatarUrl);
    if (cached && cached.expiresAt - now > CACHE_REFRESH_MS) {
      return cached.url;
    }

    const TTL_SECONDS = 60 * 60; // 1 hora
    const { data, error } = await supabase.storage
      .from(AVATAR_BUCKET)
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

  /** Borra la cuenta de verdad: datos, archivos y usuario (Edge Function `delete-account`). */
  async deleteAccount() {
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) throw error;

    // Los recordatorios son locales: sin esto seguirían llegando a una cuenta que ya no existe.
    await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
    // 'local': el usuario ya no existe en el servidor, solo queda limpiar la sesión guardada.
    await supabase.auth.signOut({ scope: 'local' });
  },

  async savePushToken(userId: string, token: string, platform: 'ios' | 'android') {
    const { error } = await supabase
      .from('push_tokens')
      .upsert({ user_id: userId, token, plataforma: platform }, { onConflict: 'token' });

    if (error) throw error;
  },
};
