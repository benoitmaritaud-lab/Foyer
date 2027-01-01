-- =====================================================================
-- Foyer : schéma de la base partagée (à coller dans Supabase > SQL Editor)
-- =====================================================================

-- ---------- Tables ----------
create table if not exists public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  invite_code text not null unique default upper(substr(md5(random()::text), 1, 6)),
  created_at  timestamptz not null default now()
);

create table if not exists public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  joined_at    timestamptz not null default now(),
  primary key (household_id, user_id),
  unique (user_id)                       -- un utilisateur = un foyer
);

create table if not exists public.shopping_items (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name         text not null,
  quantity     text,
  checked      boolean not null default false,
  created_by   uuid references auth.users(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  checked_at   timestamptz
);
-- Article rangé dans « Moins habituels »
alter table public.shopping_items add column if not exists occasional boolean not null default false;

create table if not exists public.tasks (
  id                 uuid primary key default gen_random_uuid(),
  household_id       uuid not null references public.households(id) on delete cascade,
  title              text not null,
  notes              text,
  category           text not null default 'admin' check (category in ('admin','maison','sante','autre')),
  assigned_to        uuid references auth.users(id) on delete set null, -- null = nous deux
  due_at             timestamptz,
  remind_days_before integer check (remind_days_before is null or remind_days_before >= 0),
  done               boolean not null default false,
  done_at            timestamptz,
  created_by         uuid references auth.users(id) on delete set null default auth.uid(),
  created_at         timestamptz not null default now()
);

create index if not exists shopping_items_household_idx on public.shopping_items(household_id);
create index if not exists tasks_household_idx on public.tasks(household_id);

-- ---------- Aide : le foyer de l'utilisateur connecté ----------
create or replace function public.is_member(h uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from household_members where household_id = h and user_id = auth.uid());
$$;

-- ---------- Sécurité (RLS) : chacun ne voit que son foyer ----------
alter table public.households        enable row level security;
alter table public.household_members enable row level security;
alter table public.shopping_items    enable row level security;
alter table public.tasks             enable row level security;

drop policy if exists "households: membres" on public.households;
create policy "households: membres" on public.households
  for select using (public.is_member(id));
drop policy if exists "households: renommer" on public.households;
create policy "households: renommer" on public.households
  for update using (public.is_member(id));

drop policy if exists "members: lecture" on public.household_members;
create policy "members: lecture" on public.household_members
  for select using (public.is_member(household_id));
drop policy if exists "members: modifier son nom" on public.household_members;
create policy "members: modifier son nom" on public.household_members
  for update using (user_id = auth.uid());
drop policy if exists "members: quitter" on public.household_members;
create policy "members: quitter" on public.household_members
  for delete using (user_id = auth.uid());

drop policy if exists "shopping: foyer" on public.shopping_items;
create policy "shopping: foyer" on public.shopping_items
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));

drop policy if exists "tasks: foyer" on public.tasks;
create policy "tasks: foyer" on public.tasks
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));

-- ---------- Créer / rejoindre un foyer ----------
create or replace function public.create_household(p_name text, p_display_name text)
returns public.households language plpgsql security definer set search_path = public as $$
declare h public.households;
begin
  if auth.uid() is null then raise exception 'Non connecté'; end if;
  insert into households(name) values (coalesce(nullif(trim(p_name), ''), 'Notre foyer')) returning * into h;
  insert into household_members(household_id, user_id, display_name) values (h.id, auth.uid(), trim(p_display_name));
  return h;
end $$;

create or replace function public.join_household(p_code text, p_display_name text)
returns public.households language plpgsql security definer set search_path = public as $$
declare h public.households;
begin
  if auth.uid() is null then raise exception 'Non connecté'; end if;
  select * into h from households where invite_code = upper(trim(p_code));
  if h.id is null then raise exception 'Code d''invitation inconnu'; end if;
  insert into household_members(household_id, user_id, display_name) values (h.id, auth.uid(), trim(p_display_name));
  return h;
end $$;

grant execute on function public.create_household(text, text) to authenticated;
grant execute on function public.join_household(text, text) to authenticated;

-- ---------- Temps réel : les changements apparaissent chez l'autre instantanément ----------
do $$ begin
  begin alter publication supabase_realtime add table public.shopping_items; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.tasks; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.household_members; exception when duplicate_object then null; end;
end $$;

-- =====================================================================
-- Ajouts version web : dépenses communes + notifications push
-- =====================================================================

create table if not exists public.expenses (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name         text not null,
  provider     text,
  category     text not null default 'autre'
               check (category in ('logement','energie','telecom','assurance','abonnement','transport','banque','credit','autre')),
  amount       numeric(10,2) not null check (amount >= 0),
  frequency    text not null default 'mensuel' check (frequency in ('mensuel','trimestriel','annuel')),
  paid_by      uuid references auth.users(id) on delete set null, -- null = compte commun
  contract_end date,
  notes        text,
  reviewed_at  date,
  created_by   uuid references auth.users(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now()
);
create index if not exists expenses_household_idx on public.expenses(household_id);
alter table public.expenses enable row level security;
drop policy if exists "expenses: foyer" on public.expenses;
create policy "expenses: foyer" on public.expenses
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));

-- Liste de la valise (même contenu que valise.sql, pour les bases déjà installées)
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

-- Abonnements aux notifications (un par appareil)
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade default auth.uid(),
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "push: les miens" on public.push_subscriptions;
create policy "push: les miens" on public.push_subscriptions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Suivi des rappels envoyés ; remis à zéro si l'échéance, le délai ou la personne change.
alter table public.tasks add column if not exists reminder_sent_at timestamptz;

create or replace function public.reset_task_reminder()
returns trigger language plpgsql as $$
begin
  if new.due_at is distinct from old.due_at
     or new.remind_days_before is distinct from old.remind_days_before
     or new.assigned_to is distinct from old.assigned_to
     or (old.done and not new.done) then
    new.reminder_sent_at := null;
  end if;
  return new;
end $$;
drop trigger if exists tasks_reset_reminder on public.tasks;
create trigger tasks_reset_reminder before update on public.tasks
  for each row execute function public.reset_task_reminder();

do $$ begin
  begin alter publication supabase_realtime add table public.expenses; exception when duplicate_object then null; end;
end $$;

-- Accès de l'appli aux tables (les nouveaux projets Supabase ne le donnent plus automatiquement ;
-- la sécurité reste assurée par les règles RLS ci-dessus).
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.households, public.household_members, public.shopping_items,
  public.tasks, public.expenses, public.push_subscriptions to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
