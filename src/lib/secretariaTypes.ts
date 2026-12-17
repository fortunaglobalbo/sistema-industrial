export interface SecretariaAttachment {
  id: string;
  name: string;
  url: string;
  storagePath: string;
  bucket: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  aiSummary?: string;
  aiGeneratedAt?: string;
  aiModel?: string;
}

export type SecretariaFlowDirection = 'ENTRADA' | 'SALIDA';
export type SecretariaPriority = 'Normal' | 'Urgente' | 'Muy Urgente';
export type SecretariaAreaColor = 'amber' | 'blue' | 'emerald' | 'purple' | 'slate';
export type SecretariaDeskId = 'SECRETARIA_1010' | 'SECRETARIA_1515';

export interface SecretariaDeskConfig {
  id: SecretariaDeskId;
  pin: string;
  title: string;
  badge: string;
  dbOffset: number;
  storagePrefix: string;
  legacyAliases: string[];
}

export const SECRETARIA_DESKS: Record<SecretariaDeskId, SecretariaDeskConfig> = {
  SECRETARIA_1010: {
    id: 'SECRETARIA_1010',
    pin: '1010',
    title: 'Secretaría 1',
    badge: 'Bandeja 1',
    dbOffset: 0,
    storagePrefix: 'sec_1010',
    legacyAliases: ['SECRETARIA_1010', 'Secretaría'],
  },
  SECRETARIA_1515: {
    id: 'SECRETARIA_1515',
    pin: '1515',
    title: 'Secretaría 2',
    badge: 'Bandeja 2',
    dbOffset: 100000,
    storagePrefix: 'sec_1515',
    legacyAliases: ['SECRETARIA_1515'],
  },
};

export function resolveDeskConfig(deskId?: string | null): SecretariaDeskConfig {
  if (deskId === 'SECRETARIA_1515') return SECRETARIA_DESKS.SECRETARIA_1515;
  return SECRETARIA_DESKS.SECRETARIA_1010;
}

export function toDbCorrelative(deskId: SecretariaDeskId, displayCorrelative: number): number {
  const desk = resolveDeskConfig(deskId);
  const safeNum = Math.max(1, Math.floor(Number(displayCorrelative) || 1));
  return desk.dbOffset + safeNum;
}

export function fromDbCorrelative(deskId: SecretariaDeskId, dbCorrelative: number): number {
  const desk = resolveDeskConfig(deskId);
  const raw = Math.floor(Number(dbCorrelative) || 1);
  if (desk.dbOffset > 0 && raw > desk.dbOffset) {
    return raw - desk.dbOffset;
  }
  return Math.max(1, raw);
}

export const TAHOMA_FONT_FAMILY = 'Tahoma, Geneva, Verdana, sans-serif';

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

export const SECRETARIA_PRIMARY_DOC_TYPES = ['NOTA', 'CARTA', 'INFORME', 'SOLICITUD'] as const;
export const SECRETARIA_EXTRA_DOC_TYPES = ['MEMORÁNDUM', 'CIRCULAR', 'RESOLUCIÓN'] as const;

export const SECRETARIA_DOC_TYPES = [
  'NOTA',
  'CARTA',
  'INFORME',
  'SOLICITUD',
  'MEMORÁNDUM',
  'CIRCULAR',
  'RESOLUCIÓN',
  'OTRO',
] as const;

export interface SecretariaAreaGroup {
  id: string;
  groupLabel: string;
  shortGroup: string;
  color: SecretariaAreaColor;
  options: { value: string; label: string }[];
}

export const SECRETARIA_AREA_GROUPS: SecretariaAreaGroup[] = [
  {
    id: 'gerencia',
    groupLabel: 'Gerencia General (Amarillo)',
    shortGroup: 'Gerencia',
    color: 'amber',
    options: [
      { value: 'GERENCIA GENERAL', label: 'Gerencia General' },
      { value: 'SEGURIDAD INDUSTRIAL Y SALUD OCUPACIONAL', label: 'Seguridad Industrial' },
      { value: 'SISTEMAS / TI', label: 'IT (Sistemas)' },
      { value: 'COMUNICACIÓN Y ACCIÓN EXTERIOR', label: 'Comunicación' },
      { value: 'SEGURO DELEGADO', label: 'Seguro Delegado' },
      { value: 'ASESORÍA LEGAL', label: 'Legal' },
      { value: 'TRANSPARENCIA / CALIDAD REGULATORIA', label: 'Transparencia' },
    ],
  },
  {
    id: 'distribucion',
    groupLabel: 'Distribución / Superintendencia Técnica (Azul)',
    shortGroup: 'Distribución / Técnica',
    color: 'blue',
    options: [
      { value: 'SUPERINTENDENCIA TÉCNICA', label: 'Superintendencia Técnica / Distribución' },
      { value: 'MANTENIMIENTO URBANO', label: 'Mantenimiento Urbano' },
      { value: 'MANTENIMIENTO RURAL', label: 'Mantenimiento Rural' },
      { value: 'GESTIÓN DE ACTIVOS', label: 'Gestión de Activos' },
      { value: 'LÍNEAS A.T.', label: 'Líneas A.T.' },
      { value: 'INGENIERÍA Y DESARROLLO', label: 'Ingeniería y Desarrollo' },
      { value: 'SUBESTACIONES', label: 'Subestaciones' },
      { value: 'CENTRO DE CONTROL DEL SISTEMA (SCADA)', label: 'Centro de Control (SCADA)' },
    ],
  },
  {
    id: 'comercial',
    groupLabel: 'Superintendencia Comercial (Verde)',
    shortGroup: 'Comercial',
    color: 'emerald',
    options: [
      { value: 'SUPERINTENDENCIA COMERCIAL', label: 'Superintendencia Comercial' },
      { value: 'ODECO', label: 'ODECO' },
      { value: 'MEDIDORES', label: 'Medidores' },
    ],
  },
  {
    id: 'adm_finanzas',
    groupLabel: 'Superintendencia de Administración y Finanzas (Violeta)',
    shortGroup: 'Adm. y Finanzas',
    color: 'purple',
    options: [
      {
        value: 'SUPERINTENDENCIA DE ADMINISTRACIÓN Y FINANZAS',
        label: 'Superintendencia de Administración y Finanzas',
      },
      { value: 'CONTABILIDAD', label: 'Contabilidad' },
      { value: 'ADQUISICIONES', label: 'Adquisiciones' },
      { value: 'ALMACÉN', label: 'Almacén' },
      { value: 'RECURSOS HUMANOS (RRHH)', label: 'Recursos Humanos (RRHH)' },
      { value: 'SERVICIOS GENERALES', label: 'Servicios Generales' },
    ],
  },
  {
    id: 'externos',
    groupLabel: 'Externos / Otras Entidades',
    shortGroup: 'Externo',
    color: 'slate',
    options: [
      { value: 'ENDE CORPORACIÓN', label: 'ENDE Corporación' },
      { value: 'AUTORIDAD / REGULADOR (AETN / MINISTERIO)', label: 'Autoridad / Regulador (AETN)' },
      {
        value: 'INSTITUCIÓN EXTERNA / PROVEEDOR / USUARIO',
        label: 'Externo (Proveedor / Usuario / Institución)',
      },
    ],
  },
];

export const SECRETARIA_SENDER_OPTIONS: { value: string; label: string }[] =
  SECRETARIA_AREA_GROUPS.flatMap((g) => g.options);

export const SECRETARIA_AREA_OPTIONS: { value: string; label: string }[] =
  SECRETARIA_AREA_GROUPS.flatMap((g) => g.options);

const LEGACY_AREA_MAP: Record<string, { label: string; color: SecretariaAreaColor; shortGroup: string }> = {
  'GERENCIA ADMINISTRATIVA Y FINANCIERA': {
    label: 'Superintendencia de Administración y Finanzas',
    color: 'purple',
    shortGroup: 'Adm. y Finanzas',
  },
  'ADMINISTRACIÓN Y FINANZAS': {
    label: 'Superintendencia de Administración y Finanzas',
    color: 'purple',
    shortGroup: 'Adm. y Finanzas',
  },
  'JEFATURA DE RECURSOS HUMANOS': {
    label: 'Recursos Humanos (RRHH)',
    color: 'purple',
    shortGroup: 'Adm. y Finanzas',
  },
  'CONTABILIDAD Y FINANZAS': {
    label: 'Contabilidad',
    color: 'purple',
    shortGroup: 'Adm. y Finanzas',
  },
  'ADQUISICIONES Y CONTRATACIONES': {
    label: 'Adquisiciones',
    color: 'purple',
    shortGroup: 'Adm. y Finanzas',
  },
  'DISTRIBUCIÓN': {
    label: 'Superintendencia Técnica / Distribución',
    color: 'blue',
    shortGroup: 'Distribución / Técnica',
  },
  'ÁREA RURAL (CHALLAPATA / UYUNI / CAMARGO / QAQACHACA)': {
    label: 'Mantenimiento Rural',
    color: 'blue',
    shortGroup: 'Distribución / Técnica',
  },
  'LABORATORIO / MEDIDORES': {
    label: 'Medidores',
    color: 'emerald',
    shortGroup: 'Comercial',
  },
};

const COLOR_STYLES: Record<
  SecretariaAreaColor,
  { badgeClass: string; dotClass: string; selectClass: string }
> = {
  amber: {
    badgeClass: 'bg-amber-100 text-amber-950 border-amber-400',
    dotClass: 'bg-amber-500',
    selectClass: 'border-amber-400 bg-amber-50/50 text-amber-950',
  },
  blue: {
    badgeClass: 'bg-blue-100 text-blue-950 border-blue-400',
    dotClass: 'bg-blue-600',
    selectClass: 'border-blue-400 bg-blue-50/50 text-blue-950',
  },
  emerald: {
    badgeClass: 'bg-emerald-100 text-emerald-950 border-emerald-400',
    dotClass: 'bg-emerald-600',
    selectClass: 'border-emerald-400 bg-emerald-50/50 text-emerald-950',
  },
  purple: {
    badgeClass: 'bg-purple-100 text-purple-950 border-purple-400',
    dotClass: 'bg-purple-600',
    selectClass: 'border-purple-400 bg-purple-50/50 text-purple-950',
  },
  slate: {
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
    dotClass: 'bg-slate-500',
    selectClass: 'border-slate-300 bg-slate-50 text-slate-800',
  },
};

export function getAreaColorTheme(raw: string): {
  label: string;
  shortGroup: string;
  color: SecretariaAreaColor;
  badgeClass: string;
  dotClass: string;
  selectClass: string;
} {
  const clean = (raw || '').trim();
  if (!clean) {
    return {
      label: '',
      shortGroup: 'Otro',
      color: 'slate',
      ...COLOR_STYLES.slate,
    };
  }
  const upper = clean.toUpperCase();

  for (const group of SECRETARIA_AREA_GROUPS) {
    const found = group.options.find((opt) => opt.value === upper);
    if (found) {
      return {
        label: found.label,
        shortGroup: group.shortGroup,
        color: group.color,
        ...COLOR_STYLES[group.color],
      };
    }
  }

  if (LEGACY_AREA_MAP[upper]) {
    const leg = LEGACY_AREA_MAP[upper];
    return {
      label: leg.label,
      shortGroup: leg.shortGroup,
      color: leg.color,
      ...COLOR_STYLES[leg.color],
    };
  }

  // Heurística por palabra clave para textos personalizados
  let guessedColor: SecretariaAreaColor = 'slate';
  let guessedGroup = 'Otro';
  if (/COMERCIAL|ODECO|MEDIDOR/.test(upper)) {
    guessedColor = 'emerald';
    guessedGroup = 'Comercial';
  } else if (/DISTRIBUCI|MANTENIMIENTO|RURAL|URBANO|ACTIVOS|LINEA|LÍNEA|INGENIER|SUBESTACI|SCADA|TECNIC|TÉCNIC/.test(upper)) {
    guessedColor = 'blue';
    guessedGroup = 'Distribución / Técnica';
  } else if (/ADMINISTRA|FINANZ|CONTAB|ADQUISICI|ALMAC|RECURSOS HUMANOS|RRHH|SERVICIOS GENERALES/.test(upper)) {
    guessedColor = 'purple';
    guessedGroup = 'Adm. y Finanzas';
  } else if (/GERENCIA|SEGURIDAD INDUSTRIAL|SISTEMAS|\bIT\b|COMUNICAC|SEGURO DELEGADO|LEGAL|TRANSPARENCIA/.test(upper)) {
    guessedColor = 'amber';
    guessedGroup = 'Gerencia';
  }

  const pretty = clean
    .toLowerCase()
    .replace(/(^|\s)\S/g, (ch) => ch.toUpperCase());

  return {
    label: pretty,
    shortGroup: guessedGroup,
    color: guessedColor,
    ...COLOR_STYLES[guessedColor],
  };
}

export function formatFriendlyLabel(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  const upper = clean.toUpperCase();

  const docLabels: Record<string, string> = {
    NOTA: 'Nota',
    CARTA: 'Carta',
    INFORME: 'Informe',
    SOLICITUD: 'Solicitud',
    MEMORÁNDUM: 'Memorándum',
    CIRCULAR: 'Circular',
    RESOLUCIÓN: 'Resolución',
    OTRO: 'Otro',
  };
  if (docLabels[upper]) return docLabels[upper];

  const theme = getAreaColorTheme(clean);
  return theme.label || clean;
}

export const SECRETARIA_SENDER_UNITS = SECRETARIA_SENDER_OPTIONS.map((o) => o.value);
export const SECRETARIA_TARGET_AREAS = SECRETARIA_AREA_OPTIONS.map((o) => o.value);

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

/**
 * Limpia cualquier respuesta o resumen de IA eliminando llaves JSON, escapes \n,
 * comillas sobrantes, bloques markdown y fragmentos truncados al final.
 */
export function cleanAiSummaryText(raw?: string | null): string {
  if (!raw) return '';
  let text = String(raw).trim();
  if (!text) return '';

  // Quitar bloques ```json ... ```
  text = text.replace(/^```(?:json|text|markdown)?\s*/i, '').replace(/\s*```$/i, '').trim();

  let wasTruncatedJson = false;

  // Caso 1: JSON válido completo {"summary": "..."}
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed.summary === 'string') {
        text = parsed.summary;
      }
    } catch {
      // Caso 2: JSON truncado o con saltos sin escapar: {"summary":"• ...
      if (!text.endsWith('}')) {
        wasTruncatedJson = true;
      }
      const match = text.match(/^\{\s*"summary"\s*:\s*"([\s\S]*)$/);
      if (match) {
        let inner = match[1];
        // Cortar si alcanzó las siguientes propiedades del JSON
        const nextFieldIdx = inner.search(/"\s*,\s*"suggested(?:Subject|Cite|DocType)"\s*:/);
        if (nextFieldIdx >= 0) {
          inner = inner.slice(0, nextFieldIdx);
          wasTruncatedJson = false;
        } else {
          inner = inner.replace(/"\s*\}\s*$/, '');
        }
        text = inner;
      }
    }
  }

  // Decodificar secuencias escapadas literales (\n, \t, \", \uXXXX)
  text = text
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '')
    .replace(/\\t/g, ' ')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');

  // Limpiar restos de llaves o prefijos si quedaron
  text = text
    .replace(/^\{\s*"?summary"?\s*:\s*"?/i, '')
    .replace(/"?\s*,\s*"?suggested[A-Za-z]+"?\s*:[\s\S]*$/i, '')
    .replace(/"\s*\}\s*$/, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFD]/g, '');

  // Si provenía de un JSON truncado a mitad de palabra/frase, recortar hasta la última oración completa
  if (wasTruncatedJson && !/[.!?)]$/.test(text.trim())) {
    const lastPeriod = Math.max(text.lastIndexOf('. '), text.lastIndexOf('.\n'), text.lastIndexOf('.'));
    if (lastPeriod > 30) {
      text = text.slice(0, lastPeriod + 1);
    }
  }

  // Separar viñetas pegadas en la misma línea y normalizar cada línea
  const rawLines = text
    .replace(/\s*[•●▪]\s+/g, '\n• ')
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^[\s•●▪\-*]+/, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
    )
    .filter((line) => line.length > 1);

  if (rawLines.length === 0) return '';
  return rawLines.map((line) => `• ${line}`).join('\n');
}

export function splitAiSummaryBullets(raw?: string | null): string[] {
  const cleaned = cleanAiSummaryText(raw);
  if (!cleaned) return [];
  return cleaned
    .split('\n')
    .map((line) => line.replace(/^•\s*/, '').trim())
    .filter(Boolean);
}

/**
 * Extrae automáticamente el número de CITE o código institucional desde texto o nombre de archivo
 */
export function extractCiteFromText(source?: string | null): string {
  if (!source) return '';
  const text = String(source).slice(0, 6000);

  // 1. Etiqueta explícita "CITE: XXX-123/2026" o "CITE N° ..."
  const explicitCite = text.match(
    /\bCITE\s*(?:N[°º.]?|No\.?|#)?\s*[:.-]?\s*([A-Z]{1,10}(?:\s*[-./_]\s*[A-Z0-9]{1,12}){1,6})/i
  );
  if (explicitCite?.[1]) {
    return explicitCite[1].replace(/\s+/g, '').replace(/_/g, '-').toUpperCase().slice(0, 60);
  }

  // 2. Códigos institucionales frecuentes en ENDE DEORURO (ej. ENDEOR-GG-045/2026, SO-2612-5682, GAF-05-01, INF-SI-088/2026)
  const institutionalCode = text.match(
    /\b((?:ENDE(?:OR)?|GG|GAF|SAF|GT|GC|SI|SSO|RRHH|SO|INF|MEM|CIR|RES|ODECO|ADM|TEC|COM|EXT)[-./_][A-Z0-9]+(?:[-./_][A-Z0-9]+){0,5})\b/i
  );
  if (institutionalCode?.[1]) {
    const candidate = institutionalCode[1].replace(/_/g, '-').toUpperCase();
    // Asegurar que contenga al menos un dígito para no confundir siglas sueltas
    if (/\d/.test(candidate)) {
      return candidate.slice(0, 60);
    }
  }

  // 3. Formato general SIGLA-NUMERO/AÑO (ej. CONT-089/2026, 0142/2026)
  const slashYear = text.match(/\b([A-Z]{2,10}[-./]\d{1,6}\/20\d{2})\b/i);
  if (slashYear?.[1]) {
    return slashYear[1].toUpperCase();
  }

  return '';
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
