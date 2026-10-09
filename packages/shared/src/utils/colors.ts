function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const value = parseInt(full, 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + [r, g, b].map((v) => clamp(v).toString(16).padStart(2, '0')).join('');
}

function perceivedLuminance({ r, g, b }: { r: number; g: number; b: number }): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/**
 * Oscurece un color claro (manteniendo el matiz) para que un ícono dibujado
 * con ese color se siga viendo cuando va sobre un fondo tintado con el mismo
 * color (ej. una burbuja de categoría al 15-25% de opacidad). Colores ya
 * suficientemente oscuros/saturados se devuelven sin cambios.
 */
export function iconContrastColor(hex: string): string {
  const rgb = hexToRgb(hex);
  const luminance = perceivedLuminance(rgb);
  if (luminance < 0.6) return hex;
  const darken = 0.55;
  return rgbToHex(rgb.r * darken, rgb.g * darken, rgb.b * darken);
}
