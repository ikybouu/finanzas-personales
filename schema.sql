create table public.movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  type text not null check (type in ('ingreso','egreso')),
  detail text not null check (char_length(detail) between 1 and 120),
  category text not null,
  method text not null check (method in ('Banca móvil','Efectivo','Tarjeta')),
  account text not null check (account in ('BBVA','BCP Personal','BCP Fijos','Interbank','Banco de la Nación')),
  date date not null,
  amount numeric(12,2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  check (method <> 'Efectivo' or account = 'Interbank')
);
create index on public.movements (user_id, date desc);

create table public.budgets (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  category text not null,
  amount numeric(12,2) not null check (amount >= 0),
  primary key (user_id, category)
);

alter table public.movements enable row level security;
alter table public.budgets enable row level security;

create policy "propios" on public.movements for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "propios" on public.budgets for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.movements, public.budgets to authenticated;
