-- Geocoder comparte proyecto (y auth.users) con otras aplicaciones: tener cuenta
-- no da acceso. Solo entra quien este en geocoder.members y activo.

create schema geocoder;

create table geocoder.members (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  role       text not null default 'user' check (role in ('admin', 'user')),
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

create table geocoder.error_logs (
  id         bigint generated always as identity primary key,
  user_id    uuid default auth.uid() references auth.users (id) on delete set null,
  reference  text not null check (char_length(reference) <= 20),
  provider   text not null check (char_length(provider) <= 40),
  message    text not null check (char_length(message) <= 500),
  detail     text check (char_length(detail) <= 2000),
  created_at timestamptz not null default now()
);

create index error_logs_created_at_idx on geocoder.error_logs (created_at desc);
create index error_logs_user_id_idx on geocoder.error_logs (user_id);

-- security definer para que las politicas puedan consultar members sin recursion.
create function geocoder.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from geocoder.members
    where user_id = (select auth.uid()) and is_active
  );
$$;

create function geocoder.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from geocoder.members
    where user_id = (select auth.uid()) and is_active and role = 'admin'
  );
$$;

revoke all on function geocoder.is_member(), geocoder.is_admin() from public;
grant execute on function geocoder.is_member(), geocoder.is_admin() to authenticated;

alter table geocoder.members enable row level security;
alter table geocoder.error_logs enable row level security;

-- Sin escritura desde el cliente: las altas se hacen desde el servidor.
create policy members_select on geocoder.members
  for select to authenticated
  using (user_id = (select auth.uid()) or (select geocoder.is_admin()));

create policy error_logs_insert on geocoder.error_logs
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select geocoder.is_member()));

create policy error_logs_select on geocoder.error_logs
  for select to authenticated
  using ((select geocoder.is_admin()));

grant usage on schema geocoder to authenticated, service_role;
grant select on geocoder.members to authenticated;
grant select, insert on geocoder.error_logs to authenticated;
grant all on all tables in schema geocoder to service_role;
