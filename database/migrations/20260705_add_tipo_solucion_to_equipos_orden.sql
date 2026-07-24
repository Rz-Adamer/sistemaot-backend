alter table public.equipos_orden
add column if not exists tipo_solucion text;

alter table public.equipos_orden
add column if not exists costo_solucion numeric not null default 0;

alter table public.equipos_orden
drop constraint if exists equipos_orden_tipo_solucion_check;

alter table public.equipos_orden
drop constraint if exists equipos_orden_costo_solucion_check;

alter table public.equipos_orden
add constraint equipos_orden_tipo_solucion_check
check (
  tipo_solucion is null
  or tipo_solucion = any (array[
    'Mantenimiento correctivo'::text,
    'Reparación de impresoras'::text,
    'Recarga y gestión de consumibles'::text,
    'Instalación y configuración'::text,
    'Soporte técnico'::text
  ])
);

alter table public.equipos_orden
add constraint equipos_orden_costo_solucion_check
check (costo_solucion >= 0);

update public.equipos_orden
set
  tipo_solucion = substring(diagnostico_especifico from '\[TIPO_SOLUCION:([^\]]+)\]\s*$'),
  diagnostico_especifico = nullif(
    btrim(regexp_replace(coalesce(diagnostico_especifico, ''), '\n?\[TIPO_SOLUCION:[^\]]+\]\s*$', '')),
    ''
  )
where diagnostico_especifico ~ '\[TIPO_SOLUCION:';

drop policy if exists "Permitir actualización de equipos si la orden es propia" on public.equipos_orden;

create policy "Permitir actualización de equipos si la orden es propia"
on public.equipos_orden
for update
to authenticated
using (
  exists (
    select 1
    from public.ordenes_trabajo ot
    where ot.id = equipos_orden.orden_id
      and ot.dueño_id = auth.uid()
      and ot.deleted_at is null
  )
)
with check (
  exists (
    select 1
    from public.ordenes_trabajo ot
    where ot.id = equipos_orden.orden_id
      and ot.dueño_id = auth.uid()
      and ot.deleted_at is null
  )
);
