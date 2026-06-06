-- ============================================================
-- Seed: categorías del sistema (es_sistema = true)
-- ============================================================

insert into public.categories (nombre, color, icono, tipo, scope, es_sistema) values
  -- Ingresos
  ('Sueldo',         '#4CAF50', '💼', 'ingreso', 'ambos',    true),
  ('Negocio propio', '#2196F3', '🏪', 'ingreso', 'ambos',    true),
  ('Inversión',      '#9C27B0', '📈', 'ingreso', 'ambos',    true),
  ('Familiar',       '#FF9800', '👥', 'ingreso', 'ambos',    true),
  ('Beca',           '#00BCD4', '🎓', 'ingreso', 'personal', true),
  ('Otro',           '#607D8B', '➕', 'ingreso', 'ambos',    true),
  -- Egresos
  ('Hogar',          '#F44336', '🏠', 'egreso',  'ambos',    true),
  ('Comida',         '#FF5722', '🍽️', 'egreso',  'ambos',    true),
  ('Transporte',     '#3F51B5', '🚗', 'egreso',  'ambos',    true),
  ('Salud',          '#E91E63', '❤️', 'egreso',  'ambos',    true),
  ('Educación',      '#009688', '📚', 'egreso',  'ambos',    true),
  ('Ropa',           '#795548', '👕', 'egreso',  'personal', true),
  ('Ocio',           '#FFC107', '🎵', 'egreso',  'ambos',    true),
  ('Suscripciones',  '#673AB7', '🔁', 'egreso',  'personal', true),
  ('Deporte',        '#8BC34A', '🏃', 'egreso',  'personal', true),
  ('Otro',           '#9E9E9E', '➕', 'egreso',  'ambos',    true);
