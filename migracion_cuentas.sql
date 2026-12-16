-- Ejecutar una sola vez, después de migracion_003.sql
begin;
create table public.accounts (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  position int not null default 0,
  for_income boolean not null default true,
  for_expense boolean not null default true,
  available boolean not null default true,
  active boolean not null default true,
  primary key (user_id, name)
);
alter table public.accounts enable row level security;
create policy "propios" on public.accounts for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.accounts to authenticated;

insert into public.accounts (user_id, name, position, available)
select u.id, c.name, c.pos, c.name <> 'Banco de la Nación'
from auth.users u cross join (values ('BBVA',0),('BCP Personal',1),('BCP Fijos',2),('Interbank',3),('Banco de la Nación',4)) as c(name,pos);

alter table public.movements
  drop constraint movements_account_check,
  drop constraint movements_account_to_check,
  add foreign key (user_id, account) references public.accounts,
  add foreign key (user_id, account_to) references public.accounts;
alter table public.balances
  drop constraint balances_account_check,
  add foreign key (user_id, account) references public.accounts;
alter table public.budgets
  alter column amount set default 0,
  add column excluded boolean not null default false;

-- El "Ahorro" registrado como egreso pasa a ser transferencia a Banco de la Nación
update public.movements set type = 'transferencia', account_to = 'Banco de la Nación', method = null
where type = 'egreso' and category = 'Ahorro' and account <> 'Banco de la Nación';
commit;
