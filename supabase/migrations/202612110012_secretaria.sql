-- Módulo de Secretaría: Recepción, Derivación y Administración de Archivos Digitales
begin;

create sequence if not exists public.secretaria_correlative_seq start with 1;

create table if not exists public.secretaria_documents (
  id uuid primary key default gen_random_uuid(),
  correlative_number integer not null default nextval('public.secretaria_correlative_seq') unique,
  flow_direction text not null default 'ENTRADA' check (flow_direction in ('ENTRADA', 'SALIDA')),
  doc_type text not null,
  cite_number text not null default 'S/N',
  received_date date not null default current_date,
  received_time text not null default '08:30',
  sender_unit text not null,
  sender_name text not null default '',
  target_area text not null,
  target_person text not null default '',
  subject text not null,
  folios text not null default '1',
  priority text not null default 'Normal' check (priority in ('Normal', 'Urgente', 'Muy Urgente')),
  status text not null default 'Recibido',
  observations text not null default '',
  attachments jsonb not null default '[]'::jsonb check (jsonb_typeof(attachments) = 'array'),
  created_by text not null default 'Secretaría',
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists idx_secretaria_docs_date on public.secretaria_documents(received_date desc, correlative_number desc);
create index if not exists idx_secretaria_docs_area on public.secretaria_documents(target_area);
create index if not exists idx_secretaria_docs_type on public.secretaria_documents(doc_type);
create index if not exists idx_secretaria_docs_sender on public.secretaria_documents(sender_unit);
create index if not exists idx_secretaria_docs_status on public.secretaria_documents(status);

alter table public.secretaria_documents enable row level security;

drop policy if exists "Permitir todo a todos en secretaria_documents" on public.secretaria_documents;
create policy "Permitir todo a todos en secretaria_documents"
  on public.secretaria_documents for all using (true) with check (true);

do $$
begin
  insert into storage.buckets (id, name, public)
  values ('secretaria-docs', 'secretaria-docs', true)
  on conflict (id) do nothing;

  drop policy if exists "Permitir lectura publica secretaria-docs" on storage.objects;
  create policy "Permitir lectura publica secretaria-docs"
    on storage.objects for select
    using (bucket_id = 'secretaria-docs');

  drop policy if exists "Permitir subida secretaria-docs" on storage.objects;
  create policy "Permitir subida secretaria-docs"
    on storage.objects for insert
    with check (bucket_id = 'secretaria-docs');

  drop policy if exists "Permitir actualizacion secretaria-docs" on storage.objects;
  create policy "Permitir actualizacion secretaria-docs"
    on storage.objects for update
    using (bucket_id = 'secretaria-docs')
    with check (bucket_id = 'secretaria-docs');

  drop policy if exists "Permitir eliminacion secretaria-docs" on storage.objects;
  create policy "Permitir eliminacion secretaria-docs"
    on storage.objects for delete
    using (bucket_id = 'secretaria-docs');
exception
  when undefined_table then null;
  when insufficient_privilege then null;
end $$;

notify pgrst, 'reload schema';

commit;
