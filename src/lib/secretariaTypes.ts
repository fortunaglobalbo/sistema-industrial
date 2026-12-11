export interface SecretariaAttachment {
  id: string;
  name: string;
  url: string;
  storagePath: string;
  bucket: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export type SecretariaFlowDirection = 'ENTRADA' | 'SALIDA';
export type SecretariaPriority = 'Normal' | 'Urgente' | 'Muy Urgente';

export interface SecretariaDocument {
  id: string;
  correlative_number: number;
  flow_direction: SecretariaFlowDirection;
  doc_type: string;
  cite_number: string;
  received_date: string;
  received_time: string;
  sender_unit: string;
  sender_name: string;
  target_area: string;
  target_person: string;
  subject: string;
  folios: string;
  priority: SecretariaPriority;
  status: string;
  observations: string;
  attachments: SecretariaAttachment[];
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface SecretariaDocumentInput {
  correlativeNumber?: number;
  flowDirection: SecretariaFlowDirection;
  docType: string;
  citeNumber?: string;
  receivedDate: string;
  receivedTime?: string;
  senderUnit: string;
  senderName?: string;
  targetArea: string;
  targetPerson?: string;
  subject: string;
  folios?: string;
  priority: SecretariaPriority;
  status: string;
  observations?: string;
  attachments: SecretariaAttachment[];
  createdBy?: string;
}

export const SECRETARIA_FLOW_OPTIONS: { value: SecretariaFlowDirection; label: string; hint: string }[] = [
  { value: 'ENTRADA', label: 'ENTRADA · Recepción', hint: 'Nota, carta o informe recibido en Secretaría' },
  { value: 'SALIDA', label: 'SALIDA · Derivación / Despacho', hint: 'Documento emitido o derivado hacia otra área' },
];

export const SECRETARIA_PRIMARY_DOC_TYPES = ['NOTA', 'CARTA', 'INFORME'] as const;
export const SECRETARIA_EXTRA_DOC_TYPES = ['MEMORÁNDUM', 'CIRCULAR', 'RESOLUCIÓN'] as const;

export const SECRETARIA_DOC_TYPES = [
  'NOTA',
  'CARTA',
  'INFORME',
  'MEMORÁNDUM',
  'CIRCULAR',
  'RESOLUCIÓN',
  'OTRO',
] as const;

export const SECRETARIA_SENDER_OPTIONS: { value: string; label: string }[] = [
  { value: 'GERENCIA GENERAL', label: 'Gerencia General' },
  { value: 'SUPERINTENDENCIA TÉCNICA', label: 'Superintendencia Técnica' },
  { value: 'SUPERINTENDENCIA COMERCIAL', label: 'Superintendencia Comercial' },
  { value: 'GERENCIA ADMINISTRATIVA Y FINANCIERA', label: 'Administración y Finanzas' },
  { value: 'SEGURIDAD INDUSTRIAL Y SALUD OCUPACIONAL', label: 'Seguridad Industrial' },
  { value: 'JEFATURA DE RECURSOS HUMANOS', label: 'Recursos Humanos (RRHH)' },
  { value: 'ASESORÍA LEGAL', label: 'Asesoría Legal' },
  { value: 'CONTABILIDAD Y FINANZAS', label: 'Contabilidad' },
  { value: 'ADQUISICIONES Y CONTRATACIONES', label: 'Adquisiciones' },
  { value: 'ENDE CORPORACIÓN', label: 'ENDE Corporación' },
  { value: 'AUTORIDAD / REGULADOR (AETN / MINISTERIO)', label: 'Autoridad / Regulador (AETN)' },
  { value: 'INSTITUCIÓN EXTERNA / PROVEEDOR / USUARIO', label: 'Externo (Proveedor / Usuario / Institución)' },
];

export const SECRETARIA_AREA_OPTIONS: { value: string; label: string }[] = [
  { value: 'GERENCIA GENERAL', label: 'Gerencia General' },
  { value: 'SUPERINTENDENCIA TÉCNICA', label: 'Superintendencia Técnica' },
  { value: 'SUPERINTENDENCIA COMERCIAL', label: 'Superintendencia Comercial' },
  { value: 'ADMINISTRACIÓN Y FINANZAS', label: 'Administración y Finanzas' },
  { value: 'SEGURIDAD INDUSTRIAL Y SALUD OCUPACIONAL', label: 'Seguridad Industrial' },
  { value: 'RECURSOS HUMANOS (RRHH)', label: 'Recursos Humanos (RRHH)' },
  { value: 'ASESORÍA LEGAL', label: 'Asesoría Legal' },
  { value: 'CONTABILIDAD', label: 'Contabilidad' },
  { value: 'ADQUISICIONES', label: 'Adquisiciones' },
  { value: 'ALMACÉN', label: 'Almacén' },
  { value: 'DISTRIBUCIÓN', label: 'Distribución' },
  { value: 'MANTENIMIENTO URBANO', label: 'Mantenimiento Urbano' },
  { value: 'SUBESTACIONES', label: 'Subestaciones' },
  { value: 'LÍNEAS A.T.', label: 'Líneas A.T.' },
  { value: 'ÁREA RURAL (CHALLAPATA / UYUNI / CAMARGO / QAQACHACA)', label: 'Área Rural' },
  { value: 'CENTRO DE CONTROL DEL SISTEMA (SCADA)', label: 'Centro de Control (SCADA)' },
  { value: 'LABORATORIO / MEDIDORES', label: 'Laboratorio / Medidores' },
  { value: 'SISTEMAS / TI', label: 'Sistemas / TI' },
  { value: 'COMUNICACIÓN Y ACCIÓN EXTERIOR', label: 'Comunicación' },
  { value: 'TRANSPARENCIA / CALIDAD REGULATORIA', label: 'Transparencia' },
  { value: 'SERVICIOS GENERALES', label: 'Servicios Generales' },
];

export function formatFriendlyLabel(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  const upper = clean.toUpperCase();
  const match =
    SECRETARIA_SENDER_OPTIONS.find((o) => o.value === upper) ||
    SECRETARIA_AREA_OPTIONS.find((o) => o.value === upper);
  if (match) return match.label;

  const docLabels: Record<string, string> = {
    NOTA: 'Nota',
    CARTA: 'Carta',
    INFORME: 'Informe',
    MEMORÁNDUM: 'Memorándum',
    CIRCULAR: 'Circular',
    RESOLUCIÓN: 'Resolución',
    OTRO: 'Otro',
  };
  if (docLabels[upper]) return docLabels[upper];

  return clean
    .toLowerCase()
    .replace(/(^|\s)\S/g, (ch) => ch.toUpperCase());
}

export const SECRETARIA_SENDER_UNITS = [
  'GERENCIA GENERAL',
  'SUPERINTENDENCIA TÉCNICA',
  'SUPERINTENDENCIA COMERCIAL',
  'GERENCIA ADMINISTRATIVA Y FINANCIERA',
  'SEGURIDAD INDUSTRIAL Y SALUD OCUPACIONAL',
  'JEFATURA DE RECURSOS HUMANOS',
  'ASESORÍA LEGAL',
  'CONTABILIDAD Y FINANZAS',
  'ADQUISICIONES Y CONTRATACIONES',
  'ENDE CORPORACIÓN',
  'AUTORIDAD / REGULADOR (AETN / MINISTERIO)',
  'INSTITUCIÓN EXTERNA / PROVEEDOR / USUARIO',
] as const;

export const SECRETARIA_TARGET_AREAS = [
  'GERENCIA GENERAL',
  'SUPERINTENDENCIA TÉCNICA',
  'SUPERINTENDENCIA COMERCIAL',
  'ADMINISTRACIÓN Y FINANZAS',
  'SEGURIDAD INDUSTRIAL Y SALUD OCUPACIONAL',
  'RECURSOS HUMANOS (RRHH)',
  'ASESORÍA LEGAL',
  'CONTABILIDAD',
  'ADQUISICIONES',
  'ALMACÉN',
  'DISTRIBUCIÓN',
  'MANTENIMIENTO URBANO',
  'SUBESTACIONES',
  'LÍNEAS A.T.',
  'ÁREA RURAL (CHALLAPATA / UYUNI / CAMARGO / QAQACHACA)',
  'CENTRO DE CONTROL DEL SISTEMA (SCADA)',
  'LABORATORIO / MEDIDORES',
  'SISTEMAS / TI',
  'COMUNICACIÓN Y ACCIÓN EXTERIOR',
  'TRANSPARENCIA / CALIDAD REGULATORIA',
  'SERVICIOS GENERALES',
] as const;

export const SECRETARIA_STATUS_OPTIONS = [
  'Recibido',
  'Derivado',
  'En Trámite',
  'Atendido',
  'Archivado',
] as const;

export const SECRETARIA_PRIORITY_OPTIONS: SecretariaPriority[] = [
  'Normal',
  'Urgente',
  'Muy Urgente',
];

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function getFileKind(mimeType?: string, fileName?: string): 'pdf' | 'image' | 'word' | 'excel' | 'other' {
  const mime = (mimeType || '').toLowerCase();
  const ext = (fileName || '').split('.').pop()?.toLowerCase() || '';

  if (mime.includes('pdf') || ext === 'pdf') return 'pdf';
  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) return 'image';
  if (mime.includes('word') || mime.includes('wordprocessingml') || ['doc', 'docx'].includes(ext)) return 'word';
  if (mime.includes('excel') || mime.includes('spreadsheetml') || ['xls', 'xlsx', 'csv'].includes(ext)) return 'excel';
  return 'other';
}

export const SECRETARIA_SQL_MIGRATION = `-- Ejecutar en Supabase SQL Editor para activar el Módulo de Secretaría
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
    on storage.objects for select using (bucket_id = 'secretaria-docs');

  drop policy if exists "Permitir subida secretaria-docs" on storage.objects;
  create policy "Permitir subida secretaria-docs"
    on storage.objects for insert with check (bucket_id = 'secretaria-docs');

  drop policy if exists "Permitir actualizacion secretaria-docs" on storage.objects;
  create policy "Permitir actualizacion secretaria-docs"
    on storage.objects for update using (bucket_id = 'secretaria-docs') with check (bucket_id = 'secretaria-docs');

  drop policy if exists "Permitir eliminacion secretaria-docs" on storage.objects;
  create policy "Permitir eliminacion secretaria-docs"
    on storage.objects for delete using (bucket_id = 'secretaria-docs');
exception
  when undefined_table then null;
  when insufficient_privilege then null;
end $$;

notify pgrst, 'reload schema';

commit;`;
