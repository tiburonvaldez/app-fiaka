import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthService } from '@/src/services/auth.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';
import { Spinner } from '@/src/components/ui/Spinner';

/**
 * Bloqueo con huella, como en las apps de bancos. Si el usuario activó
 * "Autenticación biométrica" en Perfil (users.biometrico_activo):
 *  · al abrir la app (arranque en frío) se pide la huella;
 *  · al volver a la app después de más de LOCK_AFTER_MS afuera, también.
 * Si la huella falla o no está disponible, puede cerrar sesión y entrar con
 * su contraseña. No reemplaza al login: solo protege una sesión ya abierta.
 */
const LOCK_AFTER_MS = 60_000; // 1 minuto afuera (decisión 2026-10-09)

export function BiometricLock() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const session = useAuthStore((st) => st.session);
  const user = useAuthStore((st) => st.user);
  const enabled = !!session && !!user?.biometrico_activo;

  const [locked, setLocked] = useState(false);
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const coldStartChecked = useRef(false);
  const backgroundAt = useRef<number | null>(null);
  // El diálogo de huella del sistema puede mandar la app a "inactive";
  // mientras está abierto no hay que contar eso como "salió de la app".
  const authenticating = useRef(false);

  const unlock = useCallback(async () => {
    if (authenticating.current) return;
    authenticating.current = true;
    setChecking(true);
    setFailed(false);
    try {
      const ok = await AuthService.authenticateWithBiometrics();
      if (ok) setLocked(false);
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setChecking(false);
      // Un instante de margen para que el cambio de AppState del diálogo pase.
      setTimeout(() => { authenticating.current = false; }, 500);
    }
  }, []);

  // Arranque en frío: la primera vez que hay perfil cargado. Si después el
  // usuario activa la huella en Perfil, no se bloquea en ese momento.
  useEffect(() => {
    if (coldStartChecked.current || !session || !user) return;
    coldStartChecked.current = true;
    if (user.biometrico_activo) setLocked(true);
  }, [session, user]);

  // Volver a la app después de un rato.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (authenticating.current) return;
      if (state === 'background') {
        backgroundAt.current = Date.now();
      } else if (state === 'active') {
        const away = backgroundAt.current ? Date.now() - backgroundAt.current : 0;
        backgroundAt.current = null;
        if (enabledRef.current && away > LOCK_AFTER_MS) setLocked(true);
      }
    });
    return () => sub.remove();
  }, []);

  // Al bloquear, pedir la huella directamente (sin tener que tocar el botón).
  useEffect(() => {
    if (locked && enabled) unlock();
  }, [locked, enabled, unlock]);

  // Si se cerró la sesión o desactivó la huella, no queda nada que proteger.
  useEffect(() => {
    if (!enabled) { setLocked(false); setFailed(false); }
  }, [enabled]);

  async function logout() {
    setLoggingOut(true);
    try {
      await AuthService.signOut();
    } finally {
      setLoggingOut(false);
    }
  }

  if (!locked || !enabled) return null;

  return (
    <View style={[s.root, { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + 24 }]}>
      <View style={s.center}>
        <Image source={require('../../../assets/icon.png')} style={s.logo} />
        <Text style={[s.brand, { color: colors.primary }]}>Fiaka</Text>
        <Text style={[s.title, { color: colors.textPrimary }]}>Fiaka está bloqueada</Text>
        <Text style={[s.sub, { color: colors.textSecondary }]}>
          {failed ? 'No pudimos verificar tu identidad. Probá de nuevo.' : 'Usá tu huella para entrar.'}
        </Text>

        <Pressable
          onPress={unlock}
          disabled={checking}
          style={({ pressed }) => [s.btn, { backgroundColor: colors.primary }, (pressed || checking) && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel="Desbloquear con huella"
        >
          {checking ? <Spinner color="#FFFFFF" /> : <Ionicons name="finger-print" size={20} color="#FFFFFF" />}
          <Text style={s.btnLabel}>Usar huella</Text>
        </Pressable>
      </View>

      <Pressable onPress={logout} disabled={loggingOut} hitSlop={10} accessibilityRole="button">
        <Text style={[s.logout, { color: colors.textSecondary }]}>
          {loggingOut ? 'Cerrando sesión…' : 'Cerrar sesión y entrar con contraseña'}
        </Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, zIndex: 10000, elevation: 10000, alignItems: 'center', justifyContent: 'space-between' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, alignSelf: 'stretch' },
  logo: { width: 72, height: 72, borderRadius: 16 },
  brand: { marginTop: 12, fontSize: 22, fontFamily: FontFamily.bold, letterSpacing: -0.4 },
  title: { marginTop: 36, fontSize: 18, fontFamily: FontFamily.semiBold },
  sub: { marginTop: 6, fontSize: 14, fontFamily: FontFamily.regular, textAlign: 'center' },
  btn: { marginTop: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 15, borderRadius: 4, alignSelf: 'stretch' },
  btnLabel: { color: '#FFFFFF', fontSize: 16, fontFamily: FontFamily.semiBold },
  logout: { fontSize: 14, fontFamily: FontFamily.medium, textDecorationLine: 'underline' },
});
