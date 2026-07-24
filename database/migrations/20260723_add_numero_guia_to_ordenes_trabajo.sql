alter table public.ordenes_trabajo
  add column if not exists numero_guia character varying(40);

alter table public.ordenes_trabajo
  drop constraint if exists ordenes_trabajo_numero_guia_check;

alter table public.ordenes_trabajo
  add constraint ordenes_trabajo_numero_guia_check
  check (numero_guia is null or numero_guia ~ '^[A-Za-z0-9 ]{1,40}$');
