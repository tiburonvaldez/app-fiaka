// Look fijo de Planes (no cambia con el modo oscuro): fondo verde, tarjetas crema.
// Los colores de cada plan viven en PLANS (@fiaka/shared).
export const PW = {
  gradient: ['#2B6E47', '#1F5B3A', '#184C30'] as const,
  cream: '#FAF7F2',
  ink: '#1A1A15',
  ink2: '#5E584B',
  ink3: '#6B6457',
  green: '#1F5B3A',
  mint: '#A8D5BA',
  chip: '#EAF3EC',
  divider: '#E4DCCD',
  white: '#FFFFFF',
  tint: '#E8F2EB',
  empty: '#E6E1D7',
  waCard: '#164A2F',
  waPanel: '#0F3A24',
  waSent: '#DDF3E4',
  wa: '#25D366',
  check: '#34B7F1',
  tile: 'rgba(255,255,255,0.10)',
  tileBorder: 'rgba(255,255,255,0.14)',
  white70: 'rgba(255,255,255,0.72)',
} as const;

export const PF = {
  medium: 'BricolageGrotesque_500Medium',
  semiBold: 'BricolageGrotesque_600SemiBold',
  bold: 'BricolageGrotesque_700Bold',
} as const;
