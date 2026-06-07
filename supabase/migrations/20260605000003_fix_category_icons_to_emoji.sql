-- Fix system category icons from icon library names to emoji
UPDATE public.categories SET icono = '💼'  WHERE icono = 'briefcase'       AND es_sistema = true;
UPDATE public.categories SET icono = '🏪'  WHERE icono = 'store'            AND es_sistema = true;
UPDATE public.categories SET icono = '📈'  WHERE icono = 'trending-up'      AND es_sistema = true;
UPDATE public.categories SET icono = '👥'  WHERE icono = 'people'           AND es_sistema = true;
UPDATE public.categories SET icono = '🎓'  WHERE icono = 'school'           AND es_sistema = true;
UPDATE public.categories SET icono = '➕'  WHERE icono = 'more-horizontal'  AND es_sistema = true;
UPDATE public.categories SET icono = '🏠'  WHERE icono = 'home'             AND es_sistema = true;
UPDATE public.categories SET icono = '🍽️' WHERE icono = 'restaurant'        AND es_sistema = true;
UPDATE public.categories SET icono = '🚗'  WHERE icono = 'car'              AND es_sistema = true;
UPDATE public.categories SET icono = '❤️'  WHERE icono = 'heart'            AND es_sistema = true;
UPDATE public.categories SET icono = '📚'  WHERE icono = 'book'             AND es_sistema = true;
UPDATE public.categories SET icono = '👕'  WHERE icono = 'shirt'            AND es_sistema = true;
UPDATE public.categories SET icono = '🎵'  WHERE icono = 'music'            AND es_sistema = true;
UPDATE public.categories SET icono = '🔁'  WHERE icono = 'repeat'           AND es_sistema = true;
UPDATE public.categories SET icono = '🏃'  WHERE icono = 'activity'         AND es_sistema = true;
