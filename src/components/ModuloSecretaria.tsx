'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileText,
  FolderOpen,
  Upload,
  Download,
  Eye,
  Printer,
  Plus,
  Search,
  Trash2,
  Edit2,
  CheckCircle2,
  Check,
  ArrowRight,
  Paperclip,
  FileSpreadsheet,
  Image as ImageIcon,
  File as FileIcon,
  X,
  RefreshCw,
  Copy,
  Database,
  Settings2,
  Sliders,
  Sparkles,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import Swal from 'sweetalert2';
import { supabase } from '@/lib/supabase';
import {
  getSecretariaDocuments,
  getNextSecretariaCorrelative,
  saveSecretariaDocument,
  deleteSecretariaDocument,
  syncLocalSecretariaToSupabase,
  getSecretariaWorkersDirectory,
  type SecretariaWorkerSuggestion,
} from '@/app/actions/secretaria';
import {
  SecretariaAttachment,
  SecretariaDeskId,
  SecretariaDocument,
  SecretariaDocumentInput,
  SecretariaFlowDirection,
  SecretariaPriority,
  SECRETARIA_AREA_GROUPS,
  SECRETARIA_AREA_OPTIONS,
  SECRETARIA_DOC_TYPES,
  SECRETARIA_EXTRA_DOC_TYPES,
  SECRETARIA_PRIMARY_DOC_TYPES,
  SECRETARIA_PRIORITY_OPTIONS,
  SECRETARIA_SENDER_OPTIONS,
  SECRETARIA_SQL_MIGRATION,
  SECRETARIA_STATUS_OPTIONS,
  TAHOMA_FONT_FAMILY,
  cleanAiSummaryText,
  extractCiteFromText,
  formatFileSize,
  formatFriendlyLabel,
  getAreaColorTheme,
  getFileKind,
  resolveDeskConfig,
  splitAiSummaryBullets,
} from '@/lib/secretariaTypes';
import { downloadHojaDeRutaGafExcel, downloadSecretariaExcel } from '@/lib/secretariaExcel';

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'csv',
  'jpg',
  'jpeg',
  'png',
  'webp',
]);

type ViewMode = 'register' | 'files' | 'print';
type QuickPill = 'TODOS' | 'URGENTES' | 'NOTA' | 'CARTA' | 'INFORME' | 'SOLICITUD' | 'SIN_ARCHIVO';

interface ModuloSecretariaProps {
  deskId?: SecretariaDeskId;
  currentUserName?: string;
  homeSignal?: number;
}

function createDemoRecords(createdByDesk: SecretariaDeskId): SecretariaDocument[] {
  const today = new Date().toISOString().split('T')[0];
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'demo-sec-1',
      correlative_number: 1,
      flow_direction: 'ENTRADA',
      doc_type: 'NOTA',
      cite_number: 'GG-0142/2026',
      received_date: today,
      received_time: '08:45',
      sender_unit: 'GERENCIA GENERAL',
      sender_name: '',
      target_area: 'MANTENIMIENTO URBANO',
      target_person: '',
      subject: 'COORDINACIÓN PARA MANTENIMIENTO PROGRAMADO EN SUBESTACIONES',
      folios: '3',
      priority: 'Urgente',
      status: 'Derivado',
      observations: 'Atención prioritaria.',
      attachments: [],
      created_by: createdByDesk,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'demo-sec-2',
      correlative_number: 2,
      flow_direction: 'ENTRADA',
      doc_type: 'INFORME',
      cite_number: 'INF-SI-088/2026',
      received_date: today,
      received_time: '09:30',
      sender_unit: 'SEGURIDAD INDUSTRIAL Y SALUD OCUPACIONAL',
      sender_name: '',
      target_area: 'SUPERINTENDENCIA DE ADMINISTRACIÓN Y FINANZAS',
      target_person: '',
      subject: 'INFORME MENSUAL DE INSPECCIÓN DE EXTINTORES Y EPP',
      folios: '12',
      priority: 'Normal',
      status: 'Recibido',
      observations: '',
      attachments: [],
      created_by: createdByDesk,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'demo-sec-3',
      correlative_number: 3,
      flow_direction: 'ENTRADA',
      doc_type: 'CARTA',
      cite_number: 'EXT-019/2026',
      received_date: today,
      received_time: '10:15',
      sender_unit: 'INSTITUCIÓN EXTERNA / PROVEEDOR / USUARIO',
      sender_name: 'PROVEEDORA ELÉCTRICA S.R.L.',
      target_area: 'ODECO',
      target_person: '',
      subject: 'RECLAMO Y SOLICITUD DE VERIFICACIÓN DE MEDIDOR',
      folios: '5',
      priority: 'Muy Urgente',
      status: 'En Trámite',
      observations: '',
      attachments: [],
      created_by: createdByDesk,
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];
}

function sanitizeFileName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 90);
}

function getDocTypeBadge(docType: string): string {
  const upper = docType.toUpperCase();
  if (upper.includes('NOTA')) return 'bg-slate-100 text-[#002f6c] border-slate-300';
  if (upper.includes('CARTA')) return 'bg-indigo-50 text-indigo-900 border-indigo-200';
  if (upper.includes('INFORME')) return 'bg-sky-50 text-sky-900 border-sky-200';
  if (upper.includes('SOLICITUD')) return 'bg-teal-50 text-teal-900 border-teal-300';
  if (upper.includes('MEMOR')) return 'bg-amber-50 text-amber-900 border-amber-200';
  if (upper.includes('CIRCULAR')) return 'bg-cyan-50 text-cyan-900 border-cyan-200';
  return 'bg-slate-100 text-slate-800 border-slate-200';
}

function normalizeForSearch(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function formatIsoToDdMmYyyy(iso: string): string {
  const parts = (iso || '').split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return iso || '';
}

function getStatusBadge(status: string): string {
  switch (status) {
    case 'Recibido':
      return 'bg-sky-50 text-sky-900 border-sky-300';
    case 'Derivado':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    case 'En Trámite':
      return 'bg-orange-50 text-orange-900 border-orange-300';
    case 'Atendido':
      return 'bg-emerald-50 text-emerald-900 border-emerald-300';
    case 'Archivado':
      return 'bg-slate-100 text-slate-700 border-slate-300';
    default:
      return 'bg-slate-50 text-slate-700 border-slate-300';
  }
}

export default function ModuloSecretaria({
  deskId = 'SECRETARIA_1010',
  currentUserName,
  homeSignal = 0,
}: ModuloSecretariaProps) {
  const deskConfig = resolveDeskConfig(deskId);
  const effectiveUserName = currentUserName || deskConfig.title;
  const localDocsKey = `ende_secretaria_docs_v2_${deskConfig.id}`;
  const localResponsibleKey = `ende_secretaria_resp_${deskConfig.id}`;

  const [documents, setDocuments] = useState<SecretariaDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [dbReady, setDbReady] = useState(true);
  const [localPendingCount, setLocalPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>('register');
  const [showCloudModal, setShowCloudModal] = useState(false);

  // Filtros simples en "Mis Archivos"
  const [quickPill, setQuickPill] = useState<QuickPill>('TODOS');
  const [filterArea, setFilterArea] = useState('TODOS');
  const [searchTerm, setSearchTerm] = useState('');

  // Estado del formulario guiado (Pasos 1 → 2 → 3 → 4)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAutoSealEditor, setShowAutoSealEditor] = useState(false);
  const [showOptionalDetails, setShowOptionalDetails] = useState(false);
  const [showOtherTypePicker, setShowOtherTypePicker] = useState(false);

  const [correlativeNumber, setCorrelativeNumber] = useState<number | string>(1);
  const [flowDirection, setFlowDirection] = useState<SecretariaFlowDirection>('ENTRADA');
  const [docType, setDocType] = useState<string>('NOTA');
  const [customDocType, setCustomDocType] = useState('');
  const [citeNumber, setCiteNumber] = useState('');
  const [receivedDate, setReceivedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [receivedTime, setReceivedTime] = useState(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  });
  const [senderUnit, setSenderUnit] = useState<string>('GERENCIA GENERAL');
  const [customSenderUnit, setCustomSenderUnit] = useState('');
  const [senderName, setSenderName] = useState('');
  const [targetArea, setTargetArea] = useState<string>('SUPERINTENDENCIA TÉCNICA');
  const [customTargetArea, setCustomTargetArea] = useState('');
  const [targetPerson, setTargetPerson] = useState('');
  const [subject, setSubject] = useState('');
  const [folios, setFolios] = useState('1');
  const [priority, setPriority] = useState<SecretariaPriority>('Normal');
  const [status, setStatus] = useState<string>('Recibido');
  const [observations, setObservations] = useState('');
  const [attachments, setAttachments] = useState<SecretariaAttachment[]>([]);

  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [isDraggingForm, setIsDraggingForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [attachingDocId, setAttachingDocId] = useState<string | null>(null);

  // Visor modal de archivos y estados de Resumen IA
  const [previewFile, setPreviewFile] = useState<{
    attachment: SecretariaAttachment;
    doc: SecretariaDocument;
  } | null>(null);
  const [summarizingIds, setSummarizingIds] = useState<Record<string, boolean>>({});
  const [expandedSummaries, setExpandedSummaries] = useState<Record<string, boolean>>({});
  const [aiFormErrors, setAiFormErrors] = useState<Record<string, string>>({});
  const [citeAutoDetected, setCiteAutoDetected] = useState(false);

  // Directorio de trabajadores para autocompletado instantáneo (ej. T -> Tatiana Torres Andrade)
  const [workersDirectory, setWorkersDirectory] = useState<SecretariaWorkerSuggestion[]>([
    {
      name: 'Tatiana Torres Andrade',
      position: 'Supervisor de Seguridad Industrial',
      department: 'Seguridad Industrial',
    },
  ]);
  const [showSenderSuggestions, setShowSenderSuggestions] = useState(false);
  const [activeSenderIdx, setActiveSenderIdx] = useState(0);

  // Impresión (Hoja de Ruta Oficial GAF-05-01 o Libro General)
  const [printMode, setPrintMode] = useState<'slip' | 'book'>('slip');
  const [printSlipDoc, setPrintSlipDoc] = useState<SecretariaDocument | null>(null);
  const [prefillFirstPass, setPrefillFirstPass] = useState(true);
  const [gafResponsible, setGafResponsible] = useState(() => deskConfig.title);
  const [gafBlockCount, setGafBlockCount] = useState<5 | 10 | 16>(5);
  const [showPrintSettings, setShowPrintSettings] = useState(false);
  const [printTitle, setPrintTitle] = useState(
    () => `ENDE DEORURO S.A. · ${deskConfig.title.toUpperCase()}`
  );
  const [printSubtitle, setPrintSubtitle] = useState(
    'LIBRO OFICIAL DE RECEPCIÓN Y DERIVACIÓN DE CORRESPONDENCIA'
  );
  const [printSignLeft, setPrintSignLeft] = useState('SECRETARÍA / RECEPCIÓN ENDE DEORURO');
  const [printSignRight, setPrintSignRight] = useState('V° B° JEFATURA / GERENCIA');

  const formFileInputRef = useRef<HTMLInputElement | null>(null);
  const rowFileInputRef = useRef<HTMLInputElement | null>(null);
  const rowUploadTargetRef = useRef<SecretariaDocument | null>(null);

  useEffect(() => {
    try {
      const savedResp = localStorage.getItem(localResponsibleKey);
      if (savedResp && savedResp.trim()) {
        setGafResponsible(savedResp);
      } else {
        setGafResponsible(deskConfig.title);
      }
    } catch {
      setGafResponsible(deskConfig.title);
    }
    void loadDocuments(true);
    void getSecretariaWorkersDirectory().then((list) => {
      if (Array.isArray(list) && list.length > 0) {
        setWorkersDirectory(list);
      }
    });
  }, [deskConfig.id]);

  // Botón "Menú Principal" del encabezado: regresa siempre a la vista principal de Secretaría (Mis Archivos)
  useEffect(() => {
    if (homeSignal > 0) {
      setViewMode('files');
      setEditingId(null);
      setPreviewFile(null);
      setShowCloudModal(false);
      setQuickPill('TODOS');
      setFilterArea('TODOS');
      setSearchTerm('');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  }, [homeSignal]);

  const readLocalDocs = (): SecretariaDocument[] => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(localDocsKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const writeLocalDocs = (docs: SecretariaDocument[]) => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(localDocsKey, JSON.stringify(docs));
    } catch {
      // Ignorar si localStorage está lleno
    }
  };

  const loadDocuments = async (initialLoad = false) => {
    setLoading(true);
    try {
      const res = await getSecretariaDocuments(deskConfig.id);
      setDbReady(res.dbReady);

      const localDocs = readLocalDocs();
      let activeDocs: SecretariaDocument[];
      if (res.dbReady) {
        activeDocs = res.data;
        setDocuments(res.data);
        const realLocalPending = localDocs.filter((d) => !d.id.startsWith('demo-'));
        setLocalPendingCount(realLocalPending.length);
      } else {
        activeDocs = localDocs;
        setDocuments(localDocs);
        setLocalPendingCount(localDocs.length);
      }

      if (initialLoad) {
        const nextCorr =
          activeDocs.length > 0 ? Math.max(...activeDocs.map((d) => d.correlative_number)) + 1 : 1;
        setCorrelativeNumber(nextCorr);
        if (activeDocs.length > 0) {
          setViewMode('files');
        } else {
          setViewMode('register');
        }
      }
    } catch (err) {
      console.error('Error cargando secretaría:', err);
      setDbReady(false);
      setDocuments(readLocalDocs());
    } finally {
      setLoading(false);
    }
  };

  const uploadFilesToStorage = async (fileList: FileList | File[]): Promise<SecretariaAttachment[]> => {
    const files = Array.from(fileList);
    if (files.length === 0) return [];

    const uploaded: SecretariaAttachment[] = [];
    const errors: string[] = [];
    const yearMonth = new Date().toISOString().slice(0, 7);

    for (const file of files) {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        errors.push(`${file.name}: formato no permitido.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        errors.push(`${file.name}: supera 25 MB.`);
        continue;
      }

      const cleanName = sanitizeFileName(file.name) || `documento.${ext || 'pdf'}`;
      const randomPart = Math.random().toString(36).slice(2, 9);
      const basePath = `${deskConfig.storagePrefix}/${yearMonth}/${Date.now()}_${randomPart}_${cleanName}`;

      let usedBucket = 'secretaria-docs';
      let finalPath = basePath;

      const primaryUpload = await supabase.storage
        .from('secretaria-docs')
        .upload(basePath, file, { cacheControl: '3600', upsert: false });

      if (primaryUpload.error) {
        usedBucket = 'evidences';
        finalPath = `secretaria/${basePath}`;
        const fallbackUpload = await supabase.storage
          .from('evidences')
          .upload(finalPath, file, { cacheControl: '3600', upsert: false });

        if (fallbackUpload.error) {
          errors.push(`${file.name}: ${fallbackUpload.error.message}`);
          continue;
        }
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from(usedBucket).getPublicUrl(finalPath);

      uploaded.push({
        id: `${Date.now()}_${randomPart}`,
        name: file.name,
        url: publicUrl,
        storagePath: finalPath,
        bucket: usedBucket,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        uploadedAt: new Date().toISOString(),
      });
    }

    if (errors.length > 0) {
      Swal.fire({
        icon: uploaded.length > 0 ? 'warning' : 'error',
        title: 'Aviso al subir archivo',
        text: errors.join('\n'),
      });
    }

    return uploaded;
  };

  const resetForm = async () => {
    setEditingId(null);
    setShowAutoSealEditor(false);
    setShowOptionalDetails(false);
    setShowOtherTypePicker(false);

    let nextNum =
      documents.length > 0 ? Math.max(...documents.map((d) => d.correlative_number)) + 1 : 1;
    if (dbReady) {
      const nextRes = await getNextSecretariaCorrelative(deskConfig.id);
      if (nextRes.dbReady) nextNum = nextRes.next;
    }

    const now = new Date();
    setCorrelativeNumber(nextNum);
    setFlowDirection('ENTRADA');
    setDocType('NOTA');
    setCustomDocType('');
    setCiteNumber('');
    setCiteAutoDetected(false);
    setReceivedDate(now.toISOString().split('T')[0]);
    setReceivedTime(
      `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    );
    setSenderUnit('GERENCIA GENERAL');
    setCustomSenderUnit('');
    setSenderName('');
    setTargetArea('SUPERINTENDENCIA TÉCNICA');
    setCustomTargetArea('');
    setTargetPerson('');
    setSubject('');
    setFolios('1');
    setPriority('Normal');
    setStatus('Recibido');
    setObservations('');
    setAttachments([]);
  };

  const handleOpenNew = async () => {
    await resetForm();
    setViewMode('register');
  };

  const handleOpenEdit = (doc: SecretariaDocument) => {
    setEditingId(doc.id);
    setShowAutoSealEditor(false);
    setCorrelativeNumber(doc.correlative_number);
    setFlowDirection(doc.flow_direction);

    if ((SECRETARIA_PRIMARY_DOC_TYPES as readonly string[]).includes(doc.doc_type)) {
      setDocType(doc.doc_type);
      setShowOtherTypePicker(false);
      setCustomDocType('');
    } else if ((SECRETARIA_DOC_TYPES as readonly string[]).includes(doc.doc_type)) {
      setDocType(doc.doc_type);
      setShowOtherTypePicker(true);
      setCustomDocType('');
    } else {
      setDocType('OTRO');
      setShowOtherTypePicker(true);
      setCustomDocType(doc.doc_type);
    }

    setCiteNumber(doc.cite_number === 'S/N' ? '' : doc.cite_number);
    setCiteAutoDetected(false);
    setReceivedDate(doc.received_date);
    setReceivedTime(doc.received_time || '08:30');

    if (SECRETARIA_SENDER_OPTIONS.some((o) => o.value === doc.sender_unit)) {
      setSenderUnit(doc.sender_unit);
      setCustomSenderUnit('');
    } else {
      setSenderUnit('OTRO');
      setCustomSenderUnit(doc.sender_unit);
    }
    setSenderName(doc.sender_name || '');

    if (SECRETARIA_AREA_OPTIONS.some((o) => o.value === doc.target_area)) {
      setTargetArea(doc.target_area);
      setCustomTargetArea('');
    } else {
      setTargetArea('OTRO');
      setCustomTargetArea(doc.target_area);
    }
    setTargetPerson(doc.target_person || '');

    setSubject(doc.subject);
    setFolios(doc.folios || '1');
    setPriority(doc.priority);
    setStatus(doc.status);
    setObservations(doc.observations || '');
    setAttachments(doc.attachments || []);
    setShowOptionalDetails(
      Boolean(doc.target_person || doc.observations || (doc.folios && doc.folios !== '1'))
    );
    setViewMode('register');
  };

  const requestAiSummary = async (
    att: SecretariaAttachment,
    context?: {
      docType?: string;
      senderUnit?: string;
      targetArea?: string;
      subject?: string;
      citeNumber?: string;
    }
  ): Promise<{
    summary?: string;
    suggestedSubject?: string;
    suggestedCite?: string;
    suggestedDocType?: string;
    model?: string;
    error?: string;
  }> => {
    try {
      const response = await fetch('/api/secretaria/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileUrl: att.url,
          fileName: att.name,
          mimeType: att.mimeType,
          context,
        }),
      });
      const json = await response.json();
      if (!response.ok || json.error) {
        return { error: json.error || 'No se pudo generar el resumen con IA.' };
      }
      return json;
    } catch {
      return { error: 'No se pudo conectar con el servicio de resumen IA.' };
    }
  };

  const summarizeFormAttachment = async (
    att: SecretariaAttachment,
    autoFilenameSubject?: string,
    autoFilenameCite?: string
  ) => {
    setSummarizingIds((prev) => ({ ...prev, [att.id]: true }));
    setAiFormErrors((prev) => {
      const copy = { ...prev };
      delete copy[att.id];
      return copy;
    });

    const res = await requestAiSummary(att, {
      docType: docType === 'OTRO' ? customDocType : docType,
      senderUnit: senderUnit === 'OTRO' ? customSenderUnit : senderUnit,
      targetArea: targetArea === 'OTRO' ? customTargetArea : targetArea,
      subject,
      citeNumber,
    });

    setSummarizingIds((prev) => ({ ...prev, [att.id]: false }));

    // Capturar CITE detectado dentro del documento incluso si el resumen IA no estuvo disponible
    if (res.suggestedCite) {
      const cleanCite = res.suggestedCite.trim().toUpperCase();
      if (cleanCite) {
        setCiteNumber((prev) => {
          const cur = prev.trim();
          if (!cur || cur === 'S/N' || (autoFilenameCite && cur === autoFilenameCite)) {
            setCiteAutoDetected(true);
            return cleanCite;
          }
          return prev;
        });
      }
    }

    if (!editingId && res.suggestedDocType) {
      const upperType = res.suggestedDocType.trim().toUpperCase();
      if ((SECRETARIA_PRIMARY_DOC_TYPES as readonly string[]).includes(upperType)) {
        setDocType(upperType);
        setShowOtherTypePicker(false);
      }
    }

    if (res.suggestedSubject) {
      const cleanSuggested = res.suggestedSubject.trim();
      setSubject((prev) => {
        const cur = prev.trim();
        if (!cur || (autoFilenameSubject && cur === autoFilenameSubject)) {
          return cleanSuggested;
        }
        return prev;
      });
    }

    if (res.error || !res.summary) {
      setAiFormErrors((prev) => ({
        ...prev,
        [att.id]: res.error || 'Resumen IA no disponible en este entorno.',
      }));
      return;
    }

    const cleanedSummary = cleanAiSummaryText(res.summary);
    const generatedAt = new Date().toISOString();
    setAttachments((prev) =>
      prev.map((item) =>
        item.id === att.id
          ? {
              ...item,
              aiSummary: cleanedSummary,
              aiGeneratedAt: generatedAt,
              aiModel: res.model || 'claude-haiku-5-5',
            }
          : item
      )
    );
  };

  const handleFormFiles = async (fileList: FileList | File[]) => {
    setUploadingFiles(true);
    const uploaded = await uploadFilesToStorage(fileList);
    setUploadingFiles(false);
    if (uploaded.length > 0) {
      setAttachments((prev) => [...prev, ...uploaded]);

      let autoSuggested = '';
      if (!subject.trim()) {
        autoSuggested = uploaded[0].name
          .replace(/\.[^.]+$/, '')
          .replace(/[_-]+/g, ' ')
          .trim();
        if (autoSuggested) setSubject(autoSuggested);
      }

      // Detectar CITE inmediato desde el nombre del archivo si existe, antes de que termine la lectura interna
      let autoFileCite = '';
      if (!citeNumber.trim()) {
        autoFileCite = extractCiteFromText(uploaded[0].name);
        if (autoFileCite) {
          setCiteNumber(autoFileCite);
          setCiteAutoDetected(true);
        }
      }

      // Analizar contenido interno del archivo (CITE + Asunto + Resumen IA)
      for (const att of uploaded) {
        void summarizeFormAttachment(att, autoSuggested, autoFileCite);
      }
    }
  };

  const buildPayloadFromForm = (overrideCorr?: number): SecretariaDocumentInput | null => {
    const finalDocType = docType === 'OTRO' ? customDocType.trim() : docType;
    const finalSender = senderUnit === 'OTRO' ? customSenderUnit.trim() : senderUnit;
    const finalArea = targetArea === 'OTRO' ? customTargetArea.trim() : targetArea;

    if (!finalDocType) {
      Swal.fire({ icon: 'warning', title: 'Paso 1 incompleto', text: 'Elige o escribe el tipo de documento.' });
      return null;
    }
    if (!finalSender) {
      Swal.fire({ icon: 'warning', title: 'Paso 2 incompleto', text: 'Indica de quién viene el documento.' });
      return null;
    }
    if (!finalArea) {
      Swal.fire({ icon: 'warning', title: 'Paso 2 incompleto', text: 'Indica a qué área va el documento.' });
      return null;
    }
    if (!subject.trim()) {
      Swal.fire({ icon: 'warning', title: 'Paso 3 incompleto', text: 'Escribe brevemente de qué trata el documento.' });
      return null;
    }

    return {
      correlativeNumber: overrideCorr || (correlativeNumber ? Number(correlativeNumber) : undefined),
      flowDirection,
      docType: finalDocType.toUpperCase(),
      citeNumber: citeNumber.trim() || 'S/N',
      receivedDate,
      receivedTime,
      senderUnit: finalSender.toUpperCase(),
      senderName: senderName.trim().toUpperCase(),
      targetArea: finalArea.toUpperCase(),
      targetPerson: targetPerson.trim().toUpperCase(),
      subject: subject.trim().toUpperCase(),
      folios: folios.trim() || '1',
      priority,
      status,
      observations: observations.trim(),
      attachments,
      createdBy: deskConfig.id,
    };
  };

  const persistDocumentLocally = (payload: SecretariaDocumentInput, editId: string | null) => {
    const current = readLocalDocs();
    const nowIso = new Date().toISOString();
    const nextCorr =
      payload.correlativeNumber ||
      (current.length > 0 ? Math.max(...current.map((d) => d.correlative_number)) + 1 : 1);

    let updatedList: SecretariaDocument[];
    if (editId) {
      updatedList = current.map((item) =>
        item.id === editId
          ? {
              ...item,
              correlative_number: nextCorr,
              flow_direction: payload.flowDirection,
              doc_type: payload.docType,
              cite_number: payload.citeNumber || 'S/N',
              received_date: payload.receivedDate,
              received_time: payload.receivedTime || '08:30',
              sender_unit: payload.senderUnit,
              sender_name: payload.senderName || '',
              target_area: payload.targetArea,
              target_person: payload.targetPerson || '',
              subject: payload.subject,
              folios: payload.folios || '1',
              priority: payload.priority,
              status: payload.status,
              observations: payload.observations || '',
              attachments: payload.attachments,
              updated_at: nowIso,
            }
          : item
      );
    } else {
      const newDoc: SecretariaDocument = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        correlative_number: nextCorr,
        flow_direction: payload.flowDirection,
        doc_type: payload.docType,
        cite_number: payload.citeNumber || 'S/N',
        received_date: payload.receivedDate,
        received_time: payload.receivedTime || '08:30',
        sender_unit: payload.senderUnit,
        sender_name: payload.senderName || '',
        target_area: payload.targetArea,
        target_person: payload.targetPerson || '',
        subject: payload.subject,
        folios: payload.folios || '1',
        priority: payload.priority,
        status: payload.status,
        observations: payload.observations || '',
        attachments: payload.attachments,
        created_by: deskConfig.id,
        created_at: nowIso,
        updated_at: nowIso,
      };
      updatedList = [newDoc, ...current];
    }

    updatedList.sort((a, b) => b.correlative_number - a.correlative_number);
    writeLocalDocs(updatedList);
    setDocuments(updatedList);
    setLocalPendingCount(updatedList.length);
  };

  const handleSaveSubmit = async (e: React.FormEvent, overrideCorr?: number) => {
    e.preventDefault();
    const payload = buildPayloadFromForm(overrideCorr);
    if (!payload) return;

    setIsSubmitting(true);
    const isLocalRecord = editingId?.startsWith('local-') || editingId?.startsWith('demo-');

    if (dbReady && !isLocalRecord) {
      const res = await saveSecretariaDocument(payload, editingId || undefined, deskConfig.id);
      setIsSubmitting(false);

      if (!res.dbReady) {
        setDbReady(false);
        persistDocumentLocally(payload, editingId);
        Swal.fire({
          icon: 'success',
          title: 'Documento guardado',
          text: 'Guardado en respaldo local.',
          timer: 1800,
          showConfirmButton: false,
        });
        setViewMode('files');
        return;
      }

      if (res.isDuplicate && res.nextAvailable) {
        const confirm = await Swal.fire({
          icon: 'warning',
          title: 'Número correlativo ya usado',
          text: `¿Guardar con el número #${res.nextAvailable}?`,
          showCancelButton: true,
          confirmButtonColor: '#002f6c',
          confirmButtonText: `Usar #${res.nextAvailable}`,
          cancelButtonText: 'Cancelar',
        });
        if (confirm.isConfirmed) {
          setCorrelativeNumber(res.nextAvailable);
          await handleSaveSubmit(e, res.nextAvailable);
        }
        return;
      }

      if (!res.success) {
        Swal.fire({ icon: 'error', title: 'No se pudo guardar', text: res.error || 'Error inesperado' });
        return;
      }

      await loadDocuments();
      Swal.fire({
        icon: 'success',
        title: editingId ? 'Cambios guardados' : 'Documento registrado',
        text: `Registro #${res.record?.correlative_number} listo en Mis Archivos.`,
        timer: 1600,
        showConfirmButton: false,
      });
      setViewMode('files');
      return;
    }

    persistDocumentLocally(payload, editingId);
    setIsSubmitting(false);
    Swal.fire({
      icon: 'success',
      title: editingId ? 'Cambios guardados' : 'Documento registrado',
      timer: 1500,
      showConfirmButton: false,
    });
    setViewMode('files');
  };

  const handleQuickStatusChange = async (doc: SecretariaDocument, newStatus: string) => {
    const payload: SecretariaDocumentInput = {
      correlativeNumber: doc.correlative_number,
      flowDirection: doc.flow_direction,
      docType: doc.doc_type,
      citeNumber: doc.cite_number,
      receivedDate: doc.received_date,
      receivedTime: doc.received_time,
      senderUnit: doc.sender_unit,
      senderName: doc.sender_name,
      targetArea: doc.target_area,
      targetPerson: doc.target_person,
      subject: doc.subject,
      folios: doc.folios,
      priority: doc.priority,
      status: newStatus,
      observations: doc.observations,
      attachments: doc.attachments,
      createdBy: doc.created_by,
    };

    if (dbReady && !doc.id.startsWith('local-') && !doc.id.startsWith('demo-')) {
      const res = await saveSecretariaDocument(payload, doc.id, deskConfig.id);
      if (res.success && res.record) {
        setDocuments((prev) => prev.map((d) => (d.id === doc.id ? res.record! : d)));
      }
    } else {
      persistDocumentLocally(payload, doc.id);
    }
  };

  const summarizeExistingDocAttachment = async (
    doc: SecretariaDocument,
    att: SecretariaAttachment,
    options?: { silentError?: boolean }
  ) => {
    setSummarizingIds((prev) => ({ ...prev, [att.id]: true }));

    const res = await requestAiSummary(att, {
      docType: doc.doc_type,
      senderUnit: doc.sender_unit,
      targetArea: doc.target_area,
      subject: doc.subject,
      citeNumber: doc.cite_number,
    });

    setSummarizingIds((prev) => ({ ...prev, [att.id]: false }));

    if (res.error || !res.summary) {
      if (!options?.silentError) {
        Swal.fire({
          icon: 'warning',
          title: 'No se pudo generar el resumen IA',
          text: res.error || 'Verifica la conexión del proveedor de IA.',
        });
      }
      return;
    }

    const cleanedSummary = cleanAiSummaryText(res.summary);
    const enrichedAtt: SecretariaAttachment = {
      ...att,
      aiSummary: cleanedSummary,
      aiGeneratedAt: new Date().toISOString(),
      aiModel: res.model || 'claude-haiku-5-5',
    };

    // Usar la versión más reciente del documento en memoria
    let targetDoc = doc;
    setDocuments((prev) => {
      const found = prev.find((d) => d.id === doc.id);
      if (found) targetDoc = found;
      return prev;
    });

    const newAttachments = targetDoc.attachments.map((a) =>
      a.id === att.id ? enrichedAtt : a
    );
    const updatedCite =
      (!targetDoc.cite_number || targetDoc.cite_number === 'S/N') && res.suggestedCite?.trim()
        ? res.suggestedCite.trim().toUpperCase()
        : targetDoc.cite_number;

    const payload: SecretariaDocumentInput = {
      correlativeNumber: targetDoc.correlative_number,
      flowDirection: targetDoc.flow_direction,
      docType: targetDoc.doc_type,
      citeNumber: updatedCite,
      receivedDate: targetDoc.received_date,
      receivedTime: targetDoc.received_time,
      senderUnit: targetDoc.sender_unit,
      senderName: targetDoc.sender_name,
      targetArea: targetDoc.target_area,
      targetPerson: targetDoc.target_person,
      subject: targetDoc.subject,
      folios: targetDoc.folios,
      priority: targetDoc.priority,
      status: targetDoc.status,
      observations: targetDoc.observations,
      attachments: newAttachments,
      createdBy: targetDoc.created_by,
    };

    if (dbReady && !targetDoc.id.startsWith('local-') && !targetDoc.id.startsWith('demo-')) {
      const saved = await saveSecretariaDocument(payload, targetDoc.id, deskConfig.id);
      if (saved.success && saved.record) {
        setDocuments((prev) =>
          prev.map((d) => (d.id === targetDoc.id ? saved.record! : d))
        );
        setPreviewFile((prev) =>
          prev && prev.attachment.id === att.id
            ? { doc: saved.record!, attachment: enrichedAtt }
            : prev
        );
      }
    } else {
      persistDocumentLocally(payload, targetDoc.id);
      setPreviewFile((prev) =>
        prev && prev.attachment.id === att.id
          ? { doc: { ...targetDoc, attachments: newAttachments }, attachment: enrichedAtt }
          : prev
      );
    }

    setExpandedSummaries((prev) => ({ ...prev, [att.id]: true }));
  };

  const handleToggleOrGenerateSummary = (
    doc: SecretariaDocument,
    att: SecretariaAttachment,
    forceRegenerate = false
  ) => {
    if (att.aiSummary && !forceRegenerate) {
      setExpandedSummaries((prev) => ({ ...prev, [att.id]: !prev[att.id] }));
      return;
    }
    void summarizeExistingDocAttachment(doc, att, { silentError: false });
  };

  const handleAttachToExistingRow = async (doc: SecretariaDocument, fileList: FileList | File[]) => {
    setAttachingDocId(doc.id);
    const uploaded = await uploadFilesToStorage(fileList);
    if (uploaded.length === 0) {
      setAttachingDocId(null);
      return;
    }

    const updatedAttachments = [...doc.attachments, ...uploaded];
    const payload: SecretariaDocumentInput = {
      correlativeNumber: doc.correlative_number,
      flowDirection: doc.flow_direction,
      docType: doc.doc_type,
      citeNumber: doc.cite_number,
      receivedDate: doc.received_date,
      receivedTime: doc.received_time,
      senderUnit: doc.sender_unit,
      senderName: doc.sender_name,
      targetArea: doc.target_area,
      targetPerson: doc.target_person,
      subject: doc.subject,
      folios: doc.folios,
      priority: doc.priority,
      status: doc.status,
      observations: doc.observations,
      attachments: updatedAttachments,
      createdBy: doc.created_by,
    };

    let updatedDocRecord: SecretariaDocument = {
      ...doc,
      attachments: updatedAttachments,
    };

    if (dbReady && !doc.id.startsWith('local-') && !doc.id.startsWith('demo-')) {
      const res = await saveSecretariaDocument(payload, doc.id, deskConfig.id);
      if (res.success && res.record) {
        updatedDocRecord = res.record;
        setDocuments((prev) => prev.map((d) => (d.id === doc.id ? res.record! : d)));
      }
    } else {
      persistDocumentLocally(payload, doc.id);
    }

    setAttachingDocId(null);
    Swal.fire({
      icon: 'success',
      title: 'Archivo subido',
      text: `Adjuntado al registro #${doc.correlative_number}. Generando resumen con IA...`,
      timer: 1600,
      showConfirmButton: false,
    });

    // Generar resumen con IA automáticamente para cada archivo recién subido
    for (const att of uploaded) {
      void summarizeExistingDocAttachment(updatedDocRecord, att, { silentError: true });
    }
  };

  const handleDeleteDoc = async (doc: SecretariaDocument) => {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `¿Eliminar registro #${doc.correlative_number}?`,
      text: doc.subject,
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar',
    });
    if (!confirm.isConfirmed) return;

    if (dbReady && !doc.id.startsWith('local-') && !doc.id.startsWith('demo-')) {
      const res = await deleteSecretariaDocument(doc.id, deskConfig.id);
      if (!res.success) {
        Swal.fire({ icon: 'error', title: 'Error', text: res.error || 'No se pudo eliminar.' });
        return;
      }
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
    } else {
      const nextList = readLocalDocs().filter((d) => d.id !== doc.id);
      writeLocalDocs(nextList);
      setDocuments(nextList);
      setLocalPendingCount(nextList.length);
    }
  };

  const handleLoadDemoExamples = () => {
    const demos = createDemoRecords(deskConfig.id);
    const existing = readLocalDocs();
    const merged = [...demos, ...existing.filter((d) => !d.id.startsWith('demo-'))];
    writeLocalDocs(merged);
    setDocuments(merged);
    setLocalPendingCount(merged.length);
    setShowCloudModal(false);
    setViewMode('files');
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SECRETARIA_SQL_MIGRATION);
      Swal.fire({
        icon: 'success',
        title: 'SQL copiado',
        text: 'Pégalo en el SQL Editor de Supabase para activar la base compartida.',
        timer: 2200,
        showConfirmButton: false,
      });
    } catch {
      Swal.fire({
        icon: 'info',
        title: 'Archivo SQL',
        text: 'El script está en supabase/migrations/202612110012_secretaria.sql',
      });
    }
  };

  const handleSyncLocalToSupabase = async () => {
    const localDocs = readLocalDocs().filter((d) => !d.id.startsWith('demo-'));
    if (localDocs.length === 0) return;

    setSyncing(true);
    const inputs: SecretariaDocumentInput[] = localDocs.map((d) => ({
      correlativeNumber: d.correlative_number,
      flowDirection: d.flow_direction,
      docType: d.doc_type,
      citeNumber: d.cite_number,
      receivedDate: d.received_date,
      receivedTime: d.received_time,
      senderUnit: d.sender_unit,
      senderName: d.sender_name,
      targetArea: d.target_area,
      targetPerson: d.target_person,
      subject: d.subject,
      folios: d.folios,
      priority: d.priority,
      status: d.status,
      observations: d.observations,
      attachments: d.attachments,
      createdBy: d.created_by,
    }));

    const res = await syncLocalSecretariaToSupabase(inputs, deskConfig.id);
    setSyncing(false);

    if (!res.success) {
      Swal.fire({ icon: 'error', title: 'No se pudo sincronizar', text: res.error || 'Verifica la tabla.' });
      return;
    }

    writeLocalDocs([]);
    setLocalPendingCount(0);
    setShowCloudModal(false);
    await loadDocuments();
    Swal.fire({
      icon: 'success',
      title: 'Sincronizado',
      text: `Se subieron ${res.syncedCount} registro(s) a Supabase.`,
      timer: 1800,
      showConfirmButton: false,
    });
  };

  const uniqueAreas = useMemo(
    () => Array.from(new Set(documents.map((d) => d.target_area).filter(Boolean))).sort(),
    [documents]
  );

  const counts = useMemo(() => {
    return {
      all: documents.length,
      urgent: documents.filter((d) => d.priority === 'Urgente' || d.priority === 'Muy Urgente')
        .length,
      nota: documents.filter((d) => d.doc_type === 'NOTA').length,
      carta: documents.filter((d) => d.doc_type === 'CARTA').length,
      informe: documents.filter((d) => d.doc_type === 'INFORME').length,
      solicitud: documents.filter((d) => d.doc_type === 'SOLICITUD').length,
      noFile: documents.filter((d) => d.attachments.length === 0).length,
    };
  }, [documents]);

  // Sugerencias instantáneas al escribir el nombre de quien remite (ej. "T" -> "Tatiana Torres Andrade")
  const senderSuggestions = useMemo(() => {
    const q = normalizeForSearch(senderName);
    if (!q) return [];

    const combined = new Map<string, SecretariaWorkerSuggestion>();
    for (const w of workersDirectory) {
      combined.set(w.name.toUpperCase(), w);
    }
    for (const d of documents) {
      const prevSender = (d.sender_name || '').trim();
      if (prevSender && !combined.has(prevSender.toUpperCase())) {
        combined.set(prevSender.toUpperCase(), {
          name: formatFriendlyLabel(prevSender),
          position: '',
          department: formatFriendlyLabel(d.sender_unit),
        });
      }
    }

    const matches: { item: SecretariaWorkerSuggestion; score: number }[] = [];
    for (const item of combined.values()) {
      const normName = normalizeForSearch(item.name);
      if (normName === q) continue; // Ya está escrito exacto

      if (normName.startsWith(q)) {
        // Prioridad máxima a coincidencias desde el inicio (con impulso a Tatiana Torres Andrade al escribir T)
        const boost = normName.startsWith('tatiana torres') ? -1 : 0;
        matches.push({ item, score: boost });
      } else if (normName.split(/\s+/).some((word) => word.startsWith(q))) {
        matches.push({ item, score: 1 });
      } else if (normName.includes(q)) {
        matches.push({ item, score: 2 });
      }
    }

    return matches
      .sort((a, b) => a.score - b.score || a.item.name.localeCompare(b.item.name, 'es'))
      .slice(0, 7)
      .map((m) => m.item);
  }, [senderName, workersDirectory, documents]);

  const filteredDocuments = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return documents.filter((doc) => {
      if (
        quickPill === 'URGENTES' &&
        doc.priority !== 'Urgente' &&
        doc.priority !== 'Muy Urgente'
      ) {
        return false;
      }
      if (quickPill === 'NOTA' && doc.doc_type !== 'NOTA') return false;
      if (quickPill === 'CARTA' && doc.doc_type !== 'CARTA') return false;
      if (quickPill === 'INFORME' && doc.doc_type !== 'INFORME') return false;
      if (quickPill === 'SOLICITUD' && doc.doc_type !== 'SOLICITUD') return false;
      if (quickPill === 'SIN_ARCHIVO' && doc.attachments.length > 0) return false;
      if (filterArea !== 'TODOS' && doc.target_area !== filterArea) return false;

      if (term) {
        const hay = [
          String(doc.correlative_number),
          doc.doc_type,
          doc.cite_number,
          doc.sender_unit,
          formatFriendlyLabel(doc.sender_unit),
          doc.target_area,
          formatFriendlyLabel(doc.target_area),
          doc.subject,
          ...doc.attachments.flatMap((a) => [a.name, a.aiSummary || '']),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [documents, quickPill, filterArea, searchTerm]);

  const step1Done = Boolean(docType && (docType !== 'OTRO' || customDocType.trim()));
  const step2Done = Boolean(
    senderUnit &&
      (senderUnit !== 'OTRO' || customSenderUnit.trim()) &&
      targetArea &&
      (targetArea !== 'OTRO' || customTargetArea.trim())
  );
  const step3Done = Boolean(subject.trim());

  const senderTheme = getAreaColorTheme(
    senderUnit === 'OTRO' ? customSenderUnit || 'Otra procedencia' : senderUnit
  );
  const targetTheme = getAreaColorTheme(
    targetArea === 'OTRO' ? customTargetArea || 'Otra área' : targetArea
  );
  const resolvedTypePreview =
    docType === 'OTRO'
      ? formatFriendlyLabel(customDocType || 'Documento')
      : formatFriendlyLabel(docType);

  const openHojaDeRutaPrint = (doc: SecretariaDocument) => {
    setPrintMode('slip');
    setPrintSlipDoc(doc);
    setViewMode('print');
  };

  return (
    <div className="space-y-4" style={{ fontFamily: TAHOMA_FONT_FAMILY }}>
      <input
        ref={rowFileInputRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,image/*"
        className="hidden"
        onChange={(e) => {
          const target = rowUploadTargetRef.current;
          if (target && e.target.files?.length) {
            void handleAttachToExistingRow(target, e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* BARRA SUPERIOR SIMPLE (2 VISTAS + EXPORTAR/IMPRIMIR) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-2 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleOpenNew()}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              viewMode === 'register'
                ? 'bg-[#002f6c] text-white shadow-md border border-amber-400/60'
                : 'bg-blue-50 text-[#002f6c] hover:bg-blue-100 border border-blue-200'
            }`}
          >
            <Plus className={`w-4 h-4 ${viewMode === 'register' ? 'text-amber-300' : 'text-[#002f6c]'}`} />
            <span>{editingId ? 'Editando Documento' : 'Registrar Documento'}</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('files')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              viewMode === 'files'
                ? 'bg-[#002f6c] text-white shadow-md border border-amber-400/60'
                : 'text-slate-700 hover:bg-slate-100 border border-transparent'
            }`}
          >
            <FolderOpen className={`w-4 h-4 ${viewMode === 'files' ? 'text-amber-300' : 'text-amber-600'}`} />
            <span>Mis Archivos</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                viewMode === 'files' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {documents.length}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              void downloadSecretariaExcel(
                filteredDocuments,
                `${effectiveUserName.toUpperCase()} · REPORTE GENERADO EL ${new Date().toLocaleDateString('es-BO')} · TOTAL REGISTROS: ${filteredDocuments.length}`
              )
            }
            disabled={filteredDocuments.length === 0}
            className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer"
            title="Descargar planilla en Excel"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!printSlipDoc && documents.length > 0) setPrintSlipDoc(documents[0]);
              setPrintMode('book');
              setViewMode('print');
            }}
            disabled={documents.length === 0}
            className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-800 px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 transition cursor-pointer"
            title="Imprimir libro o hoja de ruta"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir</span>
          </button>

          {(!dbReady || localPendingCount > 0) && (
            <button
              type="button"
              onClick={() => setShowCloudModal(true)}
              className="flex items-center gap-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 px-3 py-2 rounded-xl text-xs font-bold border border-amber-300 transition cursor-pointer"
              title="Opciones de nube y ejemplos"
            >
              <Database className="w-3.5 h-3.5 text-amber-600" />
              <span>{dbReady ? 'Sincronizar' : 'Nube / Demo'}</span>
            </button>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* VISTA 1: REGISTRAR DOCUMENTO (4 PASOS NUMERADOS, LETRA TAHOMA)      */}
      {/* =================================================================== */}
      {viewMode === 'register' && (
        <form
          onSubmit={(e) => void handleSaveSubmit(e)}
          className="max-w-3xl mx-auto bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden"
        >
          {/* Cabecera compacta + Sello Automático */}
          <div className="bg-gradient-to-r from-[#001e47] via-[#002f6c] to-[#003876] px-5 py-3.5 text-white flex flex-wrap items-center justify-between gap-2 border-b-2 border-amber-400">
            <h2 className="text-sm sm:text-base font-bold flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-300" />
              <span>{editingId ? `Editar Documento #${correlativeNumber}` : 'Nuevo Documento'}</span>
            </h2>

            <div className="flex items-center gap-2 bg-white/10 border border-white/20 rounded-xl px-3 py-1 text-[11px] font-semibold">
              <span className="font-bold text-amber-300">#{correlativeNumber}</span>
              <span className="text-blue-100">· {receivedDate}</span>
              <span className="text-blue-100">· {receivedTime}</span>
              <span className="text-blue-100 hidden sm:inline">
                · {flowDirection === 'ENTRADA' ? 'Entrada' : 'Salida'}
              </span>
              <button
                type="button"
                onClick={() => setShowAutoSealEditor((prev) => !prev)}
                className="ml-1 text-amber-300 hover:underline font-bold cursor-pointer"
              >
                {showAutoSealEditor ? 'Ocultar' : 'Cambiar'}
              </button>
            </div>
          </div>

          {/* Ajuste opcional del sello automático */}
          {showAutoSealEditor && (
            <div className="bg-slate-50 border-b border-slate-200 px-5 py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-600 block mb-1">Movimiento</label>
                <select
                  value={flowDirection}
                  onChange={(e) => setFlowDirection(e.target.value as SecretariaFlowDirection)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  <option value="ENTRADA">Entrada (Recibido)</option>
                  <option value="SALIDA">Salida (Enviado)</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">N° Registro</label>
                <input
                  type="number"
                  min={1}
                  value={correlativeNumber}
                  onChange={(e) => setCorrelativeNumber(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Fecha</label>
                <input
                  type="date"
                  value={receivedDate}
                  onChange={(e) => setReceivedDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                />
              </div>
              <div>
                <label className="font-bold text-slate-600 block mb-1">Hora</label>
                <input
                  type="time"
                  value={receivedTime}
                  onChange={(e) => setReceivedTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                />
              </div>
            </div>
          )}

          <div className="p-5 sm:p-6 space-y-5">
            {/* PASO 1: SUBIR ARCHIVO Y ELEGIR QUÉ ES */}
            <section className="space-y-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                    step1Done ? 'bg-emerald-600 text-white' : 'bg-[#002f6c] text-white'
                  }`}
                >
                  {step1Done ? <Check className="w-3.5 h-3.5" /> : '1'}
                </span>
                <h3 className="text-sm font-bold text-[#001e47]">
                  Sube el archivo y elige qué documento es
                </h3>
              </div>

              <input
                ref={formFileInputRef}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) void handleFormFiles(e.target.files);
                  e.target.value = '';
                }}
              />

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingForm(true);
                }}
                onDragLeave={() => setIsDraggingForm(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingForm(false);
                  if (e.dataTransfer.files?.length) void handleFormFiles(e.dataTransfer.files);
                }}
                onClick={() => formFileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 transition cursor-pointer ${
                  isDraggingForm
                    ? 'border-[#002f6c] bg-blue-50'
                    : 'border-blue-300 bg-blue-50/40 hover:bg-blue-50 hover:border-[#002f6c]'
                }`}
              >
                <div className="flex items-center gap-3 text-center sm:text-left">
                  <div className="bg-[#002f6c] text-amber-300 p-2.5 rounded-xl shrink-0">
                    {uploadingFiles ? (
                      <RefreshCw className="w-5 h-5 animate-spin" />
                    ) : (
                      <Upload className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#001e47]">
                      {uploadingFiles
                        ? 'Subiendo archivo...'
                        : 'Haz clic aquí o suelta el archivo (PDF, foto, Word o Excel)'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Opcional: si aún no lo escaneaste, puedes subirlo después
                    </p>
                  </div>
                </div>
                <span className="bg-white text-[#002f6c] border border-blue-200 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0">
                  Elegir archivo
                </span>
              </div>

              {attachments.length > 0 && (
                <div className="space-y-2.5">
                  {attachments.map((att) => {
                    const isSummarizing = Boolean(summarizingIds[att.id]);
                    const aiErr = aiFormErrors[att.id];
                    const bullets = splitAiSummaryBullets(att.aiSummary);
                    return (
                      <div
                        key={att.id}
                        className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
                          <div className="flex items-center gap-2 min-w-0">
                            <Paperclip className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span className="font-bold truncate max-w-[240px]">{att.name}</span>
                            <span className="text-[10px] text-emerald-700 shrink-0">
                              ({formatFileSize(att.sizeBytes)})
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isSummarizing ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-100 text-purple-900 border border-purple-300 text-[11px] font-bold">
                                <RefreshCw className="w-3 h-3 animate-spin text-purple-700" />
                                <span>Resumiendo con IA...</span>
                              </span>
                            ) : !bullets.length ? (
                              <button
                                type="button"
                                onClick={() => void summarizeFormAttachment(att)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-100 hover:bg-purple-200 text-purple-900 border border-purple-300 text-[11px] font-bold cursor-pointer"
                              >
                                <Sparkles className="w-3 h-3 text-purple-700" />
                                <span>Generar Resumen IA</span>
                              </button>
                            ) : null}

                            <a
                              href={att.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[#002f6c] hover:underline font-bold px-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              Ver
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                              }
                              className="text-red-600 hover:text-red-800 cursor-pointer"
                              title="Quitar archivo"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {bullets.length > 0 && (
                          <div className="bg-white border border-purple-200 rounded-xl p-2.5 text-[11px] text-slate-800 space-y-1.5 shadow-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-purple-800 uppercase">
                                <Sparkles className="w-3 h-3 text-amber-500" />
                                <span>Resumen IA guardado</span>
                              </span>
                            </div>
                            <ul className="space-y-1">
                              {bullets.map((line, idx) => (
                                <li key={idx} className="flex items-start gap-1.5 leading-snug">
                                  <span className="text-purple-700 font-bold select-none">•</span>
                                  <span>{line}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {bullets.length === 0 && aiErr && !isSummarizing && (
                          <p className="text-[10px] text-amber-800 font-semibold">
                            Archivo listo. ({aiErr})
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                {SECRETARIA_PRIMARY_DOC_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setDocType(type);
                      setShowOtherTypePicker(false);
                    }}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border-2 transition cursor-pointer ${
                      docType === type && !showOtherTypePicker
                        ? 'bg-[#002f6c] text-white border-amber-400 shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-300'
                    }`}
                  >
                    {formatFriendlyLabel(type)}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    setShowOtherTypePicker(true);
                    if ((SECRETARIA_PRIMARY_DOC_TYPES as readonly string[]).includes(docType)) {
                      setDocType('MEMORÁNDUM');
                    }
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border-2 transition cursor-pointer ${
                    showOtherTypePicker
                      ? 'bg-[#002f6c] text-white border-amber-400 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-300'
                  }`}
                >
                  Otro...
                </button>
              </div>

              {showOtherTypePicker && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {[...SECRETARIA_EXTRA_DOC_TYPES, 'OTRO'].map((extra) => (
                      <button
                        key={extra}
                        type="button"
                        onClick={() => setDocType(extra)}
                        className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                          docType === extra
                            ? 'bg-[#002f6c] text-white border-amber-400'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {formatFriendlyLabel(extra)}
                      </button>
                    ))}
                  </div>
                  {docType === 'OTRO' && (
                    <input
                      type="text"
                      required
                      value={customDocType}
                      onChange={(e) => setCustomDocType(e.target.value)}
                      placeholder="Escribe qué tipo de documento es..."
                      className="w-full px-3 py-2 rounded-lg border border-amber-400 text-xs font-semibold bg-white"
                    />
                  )}
                </div>
              )}

              {/* CITE visible y autodetectado al subir el archivo */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                <div className="flex items-center gap-2 shrink-0">
                  <label className="text-xs font-bold text-slate-700">N° CITE / Código:</label>
                  {citeAutoDetected && citeNumber && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px] font-bold">
                      <Sparkles className="w-2.5 h-2.5 text-emerald-700" />
                      Capturado del archivo
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 flex-1">
                  <input
                    type="text"
                    value={citeNumber}
                    onChange={(e) => {
                      setCiteNumber(e.target.value);
                      setCiteAutoDetected(false);
                    }}
                    placeholder="Se detecta al subir el archivo o escríbelo (Ej. GG-045/2026)"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#002f6c]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCiteNumber('S/N');
                      setCiteAutoDetected(false);
                    }}
                    className="px-2.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-[#002f6c] shrink-0 cursor-pointer"
                  >
                    S/N
                  </button>
                </div>
              </div>
            </section>

            {/* PASO 2: DE QUIÉN VIENE -> A QUÉ ÁREA VA (CON COLORES POR BLOQUE) */}
            <section className="space-y-3 pt-4 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                      step2Done ? 'bg-emerald-600 text-white' : 'bg-[#002f6c] text-white'
                    }`}
                  >
                    {step2Done ? <Check className="w-3.5 h-3.5" /> : '2'}
                  </span>
                  <h3 className="text-sm font-bold text-[#001e47]">
                    ¿De quién viene y a qué área va?
                  </h3>
                </div>

                {/* Guía visual rápida de colores por Superintendencia/Gerencia */}
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-950 border border-amber-300">
                    <span className="w-2 h-2 rounded-full bg-amber-500" /> Gerencia
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 text-blue-950 border border-blue-300">
                    <span className="w-2 h-2 rounded-full bg-blue-600" /> Distribución
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-950 border border-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-600" /> Comercial
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-purple-950 border border-purple-300">
                    <span className="w-2 h-2 rounded-full bg-purple-600" /> Adm. y Finanzas
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-start">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700">De quién viene:</label>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border inline-flex items-center gap-1 ${senderTheme.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${senderTheme.dotClass}`} />
                      {senderTheme.shortGroup}
                    </span>
                  </div>
                  <select
                    value={senderUnit}
                    onChange={(e) => setSenderUnit(e.target.value)}
                    className={`w-full px-3 py-2.5 rounded-xl border-2 text-xs font-bold focus:outline-none ${senderTheme.selectClass}`}
                  >
                    {SECRETARIA_AREA_GROUPS.map((group) => (
                      <optgroup key={group.id} label={group.groupLabel} className="bg-white text-slate-900">
                        {group.options.map((opt) => (
                          <option key={opt.value} value={opt.value} className="bg-white text-slate-900">
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                    <option value="OTRO" className="bg-white text-slate-900">
                      Otra procedencia (escribir)...
                    </option>
                  </select>
                  {senderUnit === 'OTRO' && (
                    <input
                      type="text"
                      required
                      value={customSenderUnit}
                      onChange={(e) => setCustomSenderUnit(e.target.value)}
                      placeholder="Escribe de dónde viene..."
                      className="w-full px-3 py-2 rounded-xl border border-amber-400 text-xs font-semibold"
                    />
                  )}

                  {/* Autocompletado instantáneo del nombre de quien remite (ej. T -> Tatiana Torres Andrade) */}
                  <div className="relative pt-1">
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">
                      Nombre de quien remite (opcional):
                    </label>
                    <input
                      type="text"
                      value={senderName}
                      onFocus={() => setShowSenderSuggestions(true)}
                      onBlur={() => setTimeout(() => setShowSenderSuggestions(false), 160)}
                      onChange={(e) => {
                        setSenderName(e.target.value);
                        setShowSenderSuggestions(true);
                        setActiveSenderIdx(0);
                      }}
                      onKeyDown={(e) => {
                        if (!showSenderSuggestions || senderSuggestions.length === 0) return;
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setActiveSenderIdx((prev) =>
                            prev + 1 < senderSuggestions.length ? prev + 1 : 0
                          );
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setActiveSenderIdx((prev) =>
                            prev - 1 >= 0 ? prev - 1 : senderSuggestions.length - 1
                          );
                        } else if (e.key === 'Enter' && senderSuggestions[activeSenderIdx]) {
                          e.preventDefault();
                          setSenderName(senderSuggestions[activeSenderIdx].name);
                          setShowSenderSuggestions(false);
                        } else if (e.key === 'Escape') {
                          setShowSenderSuggestions(false);
                        }
                      }}
                      placeholder="Escribe una letra para sugerir (Ej. T → Tatiana Torres Andrade)"
                      autoComplete="off"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-[#002f6c]"
                    />

                    {showSenderSuggestions && senderSuggestions.length > 0 && (
                      <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-blue-200 rounded-xl shadow-xl overflow-hidden max-h-52 overflow-y-auto">
                        {senderSuggestions.map((sug, idx) => (
                          <button
                            key={sug.name}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setSenderName(sug.name);
                              setShowSenderSuggestions(false);
                            }}
                            className={`w-full text-left px-3 py-2 text-xs flex flex-col transition cursor-pointer ${
                              idx === activeSenderIdx
                                ? 'bg-[#002f6c] text-white'
                                : 'hover:bg-blue-50 text-slate-800'
                            }`}
                          >
                            <span className="font-bold">{sug.name}</span>
                            {(sug.position || sug.department) && (
                              <span
                                className={`text-[10px] ${
                                  idx === activeSenderIdx ? 'text-blue-200' : 'text-slate-500'
                                }`}
                              >
                                {[sug.position, sug.department].filter(Boolean).join(' · ')}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="hidden sm:flex items-center justify-center pt-8 text-amber-500">
                  <ArrowRight className="w-5 h-5" />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#002f6c]">A qué área va:</label>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border inline-flex items-center gap-1 ${targetTheme.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${targetTheme.dotClass}`} />
                      {targetTheme.shortGroup}
                    </span>
                  </div>
                  <select
                    value={targetArea}
                    onChange={(e) => setTargetArea(e.target.value)}
                    className={`w-full px-3 py-2.5 rounded-xl border-2 text-xs font-bold focus:outline-none ${targetTheme.selectClass}`}
                  >
                    {SECRETARIA_AREA_GROUPS.map((group) => (
                      <optgroup key={group.id} label={group.groupLabel} className="bg-white text-slate-900">
                        {group.options.map((opt) => (
                          <option key={opt.value} value={opt.value} className="bg-white text-slate-900">
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                    <option value="OTRO" className="bg-white text-slate-900">
                      Otra área (escribir)...
                    </option>
                  </select>
                  {targetArea === 'OTRO' && (
                    <input
                      type="text"
                      required
                      value={customTargetArea}
                      onChange={(e) => setCustomTargetArea(e.target.value)}
                      placeholder="Escribe el área destino..."
                      className="w-full px-3 py-2 rounded-xl border border-amber-400 text-xs font-semibold"
                    />
                  )}
                </div>
              </div>
            </section>

            {/* PASO 3: ¿DE QUÉ TRATA? + PRIORIDAD DIRECTA (NORMAL / URGENTE EN ROJO) */}
            <section className="space-y-3 pt-4 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                      step3Done ? 'bg-emerald-600 text-white' : 'bg-[#002f6c] text-white'
                    }`}
                  >
                    {step3Done ? <Check className="w-3.5 h-3.5" /> : '3'}
                  </span>
                  <h3 className="text-sm font-bold text-[#001e47]">¿De qué trata? (Asunto)</h3>
                </div>

                {/* Botones rápidos de Prioridad para marcar Urgente en 1 clic */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-500 mr-0.5">Prioridad:</span>
                  {SECRETARIA_PRIORITY_OPTIONS.map((p) => {
                    const isSelected = priority === p;
                    const isRed = p === 'Urgente' || p === 'Muy Urgente';
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          isSelected
                            ? isRed
                              ? 'bg-red-600 text-white border-red-700 shadow-sm'
                              : 'bg-slate-800 text-white border-slate-900'
                            : isRed
                            ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
              </div>

              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ej. Solicitud de mantenimiento en subestación..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#002f6c]"
              />

              <div>
                <button
                  type="button"
                  onClick={() => setShowOptionalDetails((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#004b93] hover:text-[#001e47] cursor-pointer"
                >
                  {showOptionalDetails ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {showOptionalDetails
                      ? 'Ocultar datos opcionales'
                      : '+ Agregar fojas, destinatario específico u observación (opcional)'}
                  </span>
                </button>

                {showOptionalDetails && (
                  <div className="mt-3 bg-slate-50 border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Fojas / Adjuntos</label>
                      <input
                        type="text"
                        value={folios}
                        onChange={(e) => setFolios(e.target.value)}
                        placeholder="Ej. 3 fojas"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Estado inicial</label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                      >
                        {SECRETARIA_STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">
                        Dirigido a (persona)
                      </label>
                      <input
                        type="text"
                        value={targetPerson}
                        onChange={(e) => setTargetPerson(e.target.value)}
                        placeholder="Opcional"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="font-bold text-slate-700 block mb-1">
                        Acción / Comentarios / Proveído
                      </label>
                      <input
                        type="text"
                        value={observations}
                        onChange={(e) => setObservations(e.target.value)}
                        placeholder="Nota breve o instrucción para la Hoja de Ruta..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* PASO 4: GUARDAR */}
            <section className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                <span className="w-6 h-6 rounded-full bg-[#002f6c] text-white text-xs font-bold flex items-center justify-center shrink-0">
                  4
                </span>
                <strong className="text-[#001e47]">{resolvedTypePreview}</strong>
                {priority !== 'Normal' && (
                  <span className="px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-bold uppercase">
                    {priority}
                  </span>
                )}
                <span>·</span>
                <span className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${senderTheme.badgeClass}`}>
                  {senderTheme.label}
                </span>
                <span className="text-amber-600 font-bold">➔</span>
                <span className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${targetTheme.badgeClass}`}>
                  {targetTheme.label}
                </span>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                {documents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setViewMode('files')}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    uploadingFiles ||
                    attachments.some((a) => Boolean(summarizingIds[a.id]))
                  }
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-2 bg-gradient-to-r from-[#001e47] via-[#002f6c] to-[#004b93] hover:from-[#002f6c] hover:to-[#003876] disabled:opacity-50 text-white px-6 py-3 rounded-xl text-xs font-bold shadow-lg border border-amber-400/60 transition cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-amber-300" />
                      <span>Guardando...</span>
                    </>
                  ) : attachments.some((a) => Boolean(summarizingIds[a.id])) ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-amber-300" />
                      <span>Guardando resumen IA...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-amber-300" />
                      <span>{editingId ? 'Guardar Cambios' : 'Guardar Documento'}</span>
                    </>
                  )}
                </button>
              </div>
            </section>
          </div>
        </form>
      )}

      {/* =================================================================== */}
      {/* VISTA 2: MIS ARCHIVOS (COLORES POR ÁREA, ROJO URGENTE, FECHA+HORA)  */}
      {/* =================================================================== */}
      {viewMode === 'files' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm space-y-3">
            {/* Pastillas rápidas + leyenda de colores */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'TODOS', label: `Todos (${counts.all})` },
                    { id: 'URGENTES', label: `Urgentes (${counts.urgent})` },
                    { id: 'NOTA', label: `Notas (${counts.nota})` },
                    { id: 'CARTA', label: `Cartas (${counts.carta})` },
                    { id: 'INFORME', label: `Informes (${counts.informe})` },
                    { id: 'SOLICITUD', label: `Solicitudes (${counts.solicitud})` },
                    { id: 'SIN_ARCHIVO', label: `Sin archivo (${counts.noFile})` },
                  ] as { id: QuickPill; label: string }[]
                ).map((pill) => {
                  const isActive = quickPill === pill.id;
                  const isUrgentPill = pill.id === 'URGENTES';
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setQuickPill(pill.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${
                        isActive
                          ? isUrgentPill
                            ? 'bg-red-600 text-white border-red-700'
                            : 'bg-[#002f6c] text-white border-amber-400'
                          : isUrgentPill && counts.urgent > 0
                          ? 'bg-red-50 text-red-700 border-red-300 hover:bg-red-100'
                          : pill.id === 'SIN_ARCHIVO' && counts.noFile > 0
                          ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => void handleOpenNew()}
                className="flex items-center gap-1.5 bg-[#002f6c] hover:bg-[#003876] text-white px-3.5 py-2 rounded-xl text-xs font-bold border border-amber-400/50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-amber-300" />
                <span>Nuevo</span>
              </button>
            </div>

            {/* 1 selector de área + 1 buscador */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-4">
                <select
                  value={filterArea}
                  onChange={(e) => setFilterArea(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white focus:outline-none focus:ring-2 focus:ring-[#002f6c]"
                >
                  <option value="TODOS">Todas las áreas</option>
                  {uniqueAreas.map((a) => {
                    const th = getAreaColorTheme(a);
                    return (
                      <option key={a} value={a}>
                        {th.label} ({th.shortGroup})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="sm:col-span-8 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar por asunto, CITE, área o nombre de archivo..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#002f6c]"
                />
              </div>
            </div>

            {/* Leyenda compacta de colores de áreas */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[10px] font-bold text-slate-600">
              <span>Colores por área:</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-950 border border-amber-300">
                <span className="w-2 h-2 rounded-full bg-amber-500" /> Gerencia
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-100 text-blue-950 border border-blue-300">
                <span className="w-2 h-2 rounded-full bg-blue-600" /> Distribución / Técnica
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-950 border border-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-600" /> Comercial (ODECO / Medidores)
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-purple-950 border border-purple-300">
                <span className="w-2 h-2 rounded-full bg-purple-600" /> Adm. y Finanzas
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-10 text-center text-slate-500 flex flex-col items-center gap-2">
                <RefreshCw className="w-6 h-6 animate-spin text-[#002f6c]" />
                <p className="text-xs font-bold">Cargando archivos...</p>
              </div>
            ) : filteredDocuments.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <FolderOpen className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-xs font-bold text-slate-600">
                  No hay documentos para mostrar.
                </p>
                <button
                  type="button"
                  onClick={() => void handleOpenNew()}
                  className="inline-flex items-center gap-1.5 bg-[#002f6c] text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-amber-300" />
                  <span>Registrar Documento</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#001e47] text-white text-[11px] font-bold border-b-2 border-amber-400">
                      <th className="p-3 w-32">N° / Fecha y Hora</th>
                      <th className="p-3 w-32">Tipo</th>
                      <th className="p-3 min-w-[260px]">Asunto y Ruta</th>
                      <th className="p-3 min-w-[255px]">Archivo y Resumen IA</th>
                      <th className="p-3 w-48 text-right">Estado y Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredDocuments.map((doc) => {
                      const isUrgent =
                        doc.priority === 'Urgente' || doc.priority === 'Muy Urgente';
                      const rowSenderTheme = getAreaColorTheme(doc.sender_unit);
                      const rowTargetTheme = getAreaColorTheme(doc.target_area);

                      return (
                        <tr
                          key={doc.id}
                          className={`transition align-middle ${
                            isUrgent
                              ? 'bg-red-50/35 hover:bg-red-50/60 border-l-4 border-l-red-600'
                              : 'hover:bg-blue-50/30'
                          }`}
                        >
                          {/* COLUMNA 1: N° + FECHA + HORA */}
                          <td className="p-3 whitespace-nowrap">
                            <span className="font-bold text-[#002f6c] text-xs">
                              #{doc.correlative_number}
                            </span>
                            <p className="text-[11px] text-slate-700 font-semibold mt-0.5">
                              {doc.received_date}
                            </p>
                            <p className="text-[11px] text-[#004b93] font-bold flex items-center gap-1 mt-0.5">
                              <Clock className="w-3 h-3 text-amber-600" />
                              <span>{doc.received_time || '08:30'}</span>
                            </p>
                          </td>

                          {/* COLUMNA 2: TIPO + ALERTA ROJA URGENTE */}
                          <td className="p-3">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${getDocTypeBadge(
                                  doc.doc_type
                                )}`}
                              >
                                {formatFriendlyLabel(doc.doc_type)}
                              </span>

                              {isUrgent && (
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide shadow-sm ${
                                    doc.priority === 'Muy Urgente'
                                      ? 'bg-red-600 text-white border border-red-700'
                                      : 'bg-red-100 text-red-800 border border-red-500'
                                  }`}
                                >
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>{doc.priority.toUpperCase()}</span>
                                </span>
                              )}

                              {doc.cite_number && doc.cite_number !== 'S/N' && (
                                <p className="text-[10px] text-slate-500 font-semibold">
                                  {doc.cite_number}
                                </p>
                              )}
                            </div>
                          </td>

                          {/* COLUMNA 3: ASUNTO + RUTA CON COLORES POR ÁREA */}
                          <td className="p-3 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p
                                className={`font-bold leading-snug ${
                                  isUrgent ? 'text-red-950' : 'text-slate-900'
                                }`}
                              >
                                {formatFriendlyLabel(doc.subject)}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="text-slate-500 font-semibold">De:</span>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-bold ${rowSenderTheme.badgeClass}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${rowSenderTheme.dotClass}`}
                                />
                                {rowSenderTheme.label}
                              </span>
                              <span className="text-amber-600 font-bold">➔</span>
                              <span className="text-slate-500 font-semibold">Para:</span>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-bold ${rowTargetTheme.badgeClass}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${rowTargetTheme.dotClass}`}
                                />
                                {rowTargetTheme.label}
                              </span>
                            </div>
                          </td>

                          {/* COLUMNA 4: ARCHIVO + RESUMEN IA VISIBLE AUTOMÁTICAMENTE */}
                          <td className="p-3 min-w-[290px] max-w-[380px]">
                            {doc.attachments.length > 0 ? (
                              <div className="space-y-2.5">
                                {doc.attachments.map((att) => {
                                  const isSummarizing = Boolean(summarizingIds[att.id]);
                                  const bullets = splitAiSummaryBullets(att.aiSummary);

                                  return (
                                    <div key={att.id} className="space-y-1.5">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => setPreviewFile({ attachment: att, doc })}
                                          className="flex items-center gap-1.5 bg-[#002f6c] hover:bg-[#003876] text-white px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
                                          title={att.name}
                                        >
                                          <Eye className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                          <span>Ver archivo</span>
                                        </button>

                                        <a
                                          href={att.url}
                                          download={att.name}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="p-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700"
                                          title={`Descargar ${att.name}`}
                                        >
                                          <Download className="w-3.5 h-3.5" />
                                        </a>

                                        {/* Solo mostrar botón si aún NO tiene resumen guardado */}
                                        {bullets.length === 0 && (
                                          <button
                                            type="button"
                                            disabled={isSummarizing}
                                            onClick={() =>
                                              handleToggleOrGenerateSummary(doc, att, true)
                                            }
                                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border bg-purple-50 hover:bg-purple-100 text-purple-900 border-purple-300 transition cursor-pointer disabled:opacity-60"
                                            title="Generar y guardar resumen con IA una sola vez"
                                          >
                                            {isSummarizing ? (
                                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                            ) : (
                                              <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                            )}
                                            <span>
                                              {isSummarizing
                                                ? 'Generando resumen...'
                                                : 'Generar Resumen IA'}
                                            </span>
                                          </button>
                                        )}
                                      </div>

                                      {/* Resumen IA siempre visible una vez guardado */}
                                      {bullets.length > 0 && (
                                        <div className="bg-purple-50/75 border border-purple-200 rounded-xl p-2.5 text-[11px] text-slate-800 space-y-1 shadow-xs">
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-900 uppercase">
                                              <Sparkles className="w-3 h-3 text-amber-500" />
                                              <span>Resumen IA</span>
                                            </span>
                                            <button
                                              type="button"
                                              disabled={isSummarizing}
                                              onClick={() =>
                                                handleToggleOrGenerateSummary(doc, att, true)
                                              }
                                              className="text-purple-500 hover:text-purple-800 p-0.5 rounded cursor-pointer disabled:opacity-50"
                                              title="Regenerar resumen IA"
                                            >
                                              <RefreshCw
                                                className={`w-3 h-3 ${
                                                  isSummarizing ? 'animate-spin' : ''
                                                }`}
                                              />
                                            </button>
                                          </div>
                                          <ul className="space-y-1">
                                            {bullets.map((line, idx) => (
                                              <li
                                                key={idx}
                                                className="flex items-start gap-1.5 leading-snug"
                                              >
                                                <span className="text-purple-700 font-bold select-none">
                                                  •
                                                </span>
                                                <span>{line}</span>
                                              </li>
                                            ))}
                                          </ul>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                                <button
                                  type="button"
                                  disabled={attachingDocId === doc.id}
                                  onClick={() => {
                                    rowUploadTargetRef.current = doc;
                                    rowFileInputRef.current?.click();
                                  }}
                                  className="text-[10px] font-bold text-[#004b93] hover:underline cursor-pointer"
                                >
                                  {attachingDocId === doc.id
                                    ? 'Subiendo...'
                                    : '+ Agregar otro archivo'}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={attachingDocId === doc.id}
                                onClick={() => {
                                  rowUploadTargetRef.current = doc;
                                  rowFileInputRef.current?.click();
                                }}
                                className="flex items-center gap-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
                              >
                                {attachingDocId === doc.id ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Upload className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {attachingDocId === doc.id ? 'Subiendo...' : 'Subir archivo'}
                                </span>
                              </button>
                            )}
                          </td>

                          {/* COLUMNA 5: ESTADO Y ACCIONES */}
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <select
                                value={doc.status}
                                onChange={(e) => void handleQuickStatusChange(doc, e.target.value)}
                                className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${getStatusBadge(
                                  doc.status
                                )}`}
                              >
                                {SECRETARIA_STATUS_OPTIONS.map((st) => (
                                  <option key={st} value={st} className="bg-white text-slate-900">
                                    {st}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                onClick={() => openHojaDeRutaPrint(doc)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-100 text-[#002f6c] cursor-pointer"
                                title="Imprimir Hoja de Ruta Documental"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(doc)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 text-amber-800 cursor-pointer"
                                title="Editar"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteDoc(doc)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-red-100 text-red-700 cursor-pointer"
                                title="Eliminar"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VISTA 3: IMPRESIÓN OFICIAL (HOJA DE RUTA DOCUMENTAL O LIBRO)        */}
      {/* =================================================================== */}
      {viewMode === 'print' && (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-3 bg-blue-50 border border-blue-200 p-4 rounded-2xl shadow-sm print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setViewMode('files')}
                className="flex items-center gap-2 bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Volver a Mis Archivos</span>
              </button>

              <div className="flex items-center bg-white rounded-xl border border-blue-200 p-1">
                <button
                  type="button"
                  disabled={!printSlipDoc && documents.length === 0}
                  onClick={() => {
                    if (!printSlipDoc && documents.length > 0) setPrintSlipDoc(documents[0]);
                    setPrintMode('slip');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    printMode === 'slip' ? 'bg-[#002f6c] text-white' : 'text-slate-600'
                  }`}
                >
                  Hoja de Ruta Documental
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode('book')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    printMode === 'book' ? 'bg-[#002f6c] text-white' : 'text-slate-600'
                  }`}
                >
                  Libro General ({filteredDocuments.length})
                </button>
              </div>

              {printMode === 'slip' ? (
                <>
                  {documents.length > 1 && (
                    <select
                      value={printSlipDoc?.id || ''}
                      onChange={(e) => {
                        const found = documents.find((d) => d.id === e.target.value);
                        if (found) setPrintSlipDoc(found);
                      }}
                      className="px-3 py-2 rounded-xl border border-blue-300 bg-white text-xs font-bold text-[#002f6c]"
                    >
                      {documents.map((d) => (
                        <option key={d.id} value={d.id}>
                          #{d.correlative_number} · {formatFriendlyLabel(d.doc_type)} ·{' '}
                          {d.subject.slice(0, 32)}
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    value={gafBlockCount}
                    onChange={(e) => setGafBlockCount(Number(e.target.value) as 5 | 10 | 16)}
                    className="px-2.5 py-2 rounded-xl border border-blue-200 bg-white text-xs font-bold text-slate-700"
                    title="Cantidad de casillas de derivación a imprimir"
                  >
                    <option value={5}>5 casillas (1 pág.)</option>
                    <option value={10}>10 casillas (2 págs.)</option>
                    <option value={16}>16 casillas (GAF-05-01 completo)</option>
                  </select>

                  <input
                    type="text"
                    value={gafResponsible}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setGafResponsible(nextVal);
                      try {
                        localStorage.setItem(localResponsibleKey, nextVal);
                      } catch {
                        // Ignorar errores de almacenamiento local
                      }
                    }}
                    placeholder="Responsable recepción"
                    className="px-2.5 py-2 rounded-xl border border-blue-200 bg-white text-xs font-semibold text-slate-800 w-36"
                    title="Responsable de Recepción en celda H5"
                  />

                  <label className="inline-flex items-center gap-1.5 bg-white border border-blue-200 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prefillFirstPass}
                      onChange={(e) => setPrefillFirstPass(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Prellenar No. 1</span>
                  </label>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowPrintSettings(!showPrintSettings)}
                  className="flex items-center gap-1.5 bg-white border border-blue-300 hover:bg-blue-100 text-[#002f6c] px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <Settings2 className="w-4 h-4" />
                  <span>Encabezados</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {printMode === 'slip' && printSlipDoc && (
                <button
                  type="button"
                  onClick={() =>
                    void downloadHojaDeRutaGafExcel(printSlipDoc, {
                      responsibleName: gafResponsible,
                      prefillPass1: prefillFirstPass,
                    })
                  }
                  className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                  title="Descargar en la plantilla Excel oficial GAF-05-01"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-200" />
                  <span>Descargar Excel GAF-05-01</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-2 bg-[#002f6c] hover:bg-[#003876] text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-lg border border-amber-400/60 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-amber-300" />
                <span>Imprimir Ahora</span>
              </button>
            </div>
          </div>

          {showPrintSettings && printMode === 'book' && (
            <div className="bg-white p-5 rounded-2xl border border-blue-200 shadow-sm space-y-4 print:hidden">
              <h4 className="text-xs font-bold uppercase text-[#002f6c] flex items-center gap-2">
                <Sliders className="w-4 h-4" />
                Personalizar Textos del Libro General
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Título:</label>
                  <input
                    type="text"
                    value={printTitle}
                    onChange={(e) => setPrintTitle(e.target.value)}
                    className="w-full border rounded-lg p-2 font-bold uppercase"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Subtítulo:</label>
                  <input
                    type="text"
                    value={printSubtitle}
                    onChange={(e) => setPrintSubtitle(e.target.value)}
                    className="w-full border rounded-lg p-2 font-bold uppercase"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Firma Izquierda:</label>
                  <input
                    type="text"
                    value={printSignLeft}
                    onChange={(e) => setPrintSignLeft(e.target.value)}
                    className="w-full border rounded-lg p-2 font-bold uppercase"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Firma Derecha:</label>
                  <input
                    type="text"
                    value={printSignRight}
                    onChange={(e) => setPrintSignRight(e.target.value)}
                    className="w-full border rounded-lg p-2 font-bold uppercase"
                  />
                </div>
              </div>
            </div>
          )}

          {/* CONTENEDOR IMPRIMIBLE OFICIAL EN TAHOMA */}
          <div
            className="print-area bg-white text-slate-900 p-6 sm:p-7 rounded-2xl border border-slate-300 shadow-xl max-w-4xl mx-auto print:shadow-none print:border-none print:w-full print:max-w-none print:p-0"
            style={{ fontFamily: TAHOMA_FONT_FAMILY }}
          >
            {printMode === 'slip' && printSlipDoc ? (
              /* ============================================================== */
              /* FORMULARIO OFICIAL APROBADO: GAF-05-01 (Versión 02 · 05/02/25) */
              /* HOJA DE RUTA · CORRESPONDENCIA RECIBIDA - INTERNA              */
              /* ============================================================== */
              (() => {
                const dateFormatted = formatIsoToDdMmYyyy(printSlipDoc.received_date);
                const dateTimeReception = printSlipDoc.received_time
                  ? `${dateFormatted} ${printSlipDoc.received_time}`
                  : dateFormatted;
                const regCode = String(printSlipDoc.correlative_number).padStart(4, '0');
                const senderLabel = formatFriendlyLabel(printSlipDoc.sender_unit);
                const senderFull = printSlipDoc.sender_name
                  ? `${printSlipDoc.sender_name} (${senderLabel})`
                  : senderLabel;
                const targetLabel = formatFriendlyLabel(printSlipDoc.target_area);
                const targetFull = printSlipDoc.target_person
                  ? `${targetLabel} - ${printSlipDoc.target_person}`
                  : targetLabel;
                const citeDisplay =
                  printSlipDoc.cite_number && printSlipDoc.cite_number !== 'S/N'
                    ? printSlipDoc.cite_number
                    : 'S/N';
                const urgentPrefix =
                  printSlipDoc.priority === 'Muy Urgente'
                    ? '[MUY URGENTE] '
                    : printSlipDoc.priority === 'Urgente'
                    ? '[URGENTE] '
                    : '';
                const blocks = Array.from({ length: gafBlockCount }, (_, i) => i + 1);

                return (
                  <div className="text-black space-y-2" style={{ fontFamily: TAHOMA_FONT_FAMILY }}>
                    {/* 1. CABECERA OFICIAL GAF-05-01 (Filas 1 a 3) */}
                    <table className="w-full border-collapse border border-black text-[11px]">
                      <tbody>
                        <tr>
                          <td
                            rowSpan={3}
                            className="border border-black w-[22%] p-2 text-center align-middle"
                          >
                            <img
                              src="/logo_ende_deoruro.png"
                              alt="ENDE DEORURO"
                              className="h-12 w-auto mx-auto object-contain"
                            />
                          </td>
                          <td className="border border-black w-[52%] py-1 px-2 text-center font-bold text-[11px]">
                            FORMULARIO
                          </td>
                          <td className="border border-black w-[11%] py-1 px-2 font-bold text-[10px]">
                            Código:
                          </td>
                          <td className="border border-black w-[15%] py-1 px-2 text-[10px]">
                            GAF-05-01
                          </td>
                        </tr>
                        <tr>
                          <td
                            rowSpan={2}
                            className="border border-black py-1.5 px-3 text-center align-middle"
                          >
                            <div className="font-bold text-[16px] leading-tight tracking-wide">
                              HOJA DE RUTA
                            </div>
                            <div className="font-bold text-[11px] leading-tight mt-0.5">
                              CORRESPONDENCIA RECIBIDA - INTERNA
                            </div>
                          </td>
                          <td className="border border-black py-1 px-2 font-bold text-[10px]">
                            Versión:
                          </td>
                          <td className="border border-black py-1 px-2 text-[10px]">02</td>
                        </tr>
                        <tr>
                          <td className="border border-black py-1 px-2 font-bold text-[10px]">
                            F. Aprob.:
                          </td>
                          <td className="border border-black py-1 px-2 text-[10px]">05/02/2025</td>
                        </tr>
                      </tbody>
                    </table>

                    {/* 2. DATOS DE RECEPCIÓN (Filas 5 a 8 del formulario oficial) */}
                    <table className="w-full border-collapse border border-black text-[11px]">
                      <tbody>
                        <tr className="h-[34px]">
                          <td className="border border-black bg-[#eeece1] w-[16%] px-2 py-1 text-right font-bold">
                            Fecha de Recepción:
                          </td>
                          <td className="border border-black w-[18%] px-2 py-1 text-center font-semibold">
                            {dateTimeReception}
                          </td>
                          <td className="border border-black bg-[#eeece1] w-[16%] px-2 py-1 text-right font-bold">
                            Código de registro:
                          </td>
                          <td className="border border-black w-[13%] px-2 py-1 text-center font-bold">
                            {regCode}
                          </td>
                          <td className="border border-black bg-[#eeece1] w-[17%] px-2 py-1 text-right font-bold leading-tight">
                            Responsable de Recepción:
                          </td>
                          <td className="border border-black w-[20%] px-2 py-1 text-center">
                            {gafResponsible || printSlipDoc.created_by || 'Secretaría'}
                          </td>
                        </tr>

                        <tr className="h-[34px]">
                          <td className="border border-black bg-[#eeece1] px-2 py-1 text-right font-bold leading-tight">
                            Institución o Persona:
                          </td>
                          <td
                            colSpan={3}
                            className="border border-black px-2.5 py-1 font-bold text-[10.5px]"
                          >
                            {senderFull}
                          </td>
                          <td className="border border-black bg-[#eeece1] px-2 py-1 text-right font-bold">
                            Cite:
                          </td>
                          <td className="border border-black px-2 py-1 text-center font-semibold">
                            {citeDisplay}
                          </td>
                        </tr>

                        <tr className="h-[34px]">
                          <td className="border border-black bg-[#eeece1] px-2 py-1 text-right font-bold">
                            Referencia:
                          </td>
                          <td colSpan={5} className="border border-black px-2.5 py-1">
                            {urgentPrefix && (
                              <span className="font-bold text-red-700 mr-1">{urgentPrefix}</span>
                            )}
                            <span className="font-bold">
                              {formatFriendlyLabel(printSlipDoc.doc_type).toUpperCase()}:
                            </span>{' '}
                            <span>{printSlipDoc.subject}</span>
                          </td>
                        </tr>

                        <tr className="h-[34px]">
                          <td className="border border-black bg-[#eeece1] px-2 py-1 text-right font-bold leading-tight">
                            Fecha del documento:
                          </td>
                          <td className="border border-black px-2 py-1 text-center">
                            {dateFormatted}
                          </td>
                          <td className="border border-black bg-[#eeece1] px-2 py-1 text-right font-bold">
                            Adjuntos:
                          </td>
                          <td colSpan={3} className="border border-black px-2.5 py-1 font-bold">
                            {printSlipDoc.folios || '1'}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    {/* 3. TABLA DE DERIVACIONES (Fila 10 en adelante del formulario oficial) */}
                    <table className="w-full border-collapse border border-black text-[10.5px]">
                      <thead>
                        <tr className="bg-[#d9d9d9] font-bold text-center h-[24px]">
                          <th className="border border-black w-[5%] px-1">No.</th>
                          <th colSpan={2} className="border border-black w-[45%] px-2">
                            ACCIÓN/ COMENTARIOS/ DETALLE DE DOCUMENTOS
                          </th>
                          <th className="border border-black w-[25%] px-2">ENTREGADO POR:</th>
                          <th className="border border-black w-[25%] px-2">RECIBIDO POR:</th>
                        </tr>
                      </thead>
                      <tbody>
                        {blocks.map((num) => {
                          const isFirst = num === 1 && prefillFirstPass;
                          return (
                            <React.Fragment key={num}>
                              <tr className="h-[26px]">
                                <td
                                  rowSpan={3}
                                  className="border border-black text-center align-middle font-bold text-[11px]"
                                >
                                  {num}
                                </td>
                                <td className="border border-black w-[13%] px-2 text-right font-normal">
                                  Derivado a:
                                </td>
                                <td className="border border-black w-[32%] px-2 font-bold text-[#001e47]">
                                  {isFirst ? targetFull : ''}
                                </td>
                                <td
                                  rowSpan={2}
                                  className="border border-black px-2 pt-1 text-center align-top text-[10px]"
                                >
                                  Firma y sello (nombre y cargo):
                                </td>
                                <td
                                  rowSpan={2}
                                  className="border border-black px-2 pt-1 text-center align-top text-[10px]"
                                >
                                  Firma y sello (nombre y cargo):
                                </td>
                              </tr>
                              <tr className="h-[68px]">
                                <td
                                  rowSpan={2}
                                  colSpan={2}
                                  className="border border-black p-2 align-top text-[10px]"
                                >
                                  {isFirst && printSlipDoc.observations
                                    ? printSlipDoc.observations
                                    : ''}
                                </td>
                              </tr>
                              <tr className="h-[24px]">
                                <td className="border border-black px-2 text-left text-[10px]">
                                  Fecha: {isFirst ? dateFormatted : ''}
                                </td>
                                <td className="border border-black px-2 text-left text-[10px]">
                                  Fecha:
                                </td>
                              </tr>
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>

                    <div className="text-right text-[10px] text-slate-600 pt-0.5">Página 1</div>
                  </div>
                );
              })()
            ) : (
              /* ============================================================== */
              /* MODO LIBRO CORRELATIVO GENERAL                                 */
              /* ============================================================== */
              <div>
                <div className="flex justify-between items-start border-b-2 border-[#001e47] pb-4 mb-5">
                  <div className="flex items-center gap-4">
                    <img
                      src="/logo-ende.png"
                      alt="ENDE DEORURO"
                      className="h-12 w-auto object-contain"
                    />
                    <div>
                      <h2 className="text-base sm:text-lg font-bold uppercase text-[#001e47] tracking-tight">
                        {printTitle}
                      </h2>
                      <p className="text-xs font-bold text-[#004b93] uppercase tracking-wide">
                        {printSubtitle}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="inline-block bg-[#002f6c] text-white font-bold text-xs px-3 py-1.5 rounded uppercase border border-amber-400">
                      LIBRO CORRELATIVO
                    </span>
                    <p className="text-[10px] text-slate-500 font-bold mt-1">
                      EMISIÓN:{' '}
                      {new Date().toLocaleDateString('es-BO', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto mb-8">
                  <table className="w-full border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-[#001e47] text-white font-bold uppercase text-left">
                        <th className="p-2 text-center w-12 border border-slate-900">NRO</th>
                        <th className="p-2 text-center w-24 border border-slate-900">
                          FECHA / HORA
                        </th>
                        <th className="p-2 w-28 border border-slate-900">TIPO / CITE</th>
                        <th className="p-2 w-40 border border-slate-900">PROCEDENCIA</th>
                        <th className="p-2 w-40 border border-slate-900">ÁREA DESTINO</th>
                        <th className="p-2 border border-slate-900">REFERENCIA / ASUNTO</th>
                        <th className="p-2 w-36 border border-slate-900 text-center">
                          FIRMA / SELLO
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-300 border border-slate-300 font-semibold">
                      {filteredDocuments.map((d) => (
                        <tr key={d.id}>
                          <td className="p-2 text-center font-bold border-r border-slate-300">
                            {d.correlative_number}
                          </td>
                          <td className="p-2 text-center border-r border-slate-300">
                            <div>{d.received_date}</div>
                            <div className="text-[10px] text-slate-600">{d.received_time}</div>
                          </td>
                          <td className="p-2 border-r border-slate-300">
                            <div className="font-bold">{formatFriendlyLabel(d.doc_type)}</div>
                            <div className="text-[10px]">{d.cite_number}</div>
                            {d.priority !== 'Normal' && (
                              <div className="text-[9px] font-bold text-red-700 uppercase">
                                {d.priority}
                              </div>
                            )}
                          </td>
                          <td className="p-2 text-[10px] border-r border-slate-300">
                            {formatFriendlyLabel(d.sender_unit)}
                          </td>
                          <td className="p-2 text-[10px] font-bold border-r border-slate-300">
                            {formatFriendlyLabel(d.target_area)}
                          </td>
                          <td className="p-2 uppercase text-[10px] border-r border-slate-300">
                            {d.subject}
                          </td>
                          <td className="p-4 border-r border-slate-300 min-h-[3rem]">&nbsp;</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-2 gap-12 pt-10 text-center text-xs sm:text-sm">
                  <div>
                    <div className="border-b-2 border-slate-400 w-3/4 mx-auto mb-2"></div>
                    <p className="font-bold text-slate-900 uppercase">{printSignLeft}</p>
                    <p className="text-xs text-slate-600 font-bold uppercase">ENDE DEORURO S.A.</p>
                  </div>
                  <div>
                    <div className="border-b-2 border-slate-400 w-3/4 mx-auto mb-2"></div>
                    <p className="font-bold text-slate-900 uppercase">{printSignRight}</p>
                    <p className="text-xs text-slate-600 font-bold uppercase">ENDE DEORURO S.A.</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL DISCRETO NUBE / DEMO                                          */}
      {/* =================================================================== */}
      {showCloudModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="bg-[#001e47] text-white px-5 py-3.5 flex items-center justify-between border-b-2 border-amber-400">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-amber-300" />
                <h3 className="text-xs font-bold uppercase">Conexión con la Nube y Ejemplos</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCloudModal(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700">
              <p>
                {!dbReady
                  ? 'Los archivos que subas ya se guardan en la nube, y los registros están respaldados en esta computadora hasta activar la tabla compartida en Supabase.'
                  : `Hay ${localPendingCount} registro(s) guardados localmente listos para subir a Supabase.`}
              </p>

              <div className="space-y-2">
                {!dbReady && (
                  <>
                    <button
                      type="button"
                      onClick={handleLoadDemoExamples}
                      className="w-full flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-[#002f6c] py-2.5 px-4 rounded-xl font-bold cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-amber-600" />
                      <span>Cargar 3 ejemplos de demostración</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopySql}
                      className="w-full flex items-center justify-center gap-2 bg-[#002f6c] hover:bg-[#003876] text-white py-2.5 px-4 rounded-xl font-bold cursor-pointer"
                    >
                      <Copy className="w-4 h-4 text-amber-300" />
                      <span>Copiar SQL de activación para Supabase</span>
                    </button>
                  </>
                )}

                {dbReady && localPendingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleSyncLocalToSupabase()}
                    disabled={syncing}
                    className="w-full flex items-center justify-center gap-2 bg-[#002f6c] hover:bg-[#003876] text-white py-2.5 px-4 rounded-xl font-bold cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 text-amber-300 ${syncing ? 'animate-spin' : ''}`} />
                    <span>{syncing ? 'Sincronizando...' : 'Subir registros locales a Supabase'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL VISOR DE ARCHIVOS                                             */}
      {/* =================================================================== */}
      {previewFile && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-[#001e47] text-white px-5 py-3.5 flex items-center justify-between gap-3 border-b-2 border-amber-400">
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{previewFile.attachment.name}</p>
                <p className="text-[11px] text-blue-200 truncate">
                  #{previewFile.doc.correlative_number} ·{' '}
                  {formatFriendlyLabel(previewFile.doc.doc_type)} ·{' '}
                  {formatFriendlyLabel(previewFile.doc.target_area)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={Boolean(summarizingIds[previewFile.attachment.id])}
                  onClick={() =>
                    void summarizeExistingDocAttachment(
                      previewFile.doc,
                      previewFile.attachment,
                      { silentError: false }
                    )
                  }
                  className="flex items-center gap-1.5 bg-purple-600 hover:bg-purple-500 text-white px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {summarizingIds[previewFile.attachment.id] ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  )}
                  <span>
                    {summarizingIds[previewFile.attachment.id]
                      ? 'Resumiendo...'
                      : previewFile.attachment.aiSummary
                      ? 'Actualizar Resumen IA'
                      : 'Generar Resumen IA'}
                  </span>
                </button>
                <a
                  href={previewFile.attachment.url}
                  download={previewFile.attachment.name}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 bg-amber-400 hover:bg-amber-300 text-[#001e47] px-3 py-1.5 rounded-xl text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {splitAiSummaryBullets(previewFile.attachment.aiSummary).length > 0 && (
              <div className="bg-purple-50 border-b border-purple-200 px-5 py-2.5 text-xs text-slate-800 space-y-1">
                <span className="font-bold text-purple-900 inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Resumen IA:
                </span>
                <ul className="space-y-0.5">
                  {splitAiSummaryBullets(previewFile.attachment.aiSummary).map((line, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="text-purple-700 font-bold">•</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex-1 bg-slate-100 overflow-auto p-4 flex items-center justify-center min-h-[420px]">
              {(() => {
                const kind = getFileKind(
                  previewFile.attachment.mimeType,
                  previewFile.attachment.name
                );
                if (kind === 'pdf') {
                  return (
                    <iframe
                      src={previewFile.attachment.url}
                      title={previewFile.attachment.name}
                      className="w-full h-[72vh] rounded-xl border border-slate-300 bg-white"
                    />
                  );
                }
                if (kind === 'image') {
                  return (
                    <img
                      src={previewFile.attachment.url}
                      alt={previewFile.attachment.name}
                      className="max-w-full max-h-[72vh] object-contain rounded-xl shadow-md bg-white"
                    />
                  );
                }
                return (
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-md space-y-3 shadow-sm">
                    <FileIcon className="w-12 h-12 text-[#002f6c] mx-auto" />
                    <h4 className="text-sm font-bold text-slate-900">
                      {previewFile.attachment.name}
                    </h4>
                    <p className="text-xs text-slate-600">
                      Archivo ({formatFileSize(previewFile.attachment.sizeBytes)}). Haz clic en
                      Descargar para abrirlo.
                    </p>
                    <a
                      href={previewFile.attachment.url}
                      download={previewFile.attachment.name}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 bg-[#002f6c] text-white px-5 py-2.5 rounded-xl text-xs font-bold"
                    >
                      <Download className="w-4 h-4 text-amber-300" />
                      <span>Descargar Archivo</span>
                    </a>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
