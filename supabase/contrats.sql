-- =====================================================================
-- Contrats joints aux dépenses (à coller dans Supabase > SQL Editor)
-- Peut être relancé sans risque. Déjà inclus à la fin de schema.sql.
-- =====================================================================

create table if not exists public.contracts (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  expense_id   uuid not null references public.expenses(id) on delete cascade,
  file_name    text not null,
  path         text not null unique,
  created_by   uuid references auth.users(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now()
);
create index if not exists contracts_expense_idx on public.contracts(expense_id);
alter table public.contracts enable row level security;
drop policy if exists "contracts: foyer" on public.contracts;
create policy "contracts: foyer" on public.contracts
  for all using (public.is_member(household_id))
  with check (
    public.is_member(household_id)
    and path like household_id::text || '/%'
    and exists (select 1 from public.expenses e where e.id = expense_id and e.household_id = contracts.household_id)
  );
grant select, insert, update, delete on public.contracts to authenticated;

-- Espace de fichiers privé : PDF et photos, 10 Mo maximum par fichier.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('contrats', 'contrats', false, 10485760, array['application/pdf', 'image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Chaque foyer n'accède qu'au dossier qui porte son identifiant.
create or replace function public.is_my_household_folder(object_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from household_members
    where user_id = auth.uid() and household_id::text = split_part(object_name, '/', 1)
  );
$$;
grant execute on function public.is_my_household_folder(text) to authenticated;

drop policy if exists "contrats: lire" on storage.objects;
create policy "contrats: lire" on storage.objects
  for select to authenticated using (bucket_id = 'contrats' and public.is_my_household_folder(name));
drop policy if exists "contrats: ajouter" on storage.objects;
create policy "contrats: ajouter" on storage.objects
  for insert to authenticated with check (bucket_id = 'contrats' and public.is_my_household_folder(name));
drop policy if exists "contrats: supprimer" on storage.objects;
create policy "contrats: supprimer" on storage.objects
  for delete to authenticated using (bucket_id = 'contrats' and public.is_my_household_folder(name));
