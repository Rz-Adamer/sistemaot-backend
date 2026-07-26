alter table public.tecnicos enable row level security;

drop policy if exists "Permitir lectura de tecnicos propios" on public.tecnicos;

create policy "Permitir lectura de tecnicos propios"
on public.tecnicos
for select
to authenticated
using (
  U&"due\00F1o_id" = auth.uid()
  and deleted_at is null
);
