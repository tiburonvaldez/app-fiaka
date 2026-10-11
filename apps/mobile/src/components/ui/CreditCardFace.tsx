import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import type { Bank } from '@/src/constants/banks';
import { shadeColor } from '@/src/utils/color';
import { FontFamily } from '@/src/theme';

// Proporción real de una tarjeta ISO/IEC 7810 ID-1 (85.60mm × 53.98mm).
// Se expone para que Home y el detalle de tarjeta calculen su alto a partir
// del ancho disponible y se vea como una tarjeta física, no un banner.
export const CARD_ASPECT_RATIO = 85.6 / 53.98;

const NETWORK_LABEL: Record<string, string> = {
  visa: 'VISA',
  mastercard: 'mastercard',
  amex: 'AMEX',
};

export function CreditCardFace({ bank, marca, accent, nombre, style, children, showDigits = false }: {
  bank: Bank | undefined;
  marca: string | null | undefined;
  accent: string;
  nombre: string;
  style?: ComponentProps<typeof LinearGradient>['style'];
  children?: ReactNode;
  /** Fila de puntos decorativa (no representa datos reales) — solo en la vista de detalle, no en la miniatura del carrusel de Home. */
  showDigits?: boolean;
}) {
  const network = marca ? NETWORK_LABEL[marca] : null;

  return (
    <LinearGradient
      colors={[shadeColor(accent, 10), accent, shadeColor(accent, -22)]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[s.face, style]}
    >
      {/* Brillo: simula la luz pegando en el plástico, no un color plano.
          Cubre toda la tarjeta (no solo una porción con altura fija) para
          que el degradé se apague dentro de sus propios límites en vez de
          cortarse de golpe en el borde de una View más chica — eso generaba
          una línea visible donde terminaba el brillo. */}
      <LinearGradient
        colors={['rgba(255,255,255,0.24)', 'rgba(255,255,255,0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.5, y: 0.55 }}
        style={s.glare}
        pointerEvents="none"
      />

      <Text style={s.bankLabel} numberOfLines={1}>{bank?.nombre ?? 'Tarjeta'}</Text>

      <View style={s.chip}>
        <LinearGradient
          colors={['#F4E4B8', '#D4AF7A', '#A67C3D']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={s.chipFill}
        >
          <View style={s.chipLine} />
          <View style={[s.chipLine, { top: '62%' }]} />
        </LinearGradient>
      </View>

      {/* Decorativo — no representa ningún dato real de la tarjeta */}
      {showDigits && (
        <Text style={s.digits} numberOfLines={1}>**** **** **** ****</Text>
      )}

      <View style={s.bottomRow}>
        <Text style={s.aliasName} numberOfLines={1}>{nombre}</Text>
        {network && <Text style={s.network}>{network}</Text>}
      </View>

      {children}
    </LinearGradient>
  );
}

/** Versión miniatura de la cara de la tarjeta, para filas de lista (Métodos de pago). */
export function CreditCardSwatch({ accent, size = 44 }: { accent: string; size?: number }) {
  return (
    <LinearGradient
      colors={[shadeColor(accent, 10), accent, shadeColor(accent, -22)]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[sw.swatch, { width: size, height: size / CARD_ASPECT_RATIO }]}
    >
      <View style={sw.chip} />
    </LinearGradient>
  );
}

const sw = StyleSheet.create({
  swatch: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    padding: 5,
    justifyContent: 'flex-end',
  },
  chip: { width: '32%', height: '32%', borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.55)' },
});

const s = StyleSheet.create({
  face: {
    justifyContent: 'space-between',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  glare: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },

  bankLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 19, fontFamily: FontFamily.bold, letterSpacing: 0.6 },

  chip: { marginTop: 10 },
  chipFill: {
    width: 42,
    height: 32,
    borderRadius: 6,
    overflow: 'hidden',
  },
  chipLine: { position: 'absolute', left: 0, right: 0, top: '38%', height: 1, backgroundColor: 'rgba(0,0,0,0.18)' },

  digits: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 17,
    fontFamily: FontFamily.mono,
    letterSpacing: 2,
    marginTop: 14,
  },

  bottomRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 12 },
  aliasName: { color: '#fff', fontSize: 23, fontFamily: FontFamily.bold, flexShrink: 1, marginRight: 8 },
  network: { color: 'rgba(255,255,255,0.9)', fontSize: 19, fontFamily: FontFamily.extraBold, letterSpacing: 0.5, fontStyle: 'italic' },
});
