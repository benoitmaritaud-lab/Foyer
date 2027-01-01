-- =====================================================================
-- Courses : catégorie « Moins habituels » (à coller dans Supabase > SQL Editor)
-- Peut être relancé sans risque. Déjà inclus dans schema.sql.
-- =====================================================================

alter table public.shopping_items add column if not exists occasional boolean not null default false;
