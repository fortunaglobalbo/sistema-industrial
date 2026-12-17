'use server';

import { supabase } from '@/lib/supabase';
import {
  SecretariaAttachment,
  SecretariaDocument,
  SecretariaDocumentInput,
  cleanAiSummaryText,
} from '@/lib/secretariaTypes';

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === 'PGRST205' || error.code === '42P01') return true;
  const msg = error.message || '';
  return /secretaria_documents/i.test(msg) && /(does not exist|could not find|schema cache)/i.test(msg);
}

function normalizeAttachments(raw: unknown): SecretariaAttachment[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: String(item.id || ''),
      name: String(item.name || 'archivo'),
      url: String(item.url || ''),
      storagePath: String(item.storagePath || ''),
      bucket: String(item.bucket || 'evidences'),
      mimeType: String(item.mimeType || 'application/octet-stream'),
      sizeBytes: Number(item.sizeBytes || 0),
      uploadedAt: String(item.uploadedAt || new Date().toISOString()),
      ...(item.aiSummary
        ? { aiSummary: cleanAiSummaryText(String(item.aiSummary)).slice(0, 2500) }
        : {}),
      ...(item.aiGeneratedAt ? { aiGeneratedAt: String(item.aiGeneratedAt) } : {}),
      ...(item.aiModel ? { aiModel: String(item.aiModel).slice(0, 100) } : {}),
    }))
    .filter((item) => Boolean(item.url));
}

function normalizeRecord(row: Record<string, unknown>): SecretariaDocument {
  return {
    id: String(row.id),
    correlative_number: Number(row.correlative_number || 1),
    flow_direction: row.flow_direction === 'SALIDA' ? 'SALIDA' : 'ENTRADA',
    doc_type: String(row.doc_type || 'NOTA'),
    cite_number: String(row.cite_number || 'S/N'),
    received_date: String(row.received_date || new Date().toISOString().split('T')[0]),
    received_time: String(row.received_time || '08:30'),
    sender_unit: String(row.sender_unit || ''),
    sender_name: String(row.sender_name || ''),
    target_area: String(row.target_area || ''),
    target_person: String(row.target_person || ''),
    subject: String(row.subject || ''),
    folios: String(row.folios || '1'),
    priority:
      row.priority === 'Urgente' || row.priority === 'Muy Urgente'
        ? row.priority
        : 'Normal',
    status: String(row.status || 'Recibido'),
    observations: String(row.observations || ''),
    attachments: normalizeAttachments(row.attachments),
    created_by: String(row.created_by || 'Secretaría'),
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || new Date().toISOString()),
  };
}

export async function getNextSecretariaCorrelative(): Promise<{ next: number; dbReady: boolean }> {
  try {
    const { data, error } = await supabase
      .from('secretaria_documents')
      .select('correlative_number')
      .order('correlative_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) return { next: 1, dbReady: false };
      return { next: 1, dbReady: true };
    }
    return { next: (data?.correlative_number || 0) + 1, dbReady: true };
  } catch {
    return { next: 1, dbReady: false };
  }
}

export async function getSecretariaDocuments(): Promise<{
  data: SecretariaDocument[];
  dbReady: boolean;
  error?: string;
}> {
  try {
    const { data, error } = await supabase
      .from('secretaria_documents')
      .select('*')
      .order('correlative_number', { ascending: false });

    if (error) {
      if (isMissingTableError(error)) {
        return { data: [], dbReady: false };
      }
      return { data: [], dbReady: true, error: error.message };
    }

    return {
      data: (data || []).map((row) => normalizeRecord(row as Record<string, unknown>)),
      dbReady: true,
    };
  } catch (err) {
    return {
      data: [],
      dbReady: false,
      error: err instanceof Error ? err.message : 'Error de conexión con Supabase.',
    };
  }
}

export async function saveSecretariaDocument(
  input: SecretariaDocumentInput,
  existingId?: string
): Promise<{
  success: boolean;
  record?: SecretariaDocument;
  dbReady: boolean;
  isDuplicate?: boolean;
  nextAvailable?: number;
  error?: string;
}> {
  try {
    if (!input.docType?.trim()) {
      return { success: false, dbReady: true, error: 'El tipo de documento es obligatorio.' };
    }
    if (!input.receivedDate?.trim()) {
      return { success: false, dbReady: true, error: 'La fecha es obligatoria.' };
    }
    if (!input.senderUnit?.trim()) {
      return { success: false, dbReady: true, error: 'La procedencia / remitente es obligatoria.' };
    }
    if (!input.targetArea?.trim()) {
      return { success: false, dbReady: true, error: 'El área destino es obligatoria.' };
    }
    if (!input.subject?.trim()) {
      return { success: false, dbReady: true, error: 'La referencia o asunto es obligatorio.' };
    }

    let corrNum = input.correlativeNumber;
    if (!corrNum || corrNum <= 0) {
      const nextRes = await getNextSecretariaCorrelative();
      if (!nextRes.dbReady) {
        return { success: false, dbReady: false, error: 'Tabla secretaria_documents no inicializada.' };
      }
      corrNum = nextRes.next;
    }

    const payload = {
      correlative_number: corrNum,
      flow_direction: input.flowDirection === 'SALIDA' ? 'SALIDA' : 'ENTRADA',
      doc_type: input.docType.trim().toUpperCase(),
      cite_number: input.citeNumber?.trim() ? input.citeNumber.trim().toUpperCase() : 'S/N',
      received_date: input.receivedDate.trim(),
      received_time: input.receivedTime?.trim() || '08:30',
      sender_unit: input.senderUnit.trim().toUpperCase(),
      sender_name: input.senderName?.trim().toUpperCase() || '',
      target_area: input.targetArea.trim().toUpperCase(),
      target_person: input.targetPerson?.trim().toUpperCase() || '',
      subject: input.subject.trim().toUpperCase(),
      folios: input.folios?.trim() || '1',
      priority:
        input.priority === 'Urgente' || input.priority === 'Muy Urgente'
          ? input.priority
          : 'Normal',
      status: input.status?.trim() || 'Recibido',
      observations: input.observations?.trim() || '',
      attachments: normalizeAttachments(input.attachments),
      created_by: input.createdBy?.trim() || 'Secretaría',
      updated_at: new Date().toISOString(),
    };

    if (existingId) {
      const { data, error } = await supabase
        .from('secretaria_documents')
        .update(payload)
        .eq('id', existingId)
        .select()
        .single();

      if (error) {
        if (isMissingTableError(error)) {
          return { success: false, dbReady: false, error: error.message };
        }
        if (error.code === '23505' || /unique|duplicate/i.test(error.message)) {
          const nextRes = await getNextSecretariaCorrelative();
          return {
            success: false,
            dbReady: true,
            isDuplicate: true,
            nextAvailable: nextRes.next,
            error: `El N° Correlativo #${corrNum} ya está registrado en otro documento.`,
          };
        }
        return { success: false, dbReady: true, error: error.message };
      }

      return {
        success: true,
        dbReady: true,
        record: normalizeRecord(data as Record<string, unknown>),
      };
    }

    const { data, error } = await supabase
      .from('secretaria_documents')
      .insert([payload])
      .select()
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        return { success: false, dbReady: false, error: error.message };
      }
      if (error.code === '23505' || /unique|duplicate/i.test(error.message)) {
        const nextRes = await getNextSecretariaCorrelative();
        return {
          success: false,
          dbReady: true,
          isDuplicate: true,
          nextAvailable: nextRes.next,
          error: `El N° Correlativo #${corrNum} ya está registrado en otro documento.`,
        };
      }
      return { success: false, dbReady: true, error: error.message };
    }

    return {
      success: true,
      dbReady: true,
      record: normalizeRecord(data as Record<string, unknown>),
    };
  } catch (err) {
    return {
      success: false,
      dbReady: false,
      error: err instanceof Error ? err.message : 'Error inesperado al guardar el documento.',
    };
  }
}

export async function deleteSecretariaDocument(id: string): Promise<{
  success: boolean;
  dbReady: boolean;
  error?: string;
}> {
  try {
    const { error } = await supabase
      .from('secretaria_documents')
      .delete()
      .eq('id', id);

    if (error) {
      if (isMissingTableError(error)) {
        return { success: false, dbReady: false, error: error.message };
      }
      return { success: false, dbReady: true, error: error.message };
    }
    return { success: true, dbReady: true };
  } catch (err) {
    return {
      success: false,
      dbReady: false,
      error: err instanceof Error ? err.message : 'Error al eliminar el registro.',
    };
  }
}

export async function syncLocalSecretariaToSupabase(
  localDocs: SecretariaDocumentInput[]
): Promise<{
  success: boolean;
  syncedCount: number;
  dbReady: boolean;
  error?: string;
}> {
  try {
    if (!localDocs.length) {
      return { success: true, syncedCount: 0, dbReady: true };
    }

    const nextRes = await getNextSecretariaCorrelative();
    if (!nextRes.dbReady) {
      return {
        success: false,
        syncedCount: 0,
        dbReady: false,
        error: 'La tabla secretaria_documents aún no está creada en Supabase.',
      };
    }

    let corr = nextRes.next;
    let syncedCount = 0;

    // Insertar en orden cronológico ascendente para mantener correlativos ordenados
    const ordered = [...localDocs].reverse();
    for (const item of ordered) {
      const res = await saveSecretariaDocument({
        ...item,
        correlativeNumber: corr,
      });
      if (!res.dbReady) {
        return { success: false, syncedCount, dbReady: false, error: res.error };
      }
      if (res.success) {
        syncedCount++;
        corr++;
      } else if (res.isDuplicate && res.nextAvailable) {
        const retry = await saveSecretariaDocument({
          ...item,
          correlativeNumber: res.nextAvailable,
        });
        if (retry.success) {
          syncedCount++;
          corr = res.nextAvailable + 1;
        }
      }
    }

    return { success: true, syncedCount, dbReady: true };
  } catch (err) {
    return {
      success: false,
      syncedCount: 0,
      dbReady: false,
      error: err instanceof Error ? err.message : 'Error al sincronizar registros locales.',
    };
  }
}

export interface SecretariaWorkerSuggestion {
  name: string;
  position: string;
  department: string;
}

function toTitleCaseName(raw: string): string {
  return raw
    .trim()
    .replace(/\s{2,}/g, ' ')
    .toLowerCase()
    .replace(/(^|\s)\S/g, (ch) => ch.toUpperCase());
}

/**
 * Obtiene el padrón de personal de ENDE DEORURO para autocompletado instantáneo de remitentes
 */
export async function getSecretariaWorkersDirectory(): Promise<SecretariaWorkerSuggestion[]> {
  const defaultList: SecretariaWorkerSuggestion[] = [
    {
      name: 'Tatiana Torres Andrade',
      position: 'Supervisor de Seguridad Industrial',
      department: 'Seguridad Industrial',
    },
  ];

  try {
    const { data, error } = await supabase
      .from('workers')
      .select('full_name, position, department')
      .order('full_name', { ascending: true })
      .limit(500);

    if (error || !data) {
      return defaultList;
    }

    const map = new Map<string, SecretariaWorkerSuggestion>();
    for (const def of defaultList) {
      map.set(def.name.toUpperCase(), def);
    }

    for (const row of data) {
      const rawName = String(row.full_name || '').trim();
      if (!rawName || rawName === '-') continue;
      const key = rawName.replace(/\s{2,}/g, ' ').toUpperCase();
      if (!map.has(key)) {
        map.set(key, {
          name: toTitleCaseName(rawName),
          position: toTitleCaseName(String(row.position || '')),
          department: toTitleCaseName(String(row.department || '')),
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  } catch {
    return defaultList;
  }
}
