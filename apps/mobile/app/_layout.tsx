import { useEffect, useState } from 'react';
import { LogBox, StyleSheet } from 'react-native';

import {
  Geist_400Regular,
  Geist_500Medium,
  Geist_600SemiBold,
  Geist_700Bold,
  Geist_800ExtraBold,
} from '@expo-google-fonts/geist';
import {
  GeistMono_400Regular,
  GeistMono_700Bold,
} from '@expo-google-fonts/geist-mono';
import { BricolageGrotesque_500Medium } from '@expo-google-fonts/bricolage-grotesque/500Medium';
import { BricolageGrotesque_600SemiBold } from '@expo-google-fonts/bricolage-grotesque/600SemiBold';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useAuth } from '@/src/hooks/useAuth';
import { useTheme } from '@/src/hooks/useTheme';
import { useSettingsStore } from '@/src/stores/settings.store';
import { SplashAnimation } from '@/src/components/ui/SplashAnimation';
import { Toast } from '@/src/components/ui/Toast';
import { BiometricLock } from '@/src/components/ui/BiometricLock';
import { KeyboardPaddingView } from '@/src/components/ui/KeyboardPaddingView';

try { LogBox.ignoreAllLogs(true); } catch (_e) {}

SplashScreen.preventAutoHideAsync();

const SUPPRESS = ['Unsupported top level event type', 'Animated node', '"shadow*" style props are deprecated'];
try {
  const _origWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    const msg = args[0] ? String(args[0]) : '';
    if (SUPPRESS.some(s => msg.includes(s))) return;
    _origWarn.apply(console, args as Parameters<typeof console.warn>);
  };
} catch (_e) {}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
    Geist_800ExtraBold,
    GeistMono_400Regular,
    GeistMono_700Bold,
    // Pantalla de Planes
    BricolageGrotesque_500Medium,
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
  });

  const { isLoading } = useAuth();
  const { colors } = useTheme();
  const hydrateSettings = useSettingsStore((s) => s.hydrate);
  const [showCustomSplash, setShowCustomSplash] = useState(true);
  const appReady = (fontsLoaded || !!fontError) && !isLoading;

  useEffect(() => {
    try {
      const orig = ErrorUtils.getGlobalHandler();
      ErrorUtils.setGlobalHandler((error: Error, isFatal?: boolean) => {
        const msg = error?.message ?? String(error);
        if (SUPPRESS.some(s => msg.includes(s))) return;
        orig?.(error, isFatal ?? false);
      });
    } catch (_e) {}
  }, []);

  useEffect(() => {
    hydrateSettings();
  }, []);


  useEffect(() => {
    if (!appReady) return;
    // Doble rAF: espera a que el overlay de SplashAnimation ya haya pintado
    // al menos un frame antes de sacar el splash nativo — si no, hay una
    // ventana en la que se llega a ver el contenido real (Login/Home) de
    // fondo antes de que aparezca la animación.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        SplashScreen.hideAsync();
      });
    });
  }, [appReady]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      {/* Con edge-to-edge Android ya no achica la ventana con el teclado:
          esto lo hace a mano para todas las pantallas (ver KeyboardPaddingView). */}
      <KeyboardPaddingView style={styles.root}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'none',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen
          name="transaction/new"
          options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
        />
        <Stack.Screen
          name="planes"
          options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
        />
        <Stack.Screen
          name="transaction/[id]"
          options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
        />
      </Stack>
      </KeyboardPaddingView>

      {/* Bloqueo con huella (si está activada en Perfil) — debajo del splash,
          así la animación de entrada termina mostrando el bloqueo. */}
      <BiometricLock />

      {/* Custom animated splash — renders on top until dismissed */}
      {showCustomSplash && appReady && (
        <SplashAnimation onDone={() => setShowCustomSplash(false)} />
      )}

      {/* Global toast — always on top */}
      <Toast />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
