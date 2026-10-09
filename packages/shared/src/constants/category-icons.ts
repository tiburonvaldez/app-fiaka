/**
 * Íconos de categoría: nombres de Ionicons (outline), no emoji.
 * `CATEGORY_ICONS` es la lista que usa el selector de íconos al crear/editar
 * una categoría. `EMOJI_TO_ICON` mapea los emoji viejos (guardados antes de
 * la migración a Ionicons) a su equivalente, para la migración de datos y
 * como fallback defensivo en cualquier valor legado que quede sin migrar.
 */

// 72 íconos agrupados por tema — mismo layout de grilla de 6 columnas que
// tenía el picker de emoji que reemplaza.
export const CATEGORY_ICONS = [
  // Dinero / Finanzas
  'cash-outline', 'wallet-outline', 'trending-down-outline', 'business-outline', 'card-outline', 'logo-bitcoin',
  'bar-chart-outline', 'trending-up-outline', 'stats-chart-outline', 'pie-chart-outline', 'calculator-outline', 'briefcase-outline',
  // Hogar
  'home-outline', 'key-outline', 'bulb-outline', 'build-outline', 'water-outline', 'flash-outline',
  'leaf-outline', 'bed-outline', 'construct-outline', 'hammer-outline', 'thermometer-outline', 'color-fill-outline',
  // Transporte
  'car-outline', 'car-sport-outline', 'bus-outline', 'subway-outline', 'airplane-outline', 'bicycle-outline',
  'boat-outline', 'rocket-outline', 'navigate-outline', 'train-outline', 'speedometer-outline', 'compass-outline',
  // Comida & Compras
  'pizza-outline', 'fast-food-outline', 'restaurant-outline', 'nutrition-outline', 'cafe-outline', 'wine-outline',
  'cart-outline', 'beer-outline', 'ice-cream-outline', 'basket-outline', 'storefront-outline', 'bag-outline',
  // Salud & Fitness
  'medkit-outline', 'medical-outline', 'pulse-outline', 'fitness-outline', 'glasses-outline', 'heart-outline',
  'barbell-outline', 'walk-outline', 'bicycle-outline', 'football-outline', 'basketball-outline', 'tennisball-outline',
  // Educación & Tech
  'book-outline', 'school-outline', 'desktop-outline', 'phone-portrait-outline', 'pencil-outline', 'flask-outline',
  // Ocio & Entretenimiento
  'film-outline', 'musical-notes-outline', 'game-controller-outline', 'camera-outline', 'gift-outline', 'balloon-outline',
  'color-palette-outline', 'happy-outline', 'dice-outline', 'headset-outline', 'tv-outline', 'ticket-outline',
  // Ropa & Moda
  'shirt-outline', 'footsteps-outline', 'bag-handle-outline', 'diamond-outline', 'watch-outline', 'sparkles-outline',
  // Mascotas & Naturaleza
  'paw-outline', 'fish-outline', 'earth-outline', 'sunny-outline', 'flower-outline', 'rainy-outline',
  // Misceláneo
  'refresh-outline', 'star-outline', 'flame-outline', 'ribbon-outline', 'pricetag-outline', 'ellipsis-horizontal-outline',
] as const;

export type CategoryIcon = (typeof CATEGORY_ICONS)[number];

export const DEFAULT_CATEGORY_ICON: CategoryIcon = 'pricetag-outline';

// Mapeo de emoji legados (guardados en la base antes de la migración) a su
// ícono equivalente — usado solo para migrar datos existentes y como
// fallback si algún valor viejo quedó sin convertir.
export const EMOJI_TO_ICON: Record<string, CategoryIcon> = {
  // Dinero / Finanzas
  '💰': 'cash-outline', '💵': 'wallet-outline', '💸': 'trending-down-outline',
  '🏦': 'business-outline', '💳': 'card-outline', '🪙': 'logo-bitcoin',
  '📊': 'bar-chart-outline', '📈': 'trending-up-outline', '📉': 'trending-down-outline',
  '💹': 'stats-chart-outline', '🏧': 'card-outline', '💼': 'briefcase-outline',
  // Hogar
  '🏠': 'home-outline', '🏡': 'home-outline', '🔑': 'key-outline', '💡': 'bulb-outline',
  '🔧': 'build-outline', '🧹': 'sparkles-outline', '💧': 'water-outline', '🔌': 'flash-outline',
  '🛋️': 'home-outline', '🪴': 'leaf-outline', '🛁': 'water-outline', '🪟': 'home-outline',
  // Transporte
  '🚗': 'car-outline', '🚕': 'car-outline', '🚌': 'bus-outline', '🚇': 'subway-outline',
  '✈️': 'airplane-outline', '🚲': 'bicycle-outline', '🛵': 'bicycle-outline', '⛽': 'car-sport-outline',
  '🚦': 'navigate-outline', '🚀': 'rocket-outline', '🛳️': 'boat-outline', '🚁': 'airplane-outline',
  // Comida & Compras
  '🍕': 'pizza-outline', '🍔': 'fast-food-outline', '🍜': 'restaurant-outline', '🥗': 'nutrition-outline',
  '☕': 'cafe-outline', '🍷': 'wine-outline', '🛒': 'cart-outline', '🥐': 'restaurant-outline',
  '🍣': 'restaurant-outline', '🥩': 'restaurant-outline', '🍱': 'fast-food-outline', '🍺': 'beer-outline',
  '🍽️': 'restaurant-outline',
  // Salud & Fitness
  '💊': 'medical-outline', '🏥': 'medkit-outline', '💉': 'medical-outline', '🩺': 'pulse-outline',
  '🦷': 'medical-outline', '👓': 'glasses-outline', '💪': 'barbell-outline', '🏃': 'walk-outline',
  '🧘': 'fitness-outline', '⚽': 'football-outline', '🏋️': 'barbell-outline', '🏊': 'fitness-outline',
  // Educación & Tech
  '📚': 'book-outline', '🎓': 'school-outline', '🖥️': 'desktop-outline', '📱': 'phone-portrait-outline',
  '🖊️': 'pencil-outline', '🔬': 'flask-outline',
  // Ocio & Entretenimiento
  '🎬': 'film-outline', '🎵': 'musical-notes-outline', '🎮': 'game-controller-outline', '📷': 'camera-outline',
  '🎁': 'gift-outline', '🎉': 'balloon-outline', '🎨': 'color-palette-outline', '🎭': 'happy-outline',
  '🎪': 'ticket-outline', '🎲': 'dice-outline', '🎾': 'tennisball-outline', '🏕️': 'sunny-outline',
  // Ropa & Moda
  '👗': 'shirt-outline', '👟': 'footsteps-outline', '👔': 'shirt-outline', '💄': 'sparkles-outline',
  '👜': 'bag-outline', '🛍️': 'bag-handle-outline', '🧥': 'shirt-outline', '💍': 'diamond-outline',
  '👒': 'shirt-outline', '💅': 'sparkles-outline', '🕶️': 'glasses-outline', '🎩': 'shirt-outline',
  // Mascotas & Naturaleza
  '🐕': 'paw-outline', '🐈': 'paw-outline', '🐟': 'fish-outline', '🐦': 'paw-outline',
  '🌱': 'leaf-outline', '🌍': 'earth-outline',
  // Misceláneo
  '♻️': 'refresh-outline', '⭐': 'star-outline', '🌟': 'star-outline', '💫': 'sparkles-outline',
  '🔥': 'flame-outline', '✨': 'sparkles-outline',
  // Emoji del sistema fuera del picker (usados por seed_categories.sql)
  '👥': 'ribbon-outline', '🏪': 'storefront-outline', '➕': 'ellipsis-horizontal-outline', '🔁': 'refresh-outline',
  '👕': 'shirt-outline', '❤️': 'heart-outline', '🏷️': 'pricetag-outline',
};

/** Convierte un valor de icono legado (emoji) al nuevo formato Ionicons. Si ya es un nombre de ícono válido, lo devuelve tal cual. */
export function resolveCategoryIcon(icono: string): CategoryIcon {
  if ((CATEGORY_ICONS as readonly string[]).includes(icono)) return icono as CategoryIcon;
  return EMOJI_TO_ICON[icono] ?? DEFAULT_CATEGORY_ICON;
}
