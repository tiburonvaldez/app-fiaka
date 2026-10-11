-- ============================================================
-- Objetivos de ahorro: reutiliza el sistema de categorías.
-- "Ahorro" es una categoría de sistema nueva; cada objetivo puntual
-- (viaje, auto, casa) es una subcategoría de "Ahorro" con un monto
-- y fecha objetivo propios. El progreso se calcula sumando TODAS las
-- transacciones de esa subcategoría (sin resetear cada mes, a
-- diferencia de los presupuestos).
-- ============================================================

ALTER TABLE public.categories
  ADD COLUMN monto_objetivo numeric NULL,
  ADD COLUMN fecha_objetivo date NULL;

INSERT INTO public.categories (nombre, color, icono, tipo, scope, es_sistema, archivada)
VALUES ('Ahorro', '#B8860B', 'flag-outline', 'egreso', 'ambos', true, false);

-- Progreso de un objetivo: suma de todas las transacciones (sin filtro de
-- mes) de esa subcategoría. SECURITY INVOKER (default) — corre con los
-- permisos del que llama, así que RLS de transactions ya restringe
-- automáticamente qué puede sumar cada quien (mismo criterio que el fix
-- de seguridad de get_budget_spent / get_upcoming_recurrents).
CREATE FUNCTION public.get_goal_saved(p_category_id uuid)
RETURNS numeric
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  SELECT COALESCE(SUM(t.monto), 0)
  FROM public.transactions t
  WHERE t.categoria_id = p_category_id
    AND t.tipo = 'egreso'
    AND t.deleted_at IS NULL;
$function$;
