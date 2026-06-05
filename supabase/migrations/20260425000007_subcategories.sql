-- Add parent_id to support subcategories
ALTER TABLE categories
  ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES categories(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON categories(parent_id);

-- Update the categories_for_user view to expose parent_id
DROP VIEW IF EXISTS categories_for_user;

CREATE OR REPLACE VIEW categories_for_user AS
SELECT
  c.id,
  coalesce(p.nombre_personalizado, c.nombre)   AS nombre,
  coalesce(p.color_personalizado, c.color)     AS color,
  coalesce(p.icono_personalizado, c.icono)     AS icono,
  c.tipo,
  c.scope,
  c.household_id,
  c.user_id,
  c.es_sistema,
  c.parent_id,
  coalesce(p.hidden, c.archivada)              AS archivada,
  c.created_at,
  (
    p.nombre_personalizado IS NOT NULL OR
    p.color_personalizado  IS NOT NULL OR
    p.icono_personalizado  IS NOT NULL
  ) AS tiene_personalizacion
FROM categories c
LEFT JOIN user_category_preferences p
       ON p.category_id = c.id
      AND p.user_id = auth.uid()
WHERE
  c.es_sistema = true
  OR c.user_id = auth.uid()
  OR (
    c.household_id IS NOT NULL
    AND is_household_member(c.household_id)
  );
