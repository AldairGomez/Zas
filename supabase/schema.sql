-- ============================================================================
--  Zas! · Juego del Ángel · Esquema + Row Level Security para Supabase
--  ---------------------------------------------------------------------------
--  Cómo usarlo:
--    1. Crea un proyecto en https://supabase.com
--    2. Dashboard → SQL Editor → New query
--    3. Pega TODO este archivo y pulsa "Run"
--
--  Diseño de seguridad:
--    · profiles           → nombre visible y código público de invitación. El
--                           nombre no identifica de forma única: el código sí.
--                           El email vive en auth.users y NUNCA se expone.
--    · events             → visibles solo para organizador y participantes.
--    · event_participants → solo se entra aceptando una invitación. Las bajas
--                           pasan por leave_event/remove_participant, que
--                           bloquean el evento y respetan el sorteo.
--    · event_invitations  → invitaciones pendientes/aceptadas/rechazadas.
--                           La aceptación se hace con una función SECURITY
--                           DEFINER; no se puede insertar directamente.
--    · player_sheets      → ficha de gustos, cuidados y pistas. Solo su dueño
--                           puede editarla; el Ángel asignado puede leerla
--                           cuando el evento ya está sorteado.
--    · assignments        → cada usuario puede leer su propia fila
--                           (angel_id = auth.uid()); los administradores pueden
--                           leer todas. El sorteo se ejecuta en una función
--                           SECURITY DEFINER, así nadie puede insertar ni leer
--                           asignaciones ajenas desde el cliente.
--    · app_admins         → administradores globales. Ven cualquier evento y
--                           pueden consultar y ajustar las parejas antes o
--                           después del sorteo.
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
  -- Código público para invitar sin ambigüedad (se rellena más abajo).
  code       text,
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (
    username = btrim(username)
    and char_length(username) between 2 and 40
    and username ~ '^[A-Za-zÀ-ÖØ-öø-ÿ0-9 .''_-]+$'
    and username ~ '[A-Za-zÀ-ÖØ-öø-ÿ0-9]'
  )
);

-- Compatibilidad con bases creadas antes de existir el código de usuario.
alter table public.profiles add column if not exists code text;

-- El nombre visible ya no es un identificador único: puede repetirse y admite
-- nombres normales con espacios y acentos. El código público es el que permite
-- invitar o buscar a una persona concreta sin ambigüedad.
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles add constraint profiles_username_format check (
  username = btrim(username)
  and char_length(username) between 2 and 40
  and username ~ '^[A-Za-zÀ-ÖØ-öø-ÿ0-9 .''_-]+$'
  and username ~ '[A-Za-zÀ-ÖØ-öø-ÿ0-9]'
);
drop index if exists public.profiles_username_lower_key;

comment on table public.profiles is
  'Perfil público del jugador. El email no se guarda aquí: permanece en auth.users.';
comment on column public.profiles.username is
  'Nombre visible. Puede repetirse; el código público identifica al usuario.';
comment on column public.profiles.code is
  'Código público de 8 caracteres para invitar a un usuario sin confundirlo con otro.';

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

-- Invitaciones a participar. El organizador invita por código de usuario y el
-- invitado acepta o rechaza desde su bandeja de avisos.
create table if not exists public.event_invitations (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null,
  inviter_id   uuid not null,
  invitee_id   uuid not null,
  status       text not null default 'pending',
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  constraint event_invitations_event_id_fkey foreign key (event_id)
    references public.events (id) on delete cascade,
  constraint event_invitations_inviter_id_fkey foreign key (inviter_id)
    references public.profiles (id) on delete cascade,
  constraint event_invitations_invitee_id_fkey foreign key (invitee_id)
    references public.profiles (id) on delete cascade,
  constraint event_invitations_status_ok
    check (status in ('pending', 'accepted', 'rejected')),
  constraint event_invitations_unique_invitee unique (event_id, invitee_id)
);

-- Ficha de jugador: gustos, disgustos y pistas. Es única por usuario y se
-- reutiliza en todos los eventos en los que participe.
-- Valida la lista de regalos sugeridos: hasta 3 textos no vacíos de 80
-- caracteres. Se usa en un CHECK porque las restricciones no admiten subconsultas.
create or replace function public.player_sheet_gifts_ok(p_gifts text[])
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select coalesce(cardinality(p_gifts), 0) <= 3
     and not exists (
       select 1
       from unnest(p_gifts) as gift
       where gift is null
          or btrim(gift) = ''
          or char_length(gift) > 80
     );
$$;

create table if not exists public.player_sheets (
  user_id               uuid primary key,
  snacks                text[] not null default '{}',
  drinks                text[] not null default '{}',
  specific_craving      text,
  smile_triggers        text[] not null default '{}',
  aesthetic             text[] not null default '{}',
  hidden_gem            text,
  suggested_gifts       text[] not null default '{}',
  avoid_list            text[] not null default '{}',
  red_alert             text,
  fun_clue              text,
  preferred_angel_vibe  text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint player_sheets_user_id_fkey foreign key (user_id)
    references public.profiles (id) on delete cascade,
  constraint player_sheets_snacks_ok check (
    snacks <@ array[
      'Chocolate',
      'Papas fritas / piqueos',
      'Galletas',
      'Frutas / frutos secos',
      'Gomitas / caramelos',
      'Algo salado/picante',
      'Nada de snacks'
    ]::text[]
    and cardinality(snacks) <= 3
  ),
  constraint player_sheets_drinks_ok check (
    drinks <@ array[
      'Café caliente',
      'Café frío / helado',
      'Infusión / té / mate',
      'Gaseosa',
      'Jugo / refresco',
      'Agua con o sin gas',
      'Algo frío bien dulce'
    ]::text[]
    and cardinality(drinks) <= 2
  ),
  constraint player_sheets_smile_ok check (
    smile_triggers <@ array[
      'Mensajes o notas graciosas',
      'Memes / videos cortos',
      'Música / playlists',
      'Detalles útiles de escritorio',
      'Cosas de papelería / stickers',
      'Retos divertidos',
      'Sorpresas discretas'
    ]::text[]
    and cardinality(smile_triggers) <= 3
  ),
  constraint player_sheets_aesthetic_ok check (
    aesthetic <@ array[
      'Tonos pastel',
      'Colores vivos / neón',
      'Oscuro / minimalista',
      'Tierra / cálido',
      'Clásico / limpio',
      'Me da igual mientras combine'
    ]::text[]
    and cardinality(aesthetic) <= 2
  ),
  constraint player_sheets_avoid_ok check (
    avoid_list <@ array[
      'Muy dulce',
      'Muy picante',
      'Sabores artificiales / mentolados',
      'Bromas pesadas',
      'Que me expongan en público',
      'Cosas con olor fuerte',
      'Adornos que ocupan espacio'
    ]::text[]
    and cardinality(avoid_list) <= 4
  ),
  constraint player_sheets_vibe_ok check (
    preferred_angel_vibe is null
    or preferred_angel_vibe in (
      'Tierno y atento',
      'Equilibrado (un poco de todo)',
      'Juguetón / con bromas sanas'
    )
  ),
  constraint player_sheets_text_lengths check (
    (specific_craving is null or char_length(specific_craving) <= 80)
    and (hidden_gem is null or char_length(hidden_gem) <= 100)
    and (red_alert is null or char_length(red_alert) <= 120)
    and (fun_clue is null or char_length(fun_clue) <= 100)
  )
);

-- Compatibilidad con instalaciones que ya tenían la ficha: añade la nueva
-- sección de regalos sin tocar las filas existentes y reaplica su validación.
alter table public.player_sheets
  add column if not exists suggested_gifts text[] not null default '{}';

alter table public.player_sheets
  drop constraint if exists player_sheets_gifts_ok;
alter table public.player_sheets
  add constraint player_sheets_gifts_ok
  check (public.player_sheet_gifts_ok(suggested_gifts));

comment on table public.player_sheets is
  'Ficha de gustos, cuidados y pistas del jugador. Se reutiliza en todos sus eventos.';

-- Mantiene updated_at al día sin depender del cliente.
create or replace function public.touch_player_sheet()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists player_sheets_touch_updated_at on public.player_sheets;
create trigger player_sheets_touch_updated_at
  before update on public.player_sheets
  for each row execute function public.touch_player_sheet();

create index if not exists event_participants_user_idx
  on public.event_participants (user_id);

create index if not exists assignments_angel_idx
  on public.assignments (angel_id);
create index if not exists assignments_event_idx
  on public.assignments (event_id);
create index if not exists event_invitations_invitee_idx
  on public.event_invitations (invitee_id, status);
create index if not exists event_invitations_event_idx
  on public.event_invitations (event_id);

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

-- Genera un código de invitación único. Se usa como valor por defecto de
-- profiles.code; el alfabeto evita caracteres confundibles (0/O, 1/I).
create or replace function public.generate_user_code()
returns text
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code     text;
  v_taken    boolean;
  v_i        integer;
begin
  loop
    v_code := '';
    for v_i in 1..8 loop
      v_code := v_code || substr(
        v_alphabet,
        1 + floor(random() * length(v_alphabet))::integer,
        1
      );
    end loop;

    select exists (
      select 1 from public.profiles where upper(code) = v_code
    ) into v_taken;

    exit when not v_taken;
  end loop;

  return v_code;
end;
$$;

-- Rellena los perfiles existentes y deja el código listo para nuevas cuentas.
-- Se hace fila a fila para que cada SELECT de generate_user_code vea los
-- códigos ya asignados en esta misma migración.
do $$
declare
  v_profile_id uuid;
begin
  for v_profile_id in
    select id from public.profiles where code is null
  loop
    update public.profiles
       set code = public.generate_user_code()
     where id = v_profile_id;
  end loop;
end $$;

alter table public.profiles
  alter column code set default public.generate_user_code();

alter table public.profiles
  alter column code set not null;

create unique index if not exists profiles_code_key
  on public.profiles (upper(code));

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'profiles_code_format'
       and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_code_format check (code ~ '^[A-Z0-9]{8}$');
  end if;
end $$;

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

-- ¿El usuario autenticado es el Ángel asignado a p_user? Permite leer la ficha
-- de la persona regalada solo después de que el evento se haya sorteado.
create or replace function public.is_angel_of(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.assignments a
      join public.events e on e.id = a.event_id
     where a.angel_id = auth.uid()
       and a.giftee_id = p_user
       and e.drawn_at is not null
  );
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

  v_base := regexp_replace(
    v_base,
    '[^A-Za-zÀ-ÖØ-öø-ÿ0-9 .''_-]',
    '',
    'g'
  );
  v_base := btrim(regexp_replace(v_base, '\s+', ' ', 'g'));
  v_base := left(v_base, 40);

  if char_length(v_base) < 2
     or v_base !~ '[A-Za-zÀ-ÖØ-öø-ÿ0-9]' then
    v_base := 'Jugador';
  end if;

  begin
    insert into public.profiles (id, username) values (new.id, v_base);
  exception when unique_violation then
    -- Colisión del código público (muy improbable): al reintentar, el valor
    -- por defecto de `code` se vuelve a generar. El nombre sí puede repetirse.
    insert into public.profiles (id, username)
    values (new.id, v_base)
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

-- El nombre visible no es único y ya no se comprueba su disponibilidad. El
-- código público es el identificador que se comparte para recibir invitaciones.
drop function if exists public.username_available(text);

-- Busca un usuario por su código exacto. No se busca por email ni por
-- coincidencia parcial: así se evita enumerar cuentas y se invita sin errores.
drop function if exists public.search_profiles(text);
create or replace function public.search_profiles(p_query text)
returns table (id uuid, username text, code text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id, p.username, p.code
  from public.profiles p
  where auth.uid() is not null
    and char_length(btrim(coalesce(p_query, ''))) = 8
    and p.id <> auth.uid()
    and upper(p.code) = upper(btrim(p_query))
  order by p.username
  limit 1;
$$;

-- Invita a un usuario (por id; el frontend lo obtiene del código) a un evento.
-- Solo el organizador puede invitar y solo antes del sorteo.
create or replace function public.invite_participant(p_event uuid, p_user uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_drawn      timestamptz;
  v_invitation uuid;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;

  if p_user = auth.uid() then
    raise exception 'No puedes invitarte a ti mismo.' using errcode = 'P0001';
  end if;

  select drawn_at into v_drawn
    from public.events
   where id = p_event
     and organizer_id = auth.uid()
   for update;

  if not found then
    raise exception 'Solo el organizador puede invitar a este evento.'
      using errcode = '42501';
  end if;

  if v_drawn is not null then
    raise exception 'El sorteo ya se realizó: no se pueden enviar invitaciones.'
      using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'Ese usuario no existe.' using errcode = 'P0001';
  end if;

  if exists (
    select 1
      from public.event_participants
     where event_id = p_event
       and user_id = p_user
  ) then
    raise exception 'Ese usuario ya participa en el evento.' using errcode = 'P0001';
  end if;

  insert into public.event_invitations (event_id, inviter_id, invitee_id)
  values (p_event, auth.uid(), p_user)
  on conflict (event_id, invitee_id) do update
    set inviter_id   = excluded.inviter_id,
        status       = 'pending',
        responded_at = null,
        created_at   = now()
  returning id into v_invitation;

  return v_invitation;
end;
$$;

-- Acepta o rechaza una invitación. Al aceptar se añade al usuario a
-- event_participants dentro de la misma transacción.
create or replace function public.respond_invitation(
  p_invitation uuid,
  p_accept boolean
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_invitation public.event_invitations%rowtype;
  v_event_id   uuid;
  v_drawn      timestamptz;
  v_status     text;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;

  -- Primero se bloquea el evento y después la invitación. Así el sorteo y la
  -- respuesta nunca se cruzan: o el invitado entra antes del sorteo, o la
  -- invitación queda rechazada.
  select event_id into v_event_id
    from public.event_invitations
   where id = p_invitation
     and invitee_id = auth.uid();

  if not found then
    raise exception 'La invitación no existe.' using errcode = 'P0001';
  end if;

  select drawn_at into v_drawn
    from public.events
   where id = v_event_id
   for update;

  if not found then
    raise exception 'El evento ya no existe.' using errcode = 'P0001';
  end if;

  select * into v_invitation
    from public.event_invitations
   where id = p_invitation
   for update;

  if not found then
    raise exception 'La invitación ya no existe.' using errcode = 'P0001';
  end if;

  if v_invitation.invitee_id <> auth.uid() then
    raise exception 'Esta invitación no es tuya.' using errcode = '42501';
  end if;

  if v_invitation.status <> 'pending' then
    raise exception 'Esta invitación ya fue respondida.' using errcode = 'P0001';
  end if;

  if coalesce(p_accept, false) then
    if v_drawn is not null then
      raise exception 'El sorteo ya se realizó: esta invitación ya no es válida.'
        using errcode = 'P0001';
    end if;

    insert into public.event_participants (event_id, user_id)
    values (v_invitation.event_id, auth.uid())
    on conflict do nothing;

    v_status := 'accepted';
  else
    v_status := 'rejected';
  end if;

  update public.event_invitations
     set status = v_status,
         responded_at = now()
   where id = v_invitation.id;

  return v_status;
end;
$$;

-- Salir de un evento antes del sorteo. El organizador no puede salir: debe
-- eliminar el evento si quiere cerrarlo.
create or replace function public.leave_event(p_event uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_organizer uuid;
  v_drawn     timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;

  if not exists (
    select 1
      from public.event_participants
     where event_id = p_event
       and user_id = auth.uid()
  ) then
    raise exception 'No participas en este evento.' using errcode = 'P0001';
  end if;

  select organizer_id, drawn_at into v_organizer, v_drawn
    from public.events
   where id = p_event
   for update;

  if not found then
    raise exception 'El evento no existe.' using errcode = 'P0001';
  end if;

  if v_organizer = auth.uid() then
    raise exception 'El organizador no puede salir de su propio evento.'
      using errcode = 'P0001';
  end if;

  if v_drawn is not null then
    raise exception 'El sorteo ya se realizó: no puedes salir del evento.'
      using errcode = 'P0001';
  end if;

  delete from public.event_participants
   where event_id = p_event
     and user_id = auth.uid();

  delete from public.event_invitations
   where event_id = p_event
     and invitee_id = auth.uid();
end;
$$;

-- Quitar a un participante antes del sorteo. Solo el organizador.
create or replace function public.remove_participant(p_event uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_drawn timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;

  select drawn_at into v_drawn
    from public.events
   where id = p_event
     and organizer_id = auth.uid()
   for update;

  if not found then
    raise exception 'Solo el organizador puede quitar participantes.'
      using errcode = '42501';
  end if;

  if v_drawn is not null then
    raise exception 'El sorteo ya se realizó: no se pueden quitar participantes.'
      using errcode = 'P0001';
  end if;

  if p_user = auth.uid() then
    raise exception 'El organizador no puede quitarse a sí mismo del evento.'
      using errcode = 'P0001';
  end if;

  delete from public.event_participants
   where event_id = p_event
     and user_id = p_user;

  delete from public.event_invitations
   where event_id = p_event
     and invitee_id = p_user;
end;
$$;

-- Bandeja de avisos del usuario autenticado. Se resuelve con SECURITY DEFINER
-- para que el invitado vea los datos del evento sin poder leer el evento
-- completo hasta que acepte la invitación.
drop function if exists public.my_invitations();
create or replace function public.my_invitations()
returns table (
  id                 uuid,
  status             text,
  created_at         timestamptz,
  responded_at       timestamptz,
  event_id           uuid,
  event_name         text,
  exchange_date      date,
  suggested_amount   numeric,
  currency           text,
  drawn_at           timestamptz,
  organizer_username text,
  inviter_username   text,
  is_participant     boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    i.id,
    i.status,
    i.created_at,
    i.responded_at,
    e.id,
    e.name,
    e.exchange_date,
    e.suggested_amount,
    e.currency,
    e.drawn_at,
    organizer.username,
    inviter.username,
    exists (
      select 1
        from public.event_participants ep
       where ep.event_id = i.event_id
         and ep.user_id = auth.uid()
    )
  from public.event_invitations i
  join public.events e on e.id = i.event_id
  join public.profiles organizer on organizer.id = e.organizer_id
  join public.profiles inviter on inviter.id = i.inviter_id
  where i.invitee_id = auth.uid()
  order by i.created_at desc
  limit 50;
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
    '[^A-Za-zÀ-ÖØ-öø-ÿ0-9 .''_-]',
    '',
    'g'
  );
  v_base := btrim(regexp_replace(v_base, '\s+', ' ', 'g'));
  v_base := left(v_base, 40);

  if char_length(v_base) < 2
     or v_base !~ '[A-Za-zÀ-ÖØ-öø-ÿ0-9]' then
    v_base := 'Jugador';
  end if;

  begin
    insert into public.profiles (id, username)
    values (auth.uid(), v_base)
    on conflict (id) do nothing
    returning * into v_profile;
  exception when unique_violation then
    -- Si el código generado coincide con otro, se reintenta con uno nuevo.
    insert into public.profiles (id, username)
    values (auth.uid(), v_base)
    on conflict (id) do nothing
    returning * into v_profile;
  end;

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
  v_drawn        timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión.' using errcode = '42501';
  end if;

  -- Bloquea el evento para que un sorteo no pueda cruzarse con otro, con una
  -- invitación o con la salida de un participante.
  select drawn_at into v_drawn
    from public.events
   where id = p_event
     and organizer_id = auth.uid()
   for update;

  if not found then
    raise exception 'Solo el organizador puede realizar el sorteo.'
      using errcode = '42501';
  end if;

  if v_drawn is not null then
    raise exception 'El sorteo ya se realizó y no se puede repetir.'
      using errcode = 'P0001';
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

  -- Limpieza defensiva por si existieran asignaciones manuales sin drawn_at.
  delete from public.assignments where event_id = p_event;

  for v_i in 1..v_total loop
    insert into public.assignments (event_id, angel_id, giftee_id)
    values (
      p_event,
      v_participants[v_i],
      v_participants[case when v_i = v_total then 1 else v_i + 1 end]
    );
  end loop;

  update public.events
     set drawn_at = now()
   where id = p_event;

  -- Las invitaciones que sigan pendientes dejan de tener sentido.
  update public.event_invitations
     set status = 'rejected',
         responded_at = now()
   where event_id = p_event
     and status = 'pending';

  return v_total;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5b. Emparejamiento manual (SOLO administrador, antes o después del sorteo)
--     Recibe un array JSON [{ "angel_id": "...", "giftee_id": "..." }, ...]
--     con TODOS los participantes del evento. Valida el reparto completo y,
--     si el evento aún no se ha sorteado, lo cierra. Si ya estaba sorteado,
--     reemplaza las parejas y conserva la fecha original del sorteo.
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

  select drawn_at into v_drawn
    from public.events
   where id = p_event
   for update;
  if not found then
    raise exception 'El evento no existe.' using errcode = 'P0001';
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

  -- Se reemplazan las asignaciones existentes, tanto si el evento no se había
  -- sorteado como si el administrador corrige un sorteo ya realizado.
  delete from public.assignments where event_id = p_event;

  insert into public.assignments (event_id, angel_id, giftee_id)
  select p_event, t.angel, t.giftee
    from unnest(v_angels, v_giftees) as t(angel, giftee);

  update public.events
     set drawn_at = coalesce(v_drawn, now())
   where id = p_event;

  -- Las invitaciones que sigan pendientes dejan de tener sentido.
  update public.event_invitations
     set status = 'rejected',
         responded_at = now()
   where event_id = p_event
     and status = 'pending';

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
alter table public.event_invitations  enable row level security;
alter table public.player_sheets      enable row level security;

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
  using (organizer_id = auth.uid() and drawn_at is null)
  with check (organizer_id = auth.uid() and drawn_at is null);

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

-- No hay política de INSERT/UPDATE/DELETE: los participantes solo entran
-- aceptando una invitación (respond_invitation) o mediante el trigger del
-- organizador, y solo salen con leave_event/remove_participant, que bloquean
-- el evento y comprueban que todavía no se haya sorteado.
drop policy if exists participants_insert_organizer on public.event_participants;
drop policy if exists participants_delete_before_draw on public.event_participants;

-- ---------------------------- event_invitations ----------------------------
-- El invitado ve las suyas, el organizador ve las que envió y un admin puede
-- revisarlas. Insertar/actualizar solo se hace desde las funciones RPC.
drop policy if exists invitations_select_involved on public.event_invitations;
create policy invitations_select_involved
  on public.event_invitations
  for select
  to authenticated
  using (
    invitee_id = auth.uid()
    or inviter_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists invitations_delete_inviter on public.event_invitations;
create policy invitations_delete_inviter
  on public.event_invitations
  for delete
  to authenticated
  using (
    inviter_id = auth.uid()
    or public.is_event_organizer(event_id)
    or public.is_admin()
  );

-- ------------------------------- player_sheets -----------------------------
-- El dueño lee y edita su ficha; el Ángel asignado puede leer la de su
-- regalado después del sorteo. No hay política de DELETE.
drop policy if exists player_sheets_select_own_or_angel on public.player_sheets;
create policy player_sheets_select_own_or_angel
  on public.player_sheets
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_angel_of(user_id)
    or public.is_admin()
  );

drop policy if exists player_sheets_insert_own on public.player_sheets;
create policy player_sheets_insert_own
  on public.player_sheets
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists player_sheets_update_own on public.player_sheets;
create policy player_sheets_update_own
  on public.player_sheets
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ------------------------------- assignments -------------------------------
-- Cada usuario ve SOLO la fila en la que es el ángel; un administrador puede
-- consultar todas. No hay políticas de INSERT/UPDATE/DELETE: las asignaciones
-- solo se crean dentro de run_draw()/admin_set_pairs(), que se ejecutan como
-- SECURITY DEFINER.
drop policy if exists assignments_select_own on public.assignments;
drop policy if exists assignments_select_own_or_admin on public.assignments;
create policy assignments_select_own_or_admin
  on public.assignments
  for select
  to authenticated
  using (angel_id = auth.uid() or public.is_admin());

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
revoke all on public.event_invitations  from anon, authenticated;
revoke all on public.player_sheets      from anon, authenticated;

grant select on public.profiles to authenticated;
grant insert (id, username) on public.profiles to authenticated;
grant update (username) on public.profiles to authenticated;

-- El cliente no puede fijar drawn_at (ni created_at) al crear un evento.
grant select, delete on public.events to authenticated;
grant insert (id, organizer_id, name, suggested_amount, currency, exchange_date)
  on public.events to authenticated;
grant update (name, suggested_amount, currency, exchange_date)
  on public.events to authenticated;

-- Los participantes solo entran desde respond_invitation() y solo salen desde
-- leave_event()/remove_participant().
grant select on public.event_participants to authenticated;

-- Invitaciones: lectura y cancelación; insertar/responder va por RPC.
grant select, delete on public.event_invitations to authenticated;

-- Ficha de jugador: se crea y actualiza solo desde el propio usuario. Las
-- columnas de identidad y fechas no son editables desde la API.
grant select on public.player_sheets to authenticated;
grant insert (
  user_id, snacks, drinks, specific_craving, smile_triggers, aesthetic,
  hidden_gem, suggested_gifts, avoid_list, red_alert, fun_clue,
  preferred_angel_vibe
) on public.player_sheets to authenticated;
grant update (
  snacks, drinks, specific_craving, smile_triggers, aesthetic,
  hidden_gem, suggested_gifts, avoid_list, red_alert, fun_clue,
  preferred_angel_vibe
) on public.player_sheets to authenticated;

-- Solo lectura: las asignaciones se crean únicamente con run_draw().
grant select on public.assignments to authenticated;

-- Funciones internas: nada para anon.
revoke execute on function public.is_event_participant(uuid) from public, anon;
revoke execute on function public.is_event_organizer(uuid)   from public, anon;
revoke execute on function public.can_view_event(uuid)       from public, anon;
revoke execute on function public.is_event_drawn(uuid)       from public, anon;
revoke execute on function public.is_angel_of(uuid)          from public, anon;
revoke execute on function public.search_profiles(text)      from public, anon;
revoke execute on function public.ensure_profile()           from public, anon;
revoke execute on function public.run_draw(uuid)             from public, anon;
revoke execute on function public.is_admin()                 from public, anon;
revoke execute on function public.admin_set_pairs(uuid, jsonb) from public, anon;
revoke execute on function public.generate_user_code()       from public, anon;
revoke execute on function public.invite_participant(uuid, uuid) from public, anon;
revoke execute on function public.respond_invitation(uuid, boolean) from public, anon;
revoke execute on function public.leave_event(uuid)          from public, anon;
revoke execute on function public.remove_participant(uuid, uuid) from public, anon;
revoke execute on function public.my_invitations()           from public, anon;

grant execute on function public.is_event_participant(uuid) to authenticated;
grant execute on function public.is_event_organizer(uuid)   to authenticated;
grant execute on function public.can_view_event(uuid)       to authenticated;
grant execute on function public.is_event_drawn(uuid)         to authenticated;
grant execute on function public.is_angel_of(uuid)            to authenticated;
grant execute on function public.search_profiles(text)      to authenticated;
grant execute on function public.ensure_profile()           to authenticated;
grant execute on function public.run_draw(uuid)             to authenticated;
grant execute on function public.is_admin()                 to authenticated;
grant execute on function public.admin_set_pairs(uuid, jsonb) to authenticated;
grant execute on function public.generate_user_code()       to authenticated;
grant execute on function public.invite_participant(uuid, uuid) to authenticated;
grant execute on function public.respond_invitation(uuid, boolean) to authenticated;
grant execute on function public.leave_event(uuid)          to authenticated;
grant execute on function public.remove_participant(uuid, uuid) to authenticated;
grant execute on function public.my_invitations()           to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Comprobación rápida (opcional)
--    Debe devolver las 6 tablas con rowsecurity = true.
-- ---------------------------------------------------------------------------
-- select tablename, rowsecurity
-- from pg_tables
-- where schemaname = 'public'
--   and tablename in (
--     'profiles', 'events', 'event_participants', 'assignments',
--     'app_admins', 'event_invitations'
--   );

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
