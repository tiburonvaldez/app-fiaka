import * as LocalAuthentication from 'expo-local-authentication';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import { fetch as expoFetch } from 'expo/fetch';

import type { LoginInput, RegisterInput } from '@fiaka/shared';

import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

/** Lee un parámetro de la URL de vuelta de OAuth (query o fragmento). */
function paramFrom(url: string, key: string): string | null {
  const m = url.match(new RegExp(`[?&#]${key}=([^&#]*)`));
  return m?.[1] != null ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null;
}

// El código de Google sirve UNA vez y lo reciben dos lugares a la vez: el
// navegador (openAuthSessionAsync) y la ruta app/auth/callback que abre el deep
// link. Los dos pasan por acá, así que el intercambio se hace una sola vez y el
// segundo espera el mismo resultado en vez de fallar.
let pendingExchange: { code: string; promise: Promise<void> } | null = null;
export function exchangeOAuthCode(code: string): Promise<void> {
  if (pendingExchange?.code === code) return pendingExchange.promise;
  const promise = supabase.auth.exchangeCodeForSession(code).then(({ error }) => { if (error) throw error; });
  pendingExchange = { code, promise };
  return promise;
}

export const AuthService = {
  async signUp({ email, password, nombre, apellido }: RegisterInput) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { nombre, apellido } },
    });
    if (error) throw error;
    return data;
  },

  async signIn({ email, password }: LoginInput) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  },

  async signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },

  async signOutLocal() {
    await supabase.auth.signOut({ scope: 'local' });
  },

  async signInWithGoogle() {
    const redirectTo = makeRedirectUri({ scheme: 'fiaka', path: 'auth/callback' });

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true },
    });

    if (error || !data.url) throw error ?? new Error('No se pudo iniciar Google');

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success' || !result.url) return;

    const providerError = paramFrom(result.url, 'error_description') ?? paramFrom(result.url, 'error');
    if (providerError) throw new Error('Google no autorizó el ingreso: ' + providerError);

    const code = paramFrom(result.url, 'code');
    if (code) await exchangeOAuthCode(code);
  },

  async sendPasswordResetOtp(email: string) {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false },
    });
    if (error) throw error;
  },

  async verifyPasswordResetOtp(email: string, token: string) {
    const { error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: 'email',
    });
    if (error) throw error;
  },

  // Llama directamente a la REST API de Supabase con expo/fetch
  // Evita los bugs del cliente JS en modo PKCE con sesiones de recovery
  async updatePasswordDirect(newPassword: string): Promise<void> {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Sesión expirada. Pedí un nuevo código.');

    const url = process.env['EXPO_PUBLIC_SUPABASE_URL']!;
    const key = process.env['EXPO_PUBLIC_SUPABASE_ANON_KEY']!;

    const response = await (expoFetch as unknown as typeof fetch)(
      `${url}/auth/v1/user`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': key,
        },
        body: JSON.stringify({ password: newPassword }),
      }
    );

    if (!response.ok) {
      const data = await response.json() as { message?: string; msg?: string; error_description?: string };
      throw new Error(
        data.message ?? data.msg ?? data.error_description ?? 'No se pudo actualizar la contraseña'
      );
    }
  },

  async getSession() {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data.session;
  },

  async authenticateWithBiometrics(): Promise<boolean> {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) return false;

    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    if (!isEnrolled) return false;

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Verificá tu identidad para continuar',
      cancelLabel: 'Cancelar',
      fallbackLabel: 'Usar contraseña',
    });

    return result.success;
  },

  onAuthStateChange(callback: Parameters<typeof supabase.auth.onAuthStateChange>[0]) {
    return supabase.auth.onAuthStateChange(callback);
  },
};
