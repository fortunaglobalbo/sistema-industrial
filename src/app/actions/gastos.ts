'use server';

import { supabase } from '@/lib/supabase';
import {
  DEFAULT_ENDE_DEORURO_CENTROS,
  DEFAULT_ENDE_DEORURO_UNIDADES,
  DEFAULT_GASTOS_PARTIDAS,
  GastosWorkspace,
  GastosWorkspaceSummaryMeta,
  computeBudgetItem,
  createDefaultGastosWorkspace,
  round2,
} from '@/lib/gastosTypes';

const CLOUD_BUCKET = 'secretaria-docs';
const CLOUD_PREFIX = 'gastos_ppto_clean_v1';
const CLOUD_INDEX_PATH = `${CLOUD_PREFIX}/index_v1.json`;

function workspaceStoragePath(id: string): string {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${CLOUD_PREFIX}/ws_${safeId}.json`;
}

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === 'PGRST205' || error.code === '42P01') return true;
  const msg = error.message || '';
  return /gastos_ppto_workspaces/i.test(msg) && /(does not exist|could not find|schema cache)/i.test(msg);
}

function sanitizeWorkspace(raw: Partial<GastosWorkspace> | null | undefined): GastosWorkspace {
  const fallback = createDefaultGastosWorkspace('ppto-2027-inicial', 2027, 'PPTO 2027 · Formulación Inicial', false);
  if (!raw || typeof raw !== 'object') return fallback;

  return {
    id: String(raw.id || fallback.id),
    fiscalYear: Number(raw.fiscalYear || 2027),
    versionName: String(raw.versionName || fallback.versionName),
    ...(raw.consolTitle ? { consolTitle: String(raw.consolTitle) } : {}),
    ...(raw.consolSubtitle ? { consolSubtitle: String(raw.consolSubtitle) } : {}),
    status:
      raw.status === 'Revisión con Áreas' || raw.status === 'Cerrado para Corporación'
        ? raw.status
        : 'En Elaboración',
    taxMode: raw.taxMode === 'FACTURADO_100' ? 'FACTURADO_100' : 'NETO_87_A_100',
    partidas:
      Array.isArray(raw.partidas) && raw.partidas.length > 0
        ? raw.partidas
        : DEFAULT_GASTOS_PARTIDAS,
    centros:
      Array.isArray(raw.centros) && raw.centros.length > 0
        ? raw.centros
        : DEFAULT_ENDE_DEORURO_CENTROS,
    unidades:
      Array.isArray(raw.unidades) && raw.unidades.length > 0
        ? raw.unidades
        : DEFAULT_ENDE_DEORURO_UNIDADES,
    topesPorUnidad:
      raw.topesPorUnidad && typeof raw.topesPorUnidad === 'object' ? raw.topesPorUnidad : {},
    topesPorCuenta:
      raw.topesPorCuenta && typeof raw.topesPorCuenta === 'object' ? raw.topesPorCuenta : {},
    items: Array.isArray(raw.items) ? raw.items : [],
    updatedAt: String(raw.updatedAt || new Date().toISOString()),
  };
}

function buildSummaryMeta(ws: GastosWorkspace): GastosWorkspaceSummaryMeta {
  const totalBruto100 = round2(
    ws.items.reduce((acc, it) => acc + computeBudgetItem(it, ws).totalBruto100, 0)
  );
  return {
    id: ws.id,
    fiscalYear: ws.fiscalYear,
    versionName: ws.versionName,
    status: ws.status,
    itemsCount: ws.items.length,
    totalBruto100,
    updatedAt: ws.updatedAt,
  };
}

async function readCloudJson<T>(path: string): Promise<T | null> {
  try {
    const { data, error } = await supabase.storage.from(CLOUD_BUCKET).download(path);
    if (error || !data) return null;
    const text = await data.text();
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function writeCloudJson(path: string, value: unknown): Promise<boolean> {
  try {
    const body = Buffer.from(JSON.stringify(value), 'utf8');
    const { error } = await supabase.storage.from(CLOUD_BUCKET).upload(path, body, {
      contentType: 'application/json',
      cacheControl: '0',
      upsert: true,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function getInitialGastosData(preferredId?: string): Promise<{
  versions: GastosWorkspaceSummaryMeta[];
  workspace: GastosWorkspace;
  cloudSynced: boolean;
}> {
  // 1. Intentar tabla SQL gastos_ppto_workspaces si existe
  try {
    const { data, error } = await supabase
      .from('gastos_ppto_workspaces')
      .select('*')
      .order('updated_at', { ascending: false });

    if (!error && Array.isArray(data) && data.length > 0) {
      const workspaces = data.map((row) =>
        sanitizeWorkspace({
          ...(typeof row.payload === 'object' && row.payload ? (row.payload as Partial<GastosWorkspace>) : {}),
          id: String(row.id),
          fiscalYear: Number(row.fiscal_year || 2027),
          versionName: String(row.version_name || 'PPTO 2027'),
          status: row.status as GastosWorkspace['status'],
          taxMode: row.tax_mode as GastosWorkspace['taxMode'],
          updatedAt: String(row.updated_at || new Date().toISOString()),
        })
      );
      const chosen =
        (preferredId && workspaces.find((w) => w.id === preferredId)) || workspaces[0];
      return {
        versions: workspaces.map(buildSummaryMeta),
        workspace: chosen,
        cloudSynced: true,
      };
    }

    if (!error && Array.isArray(data) && data.length === 0) {
      const seed = createDefaultGastosWorkspace();
      await saveGastosWorkspace(seed);
      return {
        versions: [buildSummaryMeta(seed)],
        workspace: seed,
        cloudSynced: true,
      };
    }

    if (error && !isMissingTableError(error)) {
      console.warn('Aviso gastos_ppto_workspaces:', error.message);
    }
  } catch {
    // Continúa a almacenamiento en la nube de Supabase Storage
  }

  // 2. Persistencia automática en Supabase Storage (sin requerir SQL manual)
  const cloudIndex = await readCloudJson<GastosWorkspaceSummaryMeta[]>(CLOUD_INDEX_PATH);
  if (Array.isArray(cloudIndex) && cloudIndex.length > 0) {
    const targetId =
      (preferredId && cloudIndex.some((v) => v.id === preferredId) && preferredId) ||
      cloudIndex[0].id;
    const rawWs = await readCloudJson<Partial<GastosWorkspace>>(workspaceStoragePath(targetId));
    if (rawWs) {
      const ws = sanitizeWorkspace(rawWs);
      return {
        versions: cloudIndex,
        workspace: ws,
        cloudSynced: true,
      };
    }
  }

  // 3. Primera inicialización automática en la nube con plantilla ENDE DEORURO
  const initialWs = createDefaultGastosWorkspace();
  const initialMeta = buildSummaryMeta(initialWs);
  const okWs = await writeCloudJson(workspaceStoragePath(initialWs.id), initialWs);
  const okIdx = await writeCloudJson(CLOUD_INDEX_PATH, [initialMeta]);

  return {
    versions: [initialMeta],
    workspace: initialWs,
    cloudSynced: okWs && okIdx,
  };
}

export async function loadGastosWorkspaceById(id: string): Promise<{
  workspace: GastosWorkspace | null;
  error?: string;
}> {
  try {
    const { data, error } = await supabase
      .from('gastos_ppto_workspaces')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (!error && data) {
      return {
        workspace: sanitizeWorkspace({
          ...(typeof data.payload === 'object' && data.payload ? (data.payload as Partial<GastosWorkspace>) : {}),
          id: String(data.id),
          fiscalYear: Number(data.fiscal_year || 2027),
          versionName: String(data.version_name),
          status: data.status as GastosWorkspace['status'],
          taxMode: data.tax_mode as GastosWorkspace['taxMode'],
          updatedAt: String(data.updated_at),
        }),
      };
    }
  } catch {
    // Fallback a Storage
  }

  const rawWs = await readCloudJson<Partial<GastosWorkspace>>(workspaceStoragePath(id));
  if (rawWs) {
    return { workspace: sanitizeWorkspace(rawWs) };
  }

  return { workspace: null, error: 'No se encontró la versión solicitada.' };
}

export async function saveGastosWorkspace(workspaceInput: GastosWorkspace): Promise<{
  success: boolean;
  workspace: GastosWorkspace;
  versions: GastosWorkspaceSummaryMeta[];
  cloudSynced: boolean;
  error?: string;
}> {
  const ws = sanitizeWorkspace({
    ...workspaceInput,
    updatedAt: new Date().toISOString(),
  });
  const meta = buildSummaryMeta(ws);

  let sqlSaved = false;
  try {
    const { error } = await supabase.from('gastos_ppto_workspaces').upsert(
      {
        id: ws.id,
        fiscal_year: ws.fiscalYear,
        version_name: ws.versionName,
        status: ws.status,
        tax_mode: ws.taxMode,
        payload: ws,
        updated_at: ws.updatedAt,
      },
      { onConflict: 'id' }
    );
    if (!error) {
      sqlSaved = true;
    }
  } catch {
    sqlSaved = false;
  }

  // Guardar también en Supabase Storage para disponibilidad inmediata garantizada
  const storageSaved = await writeCloudJson(workspaceStoragePath(ws.id), ws);
  const existingIndex = (await readCloudJson<GastosWorkspaceSummaryMeta[]>(CLOUD_INDEX_PATH)) || [];
  const nextIndex = [meta, ...existingIndex.filter((v) => v.id !== ws.id)].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
  await writeCloudJson(CLOUD_INDEX_PATH, nextIndex);

  return {
    success: sqlSaved || storageSaved,
    workspace: ws,
    versions: nextIndex,
    cloudSynced: sqlSaved || storageSaved,
    ...(!sqlSaved && !storageSaved
      ? { error: 'No se pudo sincronizar en la nube; guardado en respaldo local.' }
      : {}),
  };
}

export async function deleteGastosWorkspaceVersion(id: string): Promise<{
  success: boolean;
  versions: GastosWorkspaceSummaryMeta[];
}> {
  try {
    await supabase.from('gastos_ppto_workspaces').delete().eq('id', id);
  } catch {
    // Ignorar si tabla SQL no está creada
  }

  try {
    await supabase.storage.from(CLOUD_BUCKET).remove([workspaceStoragePath(id)]);
  } catch {
    // Ignorar error de eliminación de archivo
  }

  const existingIndex = (await readCloudJson<GastosWorkspaceSummaryMeta[]>(CLOUD_INDEX_PATH)) || [];
  const nextIndex = existingIndex.filter((v) => v.id !== id);
  await writeCloudJson(CLOUD_INDEX_PATH, nextIndex);

  return {
    success: true,
    versions: nextIndex,
  };
}
