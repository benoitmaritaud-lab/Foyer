-- =====================================================================
-- Liste de la valise (à coller dans Supabase > SQL Editor)
-- Peut être relancé sans risque. Déjà inclus dans schema.sql.
-- =====================================================================

create table if not exists public.packing_items (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name         text not null,
  quantity     text,
  checked      boolean not null default false,
  created_by   uuid references auth.users(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  checked_at   timestamptz
);
create index if not exists packing_items_household_idx on public.packing_items(household_id);
alter table public.packing_items enable row level security;
drop policy if exists "packing: foyer" on public.packing_items;
create policy "packing: foyer" on public.packing_items
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));
grant select, insert, update, delete on public.packing_items to authenticated;

do $$ begin
  begin alter publication supabase_realtime add table public.packing_items; exception when duplicate_object then null; end;
end $$;
