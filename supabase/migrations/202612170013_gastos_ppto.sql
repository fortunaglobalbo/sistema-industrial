-- Módulo de Presupuesto de Gastos Corporativo (ENDE DEORURO S.A. -> ENDE Corporación)
begin;

create table if not exists public.gastos_ppto_workspaces (
  id text primary key,
  fiscal_year integer not null default 2027,
  version_name text not null,
  status text not null default 'En Elaboración',
  tax_mode text not null default 'NETO_87_A_100' check (tax_mode in ('NETO_87_A_100', 'FACTURADO_100')),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  updated_by text not null default 'Presupuestos ENDE DEORURO',
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_gastos_ppto_year on public.gastos_ppto_workspaces(fiscal_year desc, updated_at desc);

alter table public.gastos_ppto_workspaces enable row level security;

drop policy if exists "Permitir todo a todos en gastos_ppto_workspaces" on public.gastos_ppto_workspaces;
create policy "Permitir todo a todos en gastos_ppto_workspaces"
  on public.gastos_ppto_workspaces for all using (true) with check (true);

notify pgrst, 'reload schema';

commit;
