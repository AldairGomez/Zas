-- ============================================================================
--  Zas! · Juego del Ángel · Esquema + Row Level Security para Supabase
--  ---------------------------------------------------------------------------
--  Cómo usarlo:
--    1. Crea un proyecto en https://supabase.com
--    2. Dashboard → SQL Editor → New query
--    3. Pega TODO este archivo y pulsa "Run"
--
--  Diseño de seguridad:
--    · profiles           → solo username. El email vive en auth.users y NUNCA
--                           se expone en la API pública.
--    · events             → visibles solo para organizador y participantes.
--    · event_participants → el organizador añade/quita gente solo antes del sorteo.
--    · assignments        → cada usuario SOLO puede leer su propia fila
--                           (angel_id = auth.uid()). El sorteo se ejecuta en una
--                           función SECURITY DEFINER, así nadie puede insertar
--                           ni leer asignaciones ajenas desde el cliente.
--    · app_admins         → administradores globales. Ven cualquier evento y
--                           pueden emparejar a mano SOLO antes del sorteo; una
--                           vez sorteado, ni el admin puede cambiarlo.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0. Extensiones
-- ---------------------------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- 1. Tablas
-- ---------------------------------------------------------------------------

-- Perfil público. Se crea automáticamente al registrarse (trigger más abajo).
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  username   text not null,
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[A-Za-z0-9_.-]{3,24}$')
);

comment on table public.profiles is
  'Perfil público del jugador. El email no se guarda aquí: permanece en auth.users.';

-- Username único sin distinguir mayúsculas/minúsculas.
create unique index if not exists profiles_username_lower_key
  on public.profiles (lower(username));

-- Evento del Juego del Ángel.
create table if not exists public.events (
  id               uuid primary key default gen_random_uuid(),
  organizer_id     uuid not null,
  name             text not null,
  suggested_amount numeric(12, 2) not null default 0,
  currency         text not null default 'EUR',
  exchange_date    date not null,
  drawn_at         timestamptz,
  created_at       timestamptz not null default now(),
  constraint events_organizer_id_fkey foreign key (organizer_id)
    references public.profiles (id) on delete cascade,
  constraint events_name_len check (char_length(btrim(name)) between 1 and 120),
  constraint events_amount_ok check (suggested_amount >= 0),
  constraint events_currency_ok check (currency ~ '^[A-Z]{3}$')
);

-- Participantes inscritos en cada evento.
create table if not exists public.event_participants (
  event_id  uuid not null,
  user_id   uuid not null,
  joined_at timestamptz not null default now(),
  primary key (event_id, user_id),
  constraint event_participants_event_id_fkey foreign key (event_id)
    references public.events (id) on delete cascade,
  constraint event_participants_user_id_fkey foreign key (user_id)
    references public.profiles (id) on delete cascade
);

-- Resultado del sorteo: angel_id regala a giftee_id dentro de event_id.
create table if not exists public.assignments (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null,
  angel_id   uuid not null,
  giftee_id  uuid not null,
  created_at timestamptz not null default now(),
  constraint assignments_event_id_fkey foreign key (event_id)
    references public.events (id) on delete cascade,
  constraint assignments_angel_id_fkey foreign key (angel_id)
    references public.profiles (id) on delete cascade,
  constraint assignments_giftee_id_fkey foreign key (giftee_id)
    references public.profiles (id) on delete cascade,
  -- Nadie se regala a sí mismo.
  constraint assignments_not_self check (angel_id <> giftee_id),
  -- Un ángel por evento y un regalado por evento (derangement perfecto).
  constraint assignments_unique_angel unique (event_id, angel_id),
  constraint assignments_unique_giftee unique (event_id, giftee_id)
);

create index if not exists event_participants_user_idx
  on public.event_participants (user_id);
create index if not exists assignments_angel_idx
  on public.assignments (angel_id);
create index if not exists assignments_event_idx
  on public.assignments (event_id);

-- Administradores globales de la plataforma, independientes de quién organiza
-- cada evento. Se gestionan SOLO desde el SQL Editor (o con service_role):
-- la tabla no tiene políticas RLS, así que la API no puede leerla ni tocarla.
create table if not exists public.app_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Funciones auxiliares (SECURITY DEFINER)
--    Evitan recursión de políticas y permiten comprobar pertenencia sin
--    exponer datos de otras filas.
-- ---------------------------------------------------------------------------
create or replace function public.is_event_participant(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.event_participants
    where event_id = p_event
      and user_id = auth.uid()
  );
$$;

create or replace function public.is_event_organizer(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.events
    where id = p_event
      and organizer_id = auth.uid()
  );
$$;

create or replace function public.can_view_event(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_event_organizer(p_event)
      or public.is_event_participant(p_event);
$$;

create or replace function public.is_event_drawn(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.events
    where id = p_event
      and drawn_at is not null
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Perfil automático al registrarse
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_base text;
begin
  v_base := btrim(coalesce(new.raw_user_meta_data ->> 'username', ''));

  if v_base = '' then
    v_base := split_part(coalesce(new.email, ''), '@', 1);
  end if;

  v_base := regexp_replace(v_base, '[^A-Za-z0-9_.-]', '', 'g');
  v_base := left(v_base, 24);

  if char_length(v_base) < 3 then
    v_base := 'jugador_' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;

  begin
    insert into public.profiles (id, username) values (new.id, v_base);
  exception when unique_violation then
    -- El username ya existe: añadimos un sufijo único.
    insert into public.profiles (id, username)
    values (
      new.id,
      left(v_base, 18) || '_' || substr(replace(new.id::text, '-', ''), 1, 4)
    )
    on conflict (id) do nothing;
  end;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Al crear un evento, el organizador se añade automáticamente como participante.
create or replace function public.add_organizer_as_participant()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.event_participants (event_id, user_id)
  values (new.id, new.organizer_id)
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists events_add_organizer on public.events;
create trigger events_add_organizer
  after insert on public.events
  for each row execute function public.add_organizer_as_participant();

-- ---------------------------------------------------------------------------
-- 4. Utilidades de registro y búsqueda
-- ---------------------------------------------------------------------------

-- ¿Está libre ese username? (granted a anon porque se usa antes de registrarse)
create or replace function public.username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    p_username is not null
    and btrim(p_username) ~ '^[A-Za-z0-9_.-]{3,24}$'
    and not exists (
      select 1
      from public.profiles
      where lower(username) = lower(btrim(p_username))
    );
$$;

-- Busca usuarios registrados por username O por email (nunca devuelve el email).
create or replace function public.search_profiles(p_query text)
returns table (id uuid, username text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id, p.username
  from public.profiles p
  join auth.users u on u.id = p.id
  where auth.uid() is not null
    and btrim(coalesce(p_query, '')) <> ''
    and char_length(btrim(p_query)) >= 2
    and p.id <> auth.uid()
    and (
      p.username ilike '%' || btrim(p_query) || '%'
      or u.email ilike '%' || btrim(p_query) || '%'
    )
  order by (lower(p.username) = lower(btrim(p_query))) desc, p.username
  limit 10;
$$;

-- Crea el perfil si por algún motivo no existe (p. ej. usuario creado desde el
-- panel de Supabase). Devuelve siempre el perfil del usuario autenticado.
create or replace function public.ensure_profile()
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles;
  v_email   text;
  v_base    text;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles where id = auth.uid();
  if found then
    return v_profile;
  end if;

  select email into v_email from auth.users where id = auth.uid();

  v_base := regexp_replace(
    split_part(coalesce(v_email, ''), '@', 1),
    '[^A-Za-z0-9_.-]', '', 'g'
  );
  v_base := left(v_base, 24);

  if char_length(v_base) < 3 then
    v_base := 'jugador_' || substr(replace(auth.uid()::text, '-', ''), 1, 6);
  end if;

  insert into public.profiles (id, username)
  values (
    auth.uid(),
    left(v_base, 18) || '_' || substr(replace(auth.uid()::text, '-', ''), 1, 4)
  )
  on conflict (id) do nothing
  returning * into v_profile;

  if v_profile.id is null then
    select * into v_profile from public.profiles where id = auth.uid();
  end if;

  return v_profile;
end;
$$;

-- ¿El usuario autenticado es administrador global? Se usa en las políticas RLS
-- y en las funciones de administración. La tabla app_admins no es legible desde
-- la API: solo esta función (SECURITY DEFINER) puede consultarla.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.app_admins where user_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------------
-- 5. Sorteo (SOLO organizador, SOLO desde esta función)
--    Genera un ciclo cerrado aleatorio: nadie se saca a sí mismo y todos
--    regalan y reciben exactamente un regalo.
-- ---------------------------------------------------------------------------
create or replace function public.run_draw(p_event uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_participants uuid[];
  v_total        integer;
  v_i            integer;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.events
    where id = p_event and organizer_id = auth.uid()
  ) then
    raise exception 'Solo el organizador puede realizar el sorteo.'
      using errcode = '42501';
  end if;

  select array_agg(user_id order by random())
    into v_participants
  from public.event_participants
  where event_id = p_event;

  v_total := coalesce(array_length(v_participants, 1), 0);

  if v_total < 2 then
    raise exception 'Necesitas al menos 2 participantes para sortear.'
      using errcode = 'P0001';
  end if;

  -- Si se vuelve a sortear, se reemplaza el resultado anterior.
  delete from public.assignments where event_id = p_event;

  for v_i in 1..v_total loop
    insert into public.assignments (event_id, angel_id, giftee_id)
    values (
      p_event,
      v_participants[v_i],
      v_participants[case when v_i = v_total then 1 else v_i + 1 end]
    );
  end loop;

  -- Conservamos la fecha del primer sorteo si ya estaba marcado.
  update public.events
     set drawn_at = coalesce(drawn_at, now())
   where id = p_event;

  return v_total;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5b. Emparejamiento manual (SOLO administrador, SOLO antes del sorteo)
--     Recibe un array JSON [{ "angel_id": "...", "giftee_id": "..." }, ...]
--     con TODOS los participantes del evento. Valida el reparto completo y
--     cierra el sorteo (drawn_at). Si el evento ya fue sorteado, falla: ni el
--     administrador puede cambiar el resultado.
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_pairs(p_event uuid, p_pairs jsonb)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_drawn    timestamptz;
  v_angels   uuid[];
  v_giftees  uuid[];
  v_pairs    integer;
  v_expected integer;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;

  if not public.is_admin() then
    raise exception 'Solo un administrador puede emparejar manualmente.'
      using errcode = '42501';
  end if;

  select drawn_at into v_drawn from public.events where id = p_event;
  if not found then
    raise exception 'El evento no existe.' using errcode = 'P0001';
  end if;

  if v_drawn is not null then
    raise exception 'El sorteo ya se realizó: no se pueden modificar las parejas.'
      using errcode = 'P0001';
  end if;

  if p_pairs is null or jsonb_typeof(p_pairs) <> 'array' then
    raise exception 'El emparejamiento no tiene un formato válido.'
      using errcode = 'P0001';
  end if;

  begin
    select array_agg((item ->> 'angel_id')::uuid),
           array_agg((item ->> 'giftee_id')::uuid)
      into v_angels, v_giftees
      from jsonb_array_elements(p_pairs) as item;
  exception
    when others then
      raise exception 'El emparejamiento contiene identificadores no válidos.'
        using errcode = 'P0001';
  end;

  v_pairs := coalesce(array_length(v_angels, 1), 0);

  if v_pairs = 0 then
    raise exception 'No hay parejas para guardar.' using errcode = 'P0001';
  end if;

  if exists (select 1 from unnest(v_angels) as x where x is null)
     or exists (select 1 from unnest(v_giftees) as x where x is null) then
    raise exception 'Todos los emparejamientos deben tener ángel y regalado.'
      using errcode = 'P0001';
  end if;

  if exists (
    select 1
      from unnest(v_angels, v_giftees) as t(angel, giftee)
     where t.angel = t.giftee
  ) then
    raise exception 'Nadie puede regalarse a sí mismo.' using errcode = 'P0001';
  end if;

  if (select count(distinct x) from unnest(v_angels) as x) <> v_pairs
     or (select count(distinct x) from unnest(v_giftees) as x) <> v_pairs then
    raise exception 'Cada participante debe aparecer una sola vez como ángel y como regalado.'
      using errcode = 'P0001';
  end if;

  select count(*) into v_expected
    from public.event_participants
   where event_id = p_event;

  if v_pairs <> v_expected then
    raise exception 'Debes emparejar a los % participantes del evento.', v_expected
      using errcode = 'P0001';
  end if;

  if exists (
    select 1
      from unnest(v_angels, v_giftees) as t(angel, giftee)
     where not exists (
             select 1 from public.event_participants
              where event_id = p_event and user_id = t.angel
           )
        or not exists (
             select 1 from public.event_participants
              where event_id = p_event and user_id = t.giftee
           )
  ) then
    raise exception 'Hay personas que no participan en este evento.'
      using errcode = 'P0001';
  end if;

  -- No debería haber asignaciones previas (drawn_at es null), pero limpiamos
  -- por si se crearon manualmente desde el panel de Supabase.
  delete from public.assignments where event_id = p_event;

  insert into public.assignments (event_id, angel_id, giftee_id)
  select p_event, t.angel, t.giftee
    from unnest(v_angels, v_giftees) as t(angel, giftee);

  update public.events
     set drawn_at = now()
   where id = p_event;

  return v_pairs;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles           enable row level security;
alter table public.events             enable row level security;
alter table public.event_participants enable row level security;
alter table public.assignments        enable row level security;
alter table public.app_admins         enable row level security;

-- --------------------------------- profiles --------------------------------
drop policy if exists profiles_select_authenticated on public.profiles;
create policy profiles_select_authenticated
  on public.profiles
  for select
  to authenticated
  using (true);

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self
  on public.profiles
  for insert
  to authenticated
  with check (id = auth.uid());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ---------------------------------- events ---------------------------------
drop policy if exists events_select_members on public.events;
create policy events_select_members
  on public.events
  for select
  to authenticated
  using (public.can_view_event(id) or public.is_admin());

drop policy if exists events_insert_own on public.events;
create policy events_insert_own
  on public.events
  for insert
  to authenticated
  with check (organizer_id = auth.uid());

drop policy if exists events_update_organizer on public.events;
create policy events_update_organizer
  on public.events
  for update
  to authenticated
  using (organizer_id = auth.uid())
  with check (organizer_id = auth.uid());

drop policy if exists events_delete_organizer on public.events;
create policy events_delete_organizer
  on public.events
  for delete
  to authenticated
  using (organizer_id = auth.uid());

-- ---------------------------- event_participants ---------------------------
drop policy if exists participants_select_members on public.event_participants;
create policy participants_select_members
  on public.event_participants
  for select
  to authenticated
  using (public.can_view_event(event_id) or public.is_admin());

drop policy if exists participants_insert_organizer on public.event_participants;
create policy participants_insert_organizer
  on public.event_participants
  for insert
  to authenticated
  with check (
    public.is_event_organizer(event_id)
    and not public.is_event_drawn(event_id)
  );

drop policy if exists participants_delete_before_draw on public.event_participants;
create policy participants_delete_before_draw
  on public.event_participants
  for delete
  to authenticated
  using (
    (public.is_event_organizer(event_id) or user_id = auth.uid())
    and not public.is_event_drawn(event_id)
  );

-- ------------------------------- assignments -------------------------------
-- Única política: cada usuario ve SOLO la fila en la que es el ángel.
-- No hay políticas de INSERT/UPDATE/DELETE: el sorteo solo ocurre dentro de
-- public.run_draw(), que se ejecuta como SECURITY DEFINER.
drop policy if exists assignments_select_own on public.assignments;
create policy assignments_select_own
  on public.assignments
  for select
  to authenticated
  using (angel_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 7. Permisos
--    Supabase concede permisos amplios por defecto; los recortamos para que
--    RLS + estos grants formen una doble barrera.
-- ---------------------------------------------------------------------------
revoke all on public.profiles           from anon, authenticated;
revoke all on public.events             from anon, authenticated;
revoke all on public.event_participants from anon, authenticated;
revoke all on public.assignments        from anon, authenticated;
revoke all on public.app_admins         from anon, authenticated;

grant select, insert on public.profiles to authenticated;
grant update (username) on public.profiles to authenticated;

grant select, insert, delete on public.events to authenticated;
grant update (name, suggested_amount, currency, exchange_date)
  on public.events to authenticated;

grant select, insert, delete on public.event_participants to authenticated;

-- Solo lectura: las asignaciones se crean únicamente con run_draw().
grant select on public.assignments to authenticated;

-- Funciones internas: nada para anon.
revoke execute on function public.is_event_participant(uuid) from public, anon;
revoke execute on function public.is_event_organizer(uuid)   from public, anon;
revoke execute on function public.can_view_event(uuid)       from public, anon;
revoke execute on function public.is_event_drawn(uuid)       from public, anon;
revoke execute on function public.search_profiles(text)      from public, anon;
revoke execute on function public.ensure_profile()           from public, anon;
revoke execute on function public.run_draw(uuid)             from public, anon;
revoke execute on function public.is_admin()                 from public, anon;
revoke execute on function public.admin_set_pairs(uuid, jsonb) from public, anon;

grant execute on function public.is_event_participant(uuid) to authenticated;
grant execute on function public.is_event_organizer(uuid)   to authenticated;
grant execute on function public.can_view_event(uuid)       to authenticated;
grant execute on function public.is_event_drawn(uuid)       to authenticated;
grant execute on function public.search_profiles(text)      to authenticated;
grant execute on function public.ensure_profile()           to authenticated;
grant execute on function public.run_draw(uuid)             to authenticated;
grant execute on function public.is_admin()                 to authenticated;
grant execute on function public.admin_set_pairs(uuid, jsonb) to authenticated;

-- Necesaria antes de iniciar sesión (pantalla de registro).
revoke execute on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 8. Comprobación rápida (opcional)
--    Debe devolver las 5 tablas con rowsecurity = true.
-- ---------------------------------------------------------------------------
-- select tablename, rowsecurity
-- from pg_tables
-- where schemaname = 'public'
--   and tablename in ('profiles', 'events', 'event_participants', 'assignments', 'app_admins');

-- ---------------------------------------------------------------------------
-- 9. Nombrar administradores (opcional)
--    1) El usuario debe estar registrado en la app (o creado en Authentication).
--    2) Ejecuta esto con SU email:
-- ---------------------------------------------------------------------------
-- insert into public.app_admins (user_id)
-- select id from auth.users where email = 'admin@ejemplo.com'
-- on conflict (user_id) do nothing;
--
-- Para quitar el rol:
-- delete from public.app_admins
--  where user_id = (select id from auth.users where email = 'admin@ejemplo.com');
