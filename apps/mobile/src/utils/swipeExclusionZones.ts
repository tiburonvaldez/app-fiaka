import { makeMutable } from 'react-native-reanimated';

export type ExclusionRect = { x: number; y: number; width: number; height: number };
type ZoneEntry = { id: string; rect: ExclusionRect };

// Fuente de verdad en JS plano. NO se puede hacer leer-modificar-escribir sobre el
// shared value: al escribir `.value` desde el hilo JS, releerlo en la misma tanda
// sincrónica todavía devuelve el valor anterior, así que dos registros seguidos
// (insights y el slider de gráficos, que se miden juntos) se pisaban entre sí y
// solo sobrevivía el último.
const zones: Record<string, ExclusionRect> = {};

// Espejo del mapa de arriba, leído desde el worklet del gesto en el hilo UI.
export const swipeExclusionZones = makeMutable<ZoneEntry[]>([]);

function publish() {
  swipeExclusionZones.value = Object.keys(zones).map((id) => ({ id, rect: zones[id]! }));
}

export function registerSwipeExclusionZone(id: string, rect: ExclusionRect) {
  zones[id] = rect;
  publish();
}

export function unregisterSwipeExclusionZone(id: string) {
  delete zones[id];
  publish();
}

export function isPointInAnyZone(x: number, y: number, list: ZoneEntry[]) {
  'worklet';
  for (let i = 0; i < list.length; i++) {
    const r = list[i]!.rect;
    if (x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height) return true;
  }
  return false;
}
