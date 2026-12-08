-- LAST RULES OS · base de datos en Supabase (reemplaza a Neon, dic-2026).
-- Se corre una vez en Supabase → SQL Editor. Es idempotente (se puede repetir).
-- Solo el servidor del CRM entra, con la llave service_role (RLS activo y sin
-- políticas: la llave pública "anon" no puede leer ni escribir nada).

-- Datos pequeños (contenido del sitio, usuarios, flujos, ajustes, leads, citas…):
-- un registro por clave, como antes en Neon.
create table if not exists public.kv (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Chats: UNA fila por conversación (antes era un solo bloque gigante que se
-- descargaba completo cada 20 segundos: eso agotó la cuota de Neon).
create table if not exists public.convos (
  id text primary key,
  data jsonb not null,
  last_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists convos_updated_idx on public.convos (updated_at desc);
create index if not exists convos_last_idx on public.convos (last_at desc);

-- Fotos de los chats, aparte: el chat guarda solo el enlace /api/media/<id>
-- y el navegador la descarga una sola vez (queda en caché).
create table if not exists public.media (
  id text primary key,
  mime text not null,
  data text not null,
  created_at timestamptz not null default now()
);

alter table public.kv enable row level security;
alter table public.convos enable row level security;
alter table public.media enable row level security;

grant usage on schema public to service_role;
grant select, insert, update, delete on public.kv, public.convos, public.media to service_role;
revoke all on public.kv, public.convos, public.media from anon, authenticated;
