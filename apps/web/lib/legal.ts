// Datos del titular para las páginas legales (opción A: monotributo con nombre de
// fantasía Fiaka). Completar antes de publicar el dominio.
export const LEGAL = {
  titular: '[NOMBRE Y APELLIDO DEL TITULAR]',
  contacto: '[EMAIL DE CONTACTO]',
};

/** Ruta interna a la que volver después del login; cualquier otra cosa va a Resumen. */
export function safeNext(next: string | null | undefined): string {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/resumen';
}
