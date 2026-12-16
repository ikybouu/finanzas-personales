-- Ejecutar una sola vez, después de schema.sql
begin;
alter table public.movements
  drop constraint movements_type_check,
  add constraint movements_type_check check (type in ('ingreso','egreso','transferencia')),
  alter column method drop not null,
  add column account_to text check (account_to in ('BBVA','BCP Personal','BCP Fijos','Interbank','Banco de la Nación')),
  add check ((type = 'transferencia') = (account_to is not null)),
  add check (account_to <> account),
  add check (type = 'transferencia' or method is not null);

create table public.balances (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  account text not null check (account in ('BBVA','BCP Personal','BCP Fijos','Interbank','Banco de la Nación')),
  amount numeric(12,2) not null,
  primary key (user_id, account)
);
alter table public.balances enable row level security;
create policy "propios" on public.balances for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.balances to authenticated;
commit;
