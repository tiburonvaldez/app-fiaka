-- ============================================================
-- Seed: categorías del sistema (es_sistema = true)
-- ============================================================

insert into public.categories (nombre, color, icono, tipo, scope, es_sistema) values
  -- Ingresos
  ('Sueldo',         '#4CAF50', 'briefcase',       'ingreso', 'ambos',    true),
  ('Negocio propio', '#2196F3', 'store',            'ingreso', 'ambos',    true),
  ('Inversión',      '#9C27B0', 'trending-up',      'ingreso', 'ambos',    true),
  ('Familiar',       '#FF9800', 'people',           'ingreso', 'ambos',    true),
  ('Beca',           '#00BCD4', 'school',           'ingreso', 'personal', true),
  ('Otro',           '#607D8B', 'more-horizontal',  'ingreso', 'ambos',    true),
  -- Egresos
  ('Hogar',          '#F44336', 'home',             'egreso',  'ambos',    true),
  ('Comida',         '#FF5722', 'restaurant',       'egreso',  'ambos',    true),
  ('Transporte',     '#3F51B5', 'car',              'egreso',  'ambos',    true),
  ('Salud',          '#E91E63', 'heart',            'egreso',  'ambos',    true),
  ('Educación',      '#009688', 'book',             'egreso',  'ambos',    true),
  ('Ropa',           '#795548', 'shirt',            'egreso',  'personal', true),
  ('Ocio',           '#FFC107', 'music',            'egreso',  'ambos',    true),
  ('Suscripciones',  '#673AB7', 'repeat',           'egreso',  'personal', true),
  ('Deporte',        '#8BC34A', 'activity',         'egreso',  'personal', true),
  ('Otro',           '#9E9E9E', 'more-horizontal',  'egreso',  'ambos',    true);
