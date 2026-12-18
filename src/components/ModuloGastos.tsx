'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Calculator,
  FileSpreadsheet,
  Plus,
  Search,
  Edit2,
  Trash2,
  Copy,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Layers,
  Settings2,
  Download,
  RefreshCw,
  Printer,
  Calendar,
  TrendingUp,
  FolderKanban,
  X,
  Check,
  Sparkles,
  BarChart3,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import Swal from 'sweetalert2';
import {
  getInitialGastosData,
  loadGastosWorkspaceById,
  saveGastosWorkspace,
  deleteGastosWorkspaceVersion,
} from '@/app/actions/gastos';
import {
  GASTOS_MACRO_AREAS,
  GASTOS_MONTHS,
  GASTOS_TAHOMA_FONT,
  GastosAccountPartida,
  GastosBudgetItem,
  GastosComputedItem,
  GastosConsolidatedRow,
  GastosCostCenter,
  GastosItemStatus,
  GastosMacroArea,
  GastosMonthKey,
  GastosMonthlySchedule,
  GastosOrgUnit,
  GastosWorkspace,
  GastosWorkspaceSummaryMeta,
  assignSingleMonth,
  buildConsolidatedCorporacionMatrix,
  computeBudgetItem,
  createDefaultGastosWorkspace,
  distributeEqually12Months,
  distributeQuarterly,
  emptyMonthlySchedule,
  formatBs,
  resolveCostCenter,
  round2,
} from '@/lib/gastosTypes';
import {
  downloadAreaUnitExcel,
  downloadCorporacionConsolidatedExcel,
} from '@/lib/gastosExcel';
import GastosEstadisticasView from '@/components/GastosEstadisticasView';

const LOCAL_BACKUP_KEY = 'ende_deoruro_gastos_ws_clean_v1';

type ActiveTab = 'items' | 'corporacion' | 'estadisticas' | 'unidades' | 'catalogos';

const GRUPO_NAMES_MAP: Record<string, string> = {
  '52': 'CONTRATACION DE SERVICIOS',
  '54': 'MATERIALES, REPUESTOS, COMBUSTIBLES Y LUBRICANTES',
  '55': 'OTROS GASTOS ASOCIADOS AL PERSONAL',
  '57': 'SERVICIOS GENERALES',
  '59': 'TRIBUTOS Y APORTES',
  '61': 'OTROS GASTOS - AJUSTES',
};

interface ModuloGastosProps {
  homeSignal?: number;
}

export default function ModuloGastos({ homeSignal = 0 }: ModuloGastosProps) {
  const [workspace, setWorkspace] = useState<GastosWorkspace>(() =>
    createDefaultGastosWorkspace()
  );
  const [versions, setVersions] = useState<GastosWorkspaceSummaryMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(true);

  const [activeTab, setActiveTab] = useState<ActiveTab>('items');
  const [editingVersionHeader, setEditingVersionHeader] = useState(false);

  // Filas con editor de 12 meses desplegado en línea en la tabla principal
  const [expandedMonthRows, setExpandedMonthRows] = useState<Record<string, boolean>>({});

  // Filtros en Pestaña 1 (Planilla por Área)
  const [filterMacro, setFilterMacro] = useState<GastosMacroArea | 'ALL'>('ALL');
  const [filterUnit, setFilterUnit] = useState<string>('ALL');
  const [filterCuenta, setFilterCuenta] = useState<string>('ALL');
  const [onlyAlerts, setOnlyAlerts] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Filtros en Pestaña 2 (Consolidado Corporación)
  const [consolSystemFilter, setConsolSystemFilter] = useState<string>('ALL');
  const [consolSearch, setConsolSearch] = useState('');

  // Modal de creación / edición completa de ítem presupuestario
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [formMacroArea, setFormMacroArea] = useState<GastosMacroArea>('ADM');
  const [formUnitCode, setFormUnitCode] = useState<string>('TI');
  const [formSistema, setFormSistema] = useState<string>('SISTEMA ORURO URBANO');
  const [formCnt, setFormCnt] = useState<string>('33400');
  const [formSolicitante, setFormSolicitante] = useState<string>('');
  const [formProceso, setFormProceso] = useState<GastosBudgetItem['proceso']>('NUEVO');
  const [formDescripcion, setFormDescripcion] = useState<string>('');
  const [formItem, setFormItem] = useState<string>('');
  const [formCantidad, setFormCantidad] = useState<string>('1');
  const [formPrecio, setFormPrecio] = useState<string>('0');
  const [formMeses, setFormMeses] = useState<GastosMonthlySchedule>(emptyMonthlySchedule);
  const [formSingleMonth, setFormSingleMonth] = useState<GastosMonthKey>('mar');
  const [formMontoEjecutado, setFormMontoEjecutado] = useState<string>('0');
  const [formOrdenCompra, setFormOrdenCompra] = useState<string>('');
  const [formJustificacion, setFormJustificacion] = useState<string>('');
  const [formStatus, setFormStatus] = useState<GastosItemStatus>('Validado');

  // Formulario rápido para agregar Nueva Unidad en Pestaña 4 (Unidades y Topes)
  const [newUnitCode, setNewUnitCode] = useState('');
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitMacro, setNewUnitMacro] = useState<GastosMacroArea>('ADM');
  const [newUnitSistema, setNewUnitSistema] = useState('SISTEMA ORURO URBANO');
  const [newUnitTope, setNewUnitTope] = useState('');

  // Formularios rápidos para agregar nuevo Centro CCO o nueva Partida en Pestaña 5
  const [newCenterSistema, setNewCenterSistema] = useState('');
  const [newCenterArea, setNewCenterArea] = useState<GastosMacroArea>('OP');
  const [newCenterCco, setNewCenterCco] = useState('');
  const [newCenterNombre, setNewCenterNombre] = useState('');

  const [newPartidaCnt, setNewPartidaCnt] = useState('');
  const [newPartidaCuenta, setNewPartidaCuenta] = useState('');
  const [newPartidaGrp, setNewPartidaGrp] = useState('54');
  const [newPartidaGrupo, setNewPartidaGrupo] = useState(
    'MATERIALES, REPUESTOS, COMBUSTIBLES Y LUBRICANTES'
  );

  useEffect(() => {
    void initializeData();
  }, []);

  useEffect(() => {
    if (homeSignal > 0) {
      setActiveTab('items');
      setShowItemModal(false);
      setFilterMacro('ALL');
      setFilterUnit('ALL');
      setFilterCuenta('ALL');
      setOnlyAlerts(false);
      setSearchTerm('');
    }
  }, [homeSignal]);

  const initializeData = async () => {
    setLoading(true);
    try {
      let preferredId: string | undefined;
      try {
        localStorage.removeItem('ende_deoruro_gastos_ws_backup_v1');
        const savedBackup = localStorage.getItem(LOCAL_BACKUP_KEY);
        if (savedBackup) {
          const parsed = JSON.parse(savedBackup) as Partial<GastosWorkspace>;
          if (parsed?.id) preferredId = parsed.id;
        }
      } catch {
        // Ignorar error de lectura local
      }

      const res = await getInitialGastosData(preferredId);
      setWorkspace(res.workspace);
      setVersions(res.versions);
      setCloudSynced(res.cloudSynced);
      try {
        localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(res.workspace));
      } catch {
        // Ignorar almacenamiento lleno
      }
    } catch {
      try {
        const raw = localStorage.getItem(LOCAL_BACKUP_KEY);
        if (raw) {
          setWorkspace(JSON.parse(raw) as GastosWorkspace);
        }
      } catch {
        // Mantener default
      }
      setCloudSynced(false);
    } finally {
      setLoading(false);
    }
  };

  const persistWorkspaceUpdate = async (nextWs: GastosWorkspace) => {
    setWorkspace(nextWs);
    try {
      localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(nextWs));
    } catch {
      // Ignorar cuota local
    }

    setSaving(true);
    try {
      const res = await saveGastosWorkspace(nextWs);
      setSaving(false);
      setCloudSynced(res.cloudSynced);
      if (res.versions.length > 0) {
        setVersions(res.versions);
      }
    } catch {
      setSaving(false);
      setCloudSynced(false);
    }
  };

  // =========================================================================
  // EDICIÓN DIRECTA EN LÍNEA DE CUALQUIER CAMPO DE UN GASTO / ÍTEM
  // =========================================================================
  const updateItemInline = async (
    itemId: string,
    updater: (prev: GastosBudgetItem) => GastosBudgetItem
  ) => {
    const nextItems = workspace.items.map((it) =>
      it.id === itemId ? { ...updater(it), updatedAt: new Date().toISOString() } : it
    );
    await persistWorkspaceUpdate({
      ...workspace,
      items: nextItems,
    });
  };

  const handleInlineQtyOrPriceChange = async (
    it: GastosComputedItem,
    nextQty: number,
    nextPrice: number
  ) => {
    const safeQty = Math.max(0, round2(nextQty));
    const safePrice = Math.max(0, round2(nextPrice));
    const newTotal = round2(safeQty * safePrice);
    const oldMonthSum = it.totalProgramadoAnual;

    await updateItemInline(it.id, (prev) => {
      let updatedMeses = { ...prev.meses };
      // Si los meses antes cuadraban o estaban vacíos, reescalar automáticamente los meses para mantener el cuadre
      if (oldMonthSum <= 0 && newTotal > 0) {
        updatedMeses = distributeEqually12Months(newTotal);
      } else if (it.isCuadrado && oldMonthSum > 0) {
        const activeKeys = GASTOS_MONTHS.map((m) => m.key).filter(
          (k) => (Number(prev.meses[k]) || 0) > 0
        );
        if (activeKeys.length === 1) {
          updatedMeses = assignSingleMonth(newTotal, activeKeys[0]);
        } else if (activeKeys.length > 1) {
          const factor = newTotal / oldMonthSum;
          let acc = 0;
          activeKeys.forEach((k, idx) => {
            if (idx < activeKeys.length - 1) {
              updatedMeses[k] = round2((Number(prev.meses[k]) || 0) * factor);
              acc = round2(acc + updatedMeses[k]);
            } else {
              updatedMeses[k] = round2(Math.max(0, newTotal - acc));
            }
          });
        }
      }

      return {
        ...prev,
        cantidad: safeQty,
        precioUnitario: safePrice,
        meses: updatedMeses,
      };
    });
  };

  // =========================================================================
  // EDICIÓN DIRECTA EN PESTAÑA "2. CONSOLIDADO CORPORACIÓN" (SINCRONIZADA)
  // =========================================================================
  const syncQtyPriceToMonths = (
    prev: GastosBudgetItem,
    nextMeses: GastosMonthlySchedule
  ): GastosBudgetItem => {
    const newAnnual = round2(
      GASTOS_MONTHS.reduce((acc, m) => acc + (Number(nextMeses[m.key]) || 0), 0)
    );
    let nextQty = prev.cantidad > 0 ? prev.cantidad : 1;
    let nextPrice = round2(newAnnual / nextQty);
    if (Math.abs(round2(nextQty * nextPrice) - newAnnual) > 0.02) {
      nextQty = 1;
      nextPrice = newAnnual;
    }
    return {
      ...prev,
      cantidad: nextQty,
      precioUnitario: nextPrice,
      meses: nextMeses,
      updatedAt: new Date().toISOString(),
    };
  };

  const getMatchingItemIdsForConsolRow = (row: GastosConsolidatedRow): Set<string> => {
    return new Set(
      computedItems
        .filter((it) => it.cco === row.cco && it.grp === row.grp && it.cnt === row.cnt)
        .map((it) => it.id)
    );
  };

  const handleConsolidatedMonthEdit = async (
    row: GastosConsolidatedRow,
    monthKey: GastosMonthKey,
    nextNet87Val: number
  ) => {
    const cleanNet = round2(Math.max(0, nextNet87Val));
    const targetRaw =
      workspace.taxMode === 'NETO_87_A_100' ? cleanNet : round2(cleanNet / 0.87);

    const matchIds = getMatchingItemIdsForConsolRow(row);
    const matchingList = workspace.items.filter((it) => matchIds.has(it.id));
    if (matchingList.length === 0) return;

    const currentRawSum = round2(
      matchingList.reduce((acc, it) => acc + (Number(it.meses[monthKey]) || 0), 0)
    );

    const updatedMap = new Map<string, GastosBudgetItem>();
    if (matchingList.length === 1 || currentRawSum <= 0) {
      matchingList.forEach((it, idx) => {
        const nextValForIt = idx === 0 ? targetRaw : 0;
        const nextMeses = { ...it.meses, [monthKey]: nextValForIt };
        updatedMap.set(it.id, syncQtyPriceToMonths(it, nextMeses));
      });
    } else {
      const factor = targetRaw / currentRawSum;
      let acc = 0;
      matchingList.forEach((it, idx) => {
        const nextValForIt =
          idx < matchingList.length - 1
            ? round2((Number(it.meses[monthKey]) || 0) * factor)
            : round2(Math.max(0, targetRaw - acc));
        acc = round2(acc + nextValForIt);
        const nextMeses = { ...it.meses, [monthKey]: nextValForIt };
        updatedMap.set(it.id, syncQtyPriceToMonths(it, nextMeses));
      });
    }

    await persistWorkspaceUpdate({
      ...workspace,
      items: workspace.items.map((it) => updatedMap.get(it.id) || it),
    });
  };

  const handleConsolidatedTotalEdit = async (
    row: GastosConsolidatedRow,
    targetNet87Annual: number
  ) => {
    const cleanNetAnnual = round2(Math.max(0, targetNet87Annual));
    const targetRawAnnual =
      workspace.taxMode === 'NETO_87_A_100'
        ? cleanNetAnnual
        : round2(cleanNetAnnual / 0.87);

    const matchIds = getMatchingItemIdsForConsolRow(row);
    const matchingList = workspace.items.filter((it) => matchIds.has(it.id));
    if (matchingList.length === 0) return;

    const currentRawAnnual = round2(
      matchingList.reduce(
        (acc, it) =>
          acc + GASTOS_MONTHS.reduce((s, m) => s + (Number(it.meses[m.key]) || 0), 0),
        0
      )
    );

    const updatedMap = new Map<string, GastosBudgetItem>();
    if (currentRawAnnual <= 0) {
      // Distribuir equitativamente en 12 meses en el primer ítem de la fila
      matchingList.forEach((it, idx) => {
        const nextMeses =
          idx === 0 ? distributeEqually12Months(targetRawAnnual) : emptyMonthlySchedule();
        updatedMap.set(it.id, syncQtyPriceToMonths(it, nextMeses));
      });
    } else {
      const factor = targetRawAnnual / currentRawAnnual;
      let globalAcc = 0;
      const flatCells: { itemId: string; monthKey: GastosMonthKey; oldVal: number }[] = [];
      matchingList.forEach((it) => {
        GASTOS_MONTHS.forEach((m) => {
          const v = Number(it.meses[m.key]) || 0;
          if (v > 0) flatCells.push({ itemId: it.id, monthKey: m.key, oldVal: v });
        });
      });

      const nextMesesByItem = new Map<string, GastosMonthlySchedule>();
      matchingList.forEach((it) => nextMesesByItem.set(it.id, emptyMonthlySchedule()));

      flatCells.forEach((cell, idx) => {
        const scaled =
          idx < flatCells.length - 1
            ? round2(cell.oldVal * factor)
            : round2(Math.max(0, targetRawAnnual - globalAcc));
        globalAcc = round2(globalAcc + scaled);
        const sched = nextMesesByItem.get(cell.itemId)!;
        sched[cell.monthKey] = scaled;
      });

      matchingList.forEach((it) => {
        updatedMap.set(it.id, syncQtyPriceToMonths(it, nextMesesByItem.get(it.id)!));
      });
    }

    await persistWorkspaceUpdate({
      ...workspace,
      items: workspace.items.map((it) => updatedMap.get(it.id) || it),
    });
  };

  const handleConsolidatedCenterEdit = async (
    row: GastosConsolidatedRow,
    changes: { cco?: string; centroNombre?: string }
  ) => {
    const exactIdx = workspace.centros.findIndex(
      (c) =>
        c.macroArea === row.macroArea &&
        c.sistema.trim().toUpperCase() === row.sistema.trim().toUpperCase()
    );

    let nextCentros: GastosCostCenter[];
    if (exactIdx >= 0) {
      nextCentros = workspace.centros.map((c, idx) =>
        idx === exactIdx
          ? {
              ...c,
              ...(changes.cco ? { cco: changes.cco } : {}),
              ...(changes.centroNombre ? { centroNombre: changes.centroNombre } : {}),
            }
          : c
      );
    } else {
      nextCentros = [
        ...workspace.centros,
        {
          id: `cc-${Date.now()}`,
          sistema: row.sistema,
          macroArea: row.macroArea,
          cco: changes.cco || row.cco,
          centroNombre: changes.centroNombre || row.centroNombre,
        },
      ];
    }

    await persistWorkspaceUpdate({
      ...workspace,
      centros: nextCentros,
    });
  };

  const handleConsolidatedPartidaChange = async (
    row: GastosConsolidatedRow,
    nextCnt: string
  ) => {
    if (!nextCnt || nextCnt === row.cnt) return;
    const matchIds = getMatchingItemIdsForConsolRow(row);
    await persistWorkspaceUpdate({
      ...workspace,
      items: workspace.items.map((it) =>
        matchIds.has(it.id)
          ? { ...it, cnt: nextCnt, updatedAt: new Date().toISOString() }
          : it
      ),
    });
  };

  const handleAddDirectConsolidatedRow = async () => {
    const chosenSys =
      consolSystemFilter !== 'ALL'
        ? consolSystemFilter
        : workspace.centros[0]?.sistema || 'SISTEMA ORURO URBANO';
    const centerForSys =
      workspace.centros.find((c) => c.sistema === chosenSys) || workspace.centros[0];
    const macro: GastosMacroArea = centerForSys?.macroArea || 'OP';
    const unitForMacro =
      workspace.unidades.find((u) => u.macroArea === macro) || workspace.unidades[0];

    // Elegir una partida que aún no esté en ese CCO para que aparezca de inmediato como nueva fila editable
    const usedCnts = new Set(
      consolidatedMatrix
        .filter((r) => r.sistema === chosenSys && r.macroArea === macro)
        .map((r) => r.cnt)
    );
    const chosenPartida =
      workspace.partidas.find((p) => p.areas.includes(macro) && !usedCnts.has(p.cnt)) ||
      workspace.partidas.find((p) => !usedCnts.has(p.cnt)) ||
      workspace.partidas[0];

    const newItem: GastosBudgetItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      macroArea: macro,
      sistema: chosenSys,
      unitCode: unitForMacro?.code || 'SAF',
      cnt: chosenPartida.cnt,
      solicitante: unitForMacro?.name.toUpperCase() || 'PRESUPUESTOS',
      proceso: 'NUEVO',
      descripcion: `${chosenPartida.cuenta} - ${chosenSys}`,
      item: chosenPartida.cuenta,
      cantidad: 1,
      precioUnitario: 12000,
      meses: distributeEqually12Months(12000),
      montoEjecutado: 0,
      justificacion: 'Partida agregada directamente desde Consolidado Corporación.',
      status: 'Validado',
      updatedAt: new Date().toISOString(),
    };

    await persistWorkspaceUpdate({
      ...workspace,
      items: [newItem, ...workspace.items],
    });
  };

  const handleDeleteConsolidatedRow = async (row: GastosConsolidatedRow) => {
    const matchIds = getMatchingItemIdsForConsolRow(row);
    const confirm = await Swal.fire({
      icon: 'warning',
      title: '¿Eliminar esta fila del Consolidado?',
      text: `${row.cco} · ${row.cuentaNombre} (Bs. ${formatBs(row.totalBruto100)})`,
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Eliminar fila',
      cancelButtonText: 'Cancelar',
    });
    if (!confirm.isConfirmed) return;

    await persistWorkspaceUpdate({
      ...workspace,
      items: workspace.items.filter((it) => !matchIds.has(it.id)),
    });
  };

  // =========================================================================
  // MOTOR DE CÁLCULO REACTIVO EN TIEMPO REAL
  // =========================================================================
  const computedItems = useMemo<GastosComputedItem[]>(
    () => workspace.items.map((it) => computeBudgetItem(it, workspace)),
    [workspace]
  );

  const consolidatedMatrix = useMemo(
    () => buildConsolidatedCorporacionMatrix(computedItems),
    [computedItems]
  );

  const unitSummaries = useMemo(() => {
    return workspace.unidades.map((u) => {
      const uItems = computedItems.filter((it) => it.unitCode === u.code);
      const totalNeto87 = round2(uItems.reduce((a, b) => a + b.totalNeto87, 0));
      const totalBruto100 = round2(uItems.reduce((a, b) => a + b.totalBruto100, 0));
      const tope = Number(workspace.topesPorUnidad[u.code] || 0);
      const comparedAmount =
        workspace.taxMode === 'NETO_87_A_100' ? totalNeto87 : totalBruto100;
      const exceedsTope = tope > 0 && comparedAmount > tope + 0.05;
      const pctTope = tope > 0 ? Math.min(999, Math.round((comparedAmount / tope) * 100)) : 0;

      return {
        unit: u,
        itemsCount: uItems.length,
        totalNeto87,
        totalBruto100,
        tope,
        exceedsTope,
        pctTope,
      };
    });
  }, [workspace.unidades, workspace.topesPorUnidad, workspace.taxMode, computedItems]);

  const globalStats = useMemo(() => {
    const totalNeto87 = round2(computedItems.reduce((a, b) => a + b.totalNeto87, 0));
    const totalBruto100 = round2(computedItems.reduce((a, b) => a + b.totalBruto100, 0));
    const admNeto = round2(
      computedItems.filter((i) => i.macroArea === 'ADM').reduce((a, b) => a + b.totalNeto87, 0)
    );
    const comNeto = round2(
      computedItems.filter((i) => i.macroArea === 'COM').reduce((a, b) => a + b.totalNeto87, 0)
    );
    const opNeto = round2(
      computedItems.filter((i) => i.macroArea === 'OP').reduce((a, b) => a + b.totalNeto87, 0)
    );
    const unalignedCount = computedItems.filter((i) => !i.isCuadrado).length;
    const exceededUnitsCount = unitSummaries.filter((u) => u.exceedsTope).length;
    const activeUnitsCount = unitSummaries.filter((u) => u.itemsCount > 0).length;
    const totalEjecutadoBruto100 = round2(
      computedItems.reduce((a, b) => a + b.ejecutadoBruto100, 0)
    );
    const pctEjecucionGlobal =
      totalBruto100 > 0 ? round2((totalEjecutadoBruto100 / totalBruto100) * 100) : 0;

    return {
      totalNeto87,
      totalBruto100,
      totalEjecutadoBruto100,
      pctEjecucionGlobal,
      admNeto,
      comNeto,
      opNeto,
      unalignedCount,
      exceededUnitsCount,
      activeUnitsCount,
    };
  }, [computedItems, unitSummaries]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return computedItems.filter((it) => {
      if (filterMacro !== 'ALL' && it.macroArea !== filterMacro) return false;
      if (filterUnit !== 'ALL' && it.unitCode !== filterUnit) return false;
      if (filterCuenta !== 'ALL' && it.cnt !== filterCuenta) return false;
      if (onlyAlerts) {
        const unitEx = unitSummaries.find((u) => u.unit.code === it.unitCode)?.exceedsTope;
        if (it.isCuadrado && !unitEx) return false;
      }
      if (q) {
        const hay = [
          it.codigoCorporacion,
          it.cco,
          it.sistema,
          it.unitCode,
          it.unitName,
          it.cnt,
          it.cuentaNombre,
          it.grupoNombre,
          it.descripcion,
          it.item,
          it.solicitante,
          it.justificacion,
          it.nroOrdenCompra || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [computedItems, filterMacro, filterUnit, filterCuenta, onlyAlerts, searchTerm, unitSummaries]);

  const filteredConsolidated = useMemo(() => {
    const q = consolSearch.trim().toLowerCase();
    return consolidatedMatrix.filter((row) => {
      if (consolSystemFilter !== 'ALL' && row.sistema !== consolSystemFilter) return false;
      if (q) {
        const hay = [
          row.sistema,
          row.cco,
          row.centroNombre,
          row.grupoNombre,
          row.cuentaNombre,
          row.codigoCorporacion,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [consolidatedMatrix, consolSystemFilter, consolSearch]);

  const uniqueSistemas = useMemo(
    () =>
      Array.from(
        new Set([
          ...workspace.centros.map((c) => c.sistema),
          ...workspace.unidades.map((u) => u.defaultSistema),
          ...workspace.items.map((i) => i.sistema),
        ])
      ).filter(Boolean),
    [workspace.centros, workspace.unidades, workspace.items]
  );

  // =========================================================================
  // GESTIÓN DE VERSIONES / ESCENARIOS (ACTUALIZACIONES Y REFORMULADOS)
  // =========================================================================
  const handleSwitchVersion = async (versionId: string) => {
    if (versionId === workspace.id) return;
    setLoading(true);
    const res = await loadGastosWorkspaceById(versionId);
    setLoading(false);
    if (res.workspace) {
      setWorkspace(res.workspace);
      try {
        localStorage.setItem(LOCAL_BACKUP_KEY, JSON.stringify(res.workspace));
      } catch {
        // Ignorar
      }
    } else {
      Swal.fire({ icon: 'error', title: 'Error', text: res.error || 'No se pudo cargar la versión.' });
    }
  };

  const handleCreateNewVersion = async () => {
    const { value: formValues } = await Swal.fire({
      title: 'Nueva Versión / Actualización de Presupuesto',
      html: `
        <div style="text-align:left;font-size:13px;font-family:Tahoma,sans-serif">
          <label style="font-weight:bold;display:block;margin-bottom:4px">Año / Gestión Presupuestaria:</label>
          <input id="swal-year" type="number" value="${workspace.fiscalYear}" class="swal2-input" style="margin:0 0 12px 0;width:100%;height:38px;font-size:14px" />
          <label style="font-weight:bold;display:block;margin-bottom:4px">Nombre de la Versión:</label>
          <input id="swal-name" type="text" placeholder="Ej. PPTO 2027 · Actualización 2 / Reformulado" value="PPTO ${workspace.fiscalYear} · Actualización ${versions.length + 1}" class="swal2-input" style="margin:0 0 12px 0;width:100%;height:38px;font-size:14px" />
          <label style="display:flex;align-items:center;gap:8px;margin-top:6px;cursor:pointer">
            <input id="swal-clone" type="checkbox" checked />
            <span>Copiar todos los gastos actuales como base para actualizar</span>
          </label>
        </div>
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonColor: '#002f6c',
      confirmButtonText: 'Crear Versión',
      cancelButtonText: 'Cancelar',
      preConfirm: () => {
        const y = Number((document.getElementById('swal-year') as HTMLInputElement)?.value || 2027);
        const n = (document.getElementById('swal-name') as HTMLInputElement)?.value?.trim();
        const clone = Boolean((document.getElementById('swal-clone') as HTMLInputElement)?.checked);
        if (!n) {
          Swal.showValidationMessage('Escribe un nombre para identificar esta versión.');
          return null;
        }
        return { year: y, name: n, clone };
      },
    });

    if (!formValues) return;

    const newId = `ppto-${formValues.year}-${Date.now().toString(36)}`;
    const nextWs: GastosWorkspace = formValues.clone
      ? {
          ...workspace,
          id: newId,
          fiscalYear: formValues.year,
          versionName: formValues.name,
          status: 'En Elaboración',
          updatedAt: new Date().toISOString(),
        }
      : {
          ...createDefaultGastosWorkspace(newId, formValues.year, formValues.name, false),
          partidas: workspace.partidas,
          centros: workspace.centros,
          unidades: workspace.unidades,
          topesPorUnidad: workspace.topesPorUnidad,
        };

    await persistWorkspaceUpdate(nextWs);
    Swal.fire({
      icon: 'success',
      title: 'Versión creada',
      text: `Trabajando ahora en: ${nextWs.versionName}`,
      timer: 1600,
      showConfirmButton: false,
    });
  };

  const handleDeleteCurrentVersion = async () => {
    if (versions.length <= 1) {
      Swal.fire({
        icon: 'info',
        title: 'Versión única',
        text: 'Puedes vaciar los ítems con "Limpiar Ítems" o crear una nueva versión antes de eliminar esta.',
      });
      return;
    }

    const confirm = await Swal.fire({
      icon: 'warning',
      title: `¿Eliminar "${workspace.versionName}"?`,
      text: 'Las demás versiones guardadas no se verán afectadas.',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Sí, eliminar versión',
      cancelButtonText: 'Cancelar',
    });
    if (!confirm.isConfirmed) return;

    const delRes = await deleteGastosWorkspaceVersion(workspace.id);
    if (delRes.versions.length > 0) {
      await handleSwitchVersion(delRes.versions[0].id);
      setVersions(delRes.versions);
    }
  };

  // =========================================================================
  // MODAL DE CREACIÓN / EDICIÓN DE GASTO
  // =========================================================================
  const openNewItemModal = (presetUnitCode?: string, presetMacro?: GastosMacroArea) => {
    setEditingItemId(null);
    const chosenUnit =
      (presetUnitCode && workspace.unidades.find((u) => u.code === presetUnitCode)) ||
      (filterUnit !== 'ALL' && workspace.unidades.find((u) => u.code === filterUnit)) ||
      (presetMacro && workspace.unidades.find((u) => u.macroArea === presetMacro)) ||
      (filterMacro !== 'ALL' && workspace.unidades.find((u) => u.macroArea === filterMacro)) ||
      workspace.unidades[0];

    const macro = chosenUnit?.macroArea || presetMacro || 'ADM';
    const firstPartida =
      (filterCuenta !== 'ALL' && workspace.partidas.find((p) => p.cnt === filterCuenta)) ||
      workspace.partidas.find((p) => p.areas.includes(macro)) ||
      workspace.partidas[0];

    setFormMacroArea(macro);
    setFormUnitCode(chosenUnit?.code || 'SAF');
    setFormSistema(chosenUnit?.defaultSistema || 'SISTEMA ORURO URBANO');
    setFormCnt(firstPartida?.cnt || '33400');
    setFormSolicitante(chosenUnit?.name.toUpperCase() || '');
    setFormProceso('NUEVO');
    setFormDescripcion('');
    setFormItem('');
    setFormCantidad('1');
    setFormPrecio('0');
    setFormMeses(emptyMonthlySchedule());
    setFormMontoEjecutado('0');
    setFormOrdenCompra('');
    setFormJustificacion('');
    setFormStatus('Validado');
    setShowItemModal(true);
  };

  const openEditItemModal = (item: GastosComputedItem) => {
    setEditingItemId(item.id);
    setFormMacroArea(item.macroArea);
    setFormUnitCode(item.unitCode);
    setFormSistema(item.sistema);
    setFormCnt(item.cnt);
    setFormSolicitante(item.solicitante);
    setFormProceso(item.proceso);
    setFormDescripcion(item.descripcion);
    setFormItem(item.item);
    setFormCantidad(String(item.cantidad));
    setFormPrecio(String(item.precioUnitario));
    setFormMeses({ ...item.meses });
    setFormMontoEjecutado(String(item.montoEjecutado || 0));
    setFormOrdenCompra(item.nroOrdenCompra || '');
    setFormJustificacion(item.justificacion);
    setFormStatus(item.status);
    setShowItemModal(true);
  };

  const handleUnitChangeInForm = (nextUnitCode: string) => {
    setFormUnitCode(nextUnitCode);
    const found = workspace.unidades.find((u) => u.code === nextUnitCode);
    if (found) {
      setFormMacroArea(found.macroArea);
      setFormSistema(found.defaultSistema);
      setFormSolicitante(found.name.toUpperCase());
      const curPartida = workspace.partidas.find((p) => p.cnt === formCnt);
      if (curPartida && !curPartida.areas.includes(found.macroArea)) {
        const validPt = workspace.partidas.find((p) => p.areas.includes(found.macroArea));
        if (validPt) setFormCnt(validPt.cnt);
      }
    }
  };

  const formQtyNum = Number(formCantidad) || 0;
  const formPriceNum = Number(formPrecio) || 0;
  const formExpectedTotal = round2(formQtyNum * formPriceNum);
  const formMonthsSum = useMemo(
    () =>
      round2(
        GASTOS_MONTHS.reduce((acc, m) => acc + (Number(formMeses[m.key]) || 0), 0)
      ),
    [formMeses]
  );
  const formDiff = round2(formExpectedTotal - formMonthsSum);

  const formLiveCodePreview = useMemo(() => {
    const c = resolveCostCenter(workspace.centros, formSistema, formMacroArea);
    const p = workspace.partidas.find((pt) => pt.cnt === formCnt);
    return {
      cco: c.cco,
      centroNombre: c.centroNombre,
      grp: p?.grp || '57',
      grupoNombre: p?.grupo || 'SERVICIOS GENERALES',
      cuentaNombre: p?.cuenta || '',
      codigo12: `${c.cco}${p?.grp || '57'}${formCnt}`,
    };
  }, [workspace.centros, workspace.partidas, formSistema, formMacroArea, formCnt]);

  const handleSaveItemForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formDescripcion.trim()) {
      Swal.fire({
        icon: 'warning',
        title: 'Falta la descripción',
        text: 'Escribe la descripción del gasto o requerimiento.',
      });
      return;
    }

    let finalMeses = { ...formMeses };
    if (formMonthsSum === 0 && formExpectedTotal > 0) {
      finalMeses = assignSingleMonth(formExpectedTotal, formSingleMonth);
    } else if (formExpectedTotal > 0 && Math.abs(formExpectedTotal - formMonthsSum) > 0.05) {
      const ask = await Swal.fire({
        icon: 'question',
        title: 'Diferencia en programación mensual',
        html: `El total (<b>Bs. ${formatBs(formExpectedTotal)}</b>) y la suma de Enero a Diciembre (<b>Bs. ${formatBs(
          formMonthsSum
        )}</b>) tienen una diferencia de <b>Bs. ${formatBs(formDiff)}</b>.<br/><br/>¿Deseas ajustar automáticamente el saldo en <b>${
          GASTOS_MONTHS.find((m) => m.key === formSingleMonth)?.label
        }</b> para que cuadre al 100%?`,
        showDenyButton: true,
        showCancelButton: true,
        confirmButtonColor: '#002f6c',
        confirmButtonText: 'Sí, cuadrar automáticamente',
        denyButtonText: 'Guardar tal como está',
        cancelButtonText: 'Volver a revisar',
      });
      if (ask.isDismissed) return;
      if (ask.isConfirmed) {
        finalMeses[formSingleMonth] = round2(
          Math.max(0, (Number(finalMeses[formSingleMonth]) || 0) + formDiff)
        );
      }
    }

    const newItem: GastosBudgetItem = {
      id: editingItemId || `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      macroArea: formMacroArea,
      sistema: formSistema,
      unitCode: formUnitCode,
      cnt: formCnt,
      solicitante: formSolicitante.trim().toUpperCase(),
      proceso: formProceso,
      descripcion: formDescripcion.trim(),
      item: formItem.trim() || formDescripcion.trim(),
      cantidad: formQtyNum,
      precioUnitario: formPriceNum,
      meses: finalMeses,
      montoEjecutado: round2(Math.max(0, Number(formMontoEjecutado) || 0)),
      nroOrdenCompra: formOrdenCompra.trim().toUpperCase(),
      justificacion: formJustificacion.trim(),
      status: formStatus,
      updatedAt: new Date().toISOString(),
    };

    const nextItems = editingItemId
      ? workspace.items.map((it) => (it.id === editingItemId ? newItem : it))
      : [newItem, ...workspace.items];

    setShowItemModal(false);
    await persistWorkspaceUpdate({
      ...workspace,
      items: nextItems,
    });
  };

  const handleDuplicateItem = async (item: GastosComputedItem) => {
    const copy: GastosBudgetItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      macroArea: item.macroArea,
      sistema: item.sistema,
      unitCode: item.unitCode,
      cnt: item.cnt,
      solicitante: item.solicitante,
      proceso: item.proceso,
      descripcion: `${item.descripcion} (Copia)`,
      item: item.item,
      cantidad: item.cantidad,
      precioUnitario: item.precioUnitario,
      meses: { ...item.meses },
      montoEjecutado: item.montoEjecutado || 0,
      nroOrdenCompra: item.nroOrdenCompra || '',
      justificacion: item.justificacion,
      status: 'Borrador',
      updatedAt: new Date().toISOString(),
    };

    await persistWorkspaceUpdate({
      ...workspace,
      items: [copy, ...workspace.items],
    });
  };

  const handleDeleteItem = async (item: GastosComputedItem) => {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: '¿Eliminar este gasto?',
      text: `${item.unitName} · ${item.descripcion} (Bs. ${formatBs(item.totalCantidadPrecio)})`,
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Eliminar',
      cancelButtonText: 'Cancelar',
    });
    if (!confirm.isConfirmed) return;

    await persistWorkspaceUpdate({
      ...workspace,
      items: workspace.items.filter((i) => i.id !== item.id),
    });
  };

  const handleClearAllItems = async () => {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: '¿Vaciar todos los gastos de esta versión?',
      text: `Se limpiarán los ${workspace.items.length} ítems de "${workspace.versionName}" manteniendo los catálogos de ENDE DEORURO.`,
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Sí, dejar en blanco',
      cancelButtonText: 'Cancelar',
    });
    if (!confirm.isConfirmed) return;

    await persistWorkspaceUpdate({
      ...workspace,
      items: [],
    });
  };

  const summarizeActiveMonths = (meses: GastosMonthlySchedule): string => {
    const active = GASTOS_MONTHS.filter((m) => (Number(meses[m.key]) || 0) > 0);
    if (active.length === 0) return '0 meses';
    if (active.length === 12) {
      const vals = active.map((m) => meses[m.key]);
      const allSimilar = Math.max(...vals) - Math.min(...vals) < 1;
      if (allSimilar) return `12 meses (${formatBs(vals[0])}/mes)`;
      return '12 meses';
    }
    if (active.length <= 3) {
      return active.map((m) => `${m.shortLabel}: ${formatBs(meses[m.key])}`).join(' · ');
    }
    return `${active.length} meses (${active.map((m) => m.shortLabel).join(', ')})`;
  };

  if (loading) {
    return (
      <div
        className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3 shadow-sm"
        style={{ fontFamily: GASTOS_TAHOMA_FONT }}
      >
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-[#002f6c] border-t-amber-400 mx-auto" />
        <p className="text-sm font-bold text-[#002f6c]">
          Cargando Presupuesto de Gastos ENDE DEORURO S.A....
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5" style={{ fontFamily: GASTOS_TAHOMA_FONT }}>
      {/* =================================================================== */}
      {/* BARRA SUPERIOR DE VERSIÓN EDITABLE Y DESCARGA CORPORACIÓN           */}
      {/* (CERO IMPORTACIÓN DE ARCHIVOS - 100% EDITABLE EN EL SISTEMA)        */}
      {/* =================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          {!editingVersionHeader ? (
            <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-300 rounded-xl px-2.5 py-1.5">
              <FolderKanban className="w-4 h-4 text-[#002f6c] shrink-0" />
              <select
                value={workspace.id}
                onChange={(e) => void handleSwitchVersion(e.target.value)}
                className="bg-transparent text-xs font-bold text-[#001e47] focus:outline-none cursor-pointer pr-1"
                title="Cambiar versión o escenario presupuestario"
              >
                {versions.length === 0 ? (
                  <option value={workspace.id}>{workspace.versionName}</option>
                ) : (
                  versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.versionName} ({v.itemsCount} ítems)
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                onClick={() => setEditingVersionHeader(true)}
                className="p-1 rounded-lg hover:bg-blue-100 text-[#002f6c] cursor-pointer"
                title="Editar nombre y año de esta versión"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 bg-blue-50 border border-blue-300 rounded-xl px-2.5 py-1.5">
              <input
                type="number"
                defaultValue={workspace.fiscalYear}
                id="edit-ws-year"
                className="w-18 px-2 py-1 rounded-lg border border-blue-300 bg-white text-xs font-bold text-[#001e47]"
                title="Año fiscal"
              />
              <input
                type="text"
                defaultValue={workspace.versionName}
                id="edit-ws-name"
                className="w-56 px-2.5 py-1 rounded-lg border border-blue-300 bg-white text-xs font-bold text-[#001e47]"
                title="Nombre de la versión"
              />
              <button
                type="button"
                onClick={() => {
                  const yInput = document.getElementById('edit-ws-year') as HTMLInputElement | null;
                  const nInput = document.getElementById('edit-ws-name') as HTMLInputElement | null;
                  const nextYear = Number(yInput?.value) || workspace.fiscalYear;
                  const nextName = nInput?.value?.trim() || workspace.versionName;
                  setEditingVersionHeader(false);
                  void persistWorkspaceUpdate({
                    ...workspace,
                    fiscalYear: nextYear,
                    versionName: nextName,
                  });
                }}
                className="px-2.5 py-1 rounded-lg bg-[#002f6c] text-white text-xs font-bold cursor-pointer"
              >
                Guardar
              </button>
              <button
                type="button"
                onClick={() => setEditingVersionHeader(false)}
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleCreateNewVersion()}
            className="flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-[#002f6c] border border-blue-200 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer"
            title="Crear nueva actualización o reformulado copiando o iniciando desde cero"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nueva Versión / Reformulado</span>
          </button>

          <select
            value={workspace.status}
            onChange={(e) =>
              void persistWorkspaceUpdate({
                ...workspace,
                status: e.target.value as GastosWorkspace['status'],
              })
            }
            className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
              workspace.status === 'Cerrado para Corporación'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                : workspace.status === 'Revisión con Áreas'
                ? 'bg-amber-50 text-amber-900 border-amber-300'
                : 'bg-sky-50 text-sky-900 border-sky-300'
            }`}
          >
            <option value="En Elaboración">Estado: En Elaboración</option>
            <option value="Revisión con Áreas">Estado: Revisión con Áreas</option>
            <option value="Cerrado para Corporación">Estado: Cerrado para Corporación</option>
          </select>

          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border ${
              saving
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : cloudSynced
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-100 text-slate-700 border-slate-300'
            }`}
          >
            {saving ? (
              <>
                <RefreshCw className="w-3 h-3 animate-spin" />
                <span>Guardando cambios...</span>
              </>
            ) : cloudSynced ? (
              <>
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                <span>Todo Guardado en Nube</span>
              </>
            ) : (
              <span>Respaldo Local Activo</span>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void downloadCorporacionConsolidatedExcel(workspace)}
            className="flex items-center gap-2 bg-gradient-to-r from-emerald-700 to-emerald-800 hover:from-emerald-600 hover:to-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md border border-emerald-500/40 transition cursor-pointer"
            title="Descargar libro oficial de 5 hojas (PARTIDAS, ADM, COM, OP y PPTO SIST GAST) listo para ENDE Corporación"
          >
            <FileSpreadsheet className="w-4 h-4 text-amber-300" />
            <span>Descargar Excel Corporación (5 Hojas)</span>
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TARJETAS EJECUTIVAS DE CÁLCULO EN VIVO                              */}
      {/* =================================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 print:hidden">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-500">
              Total Neto Programado (87%)
            </span>
            <Calculator className="w-4 h-4 text-[#002f6c]" />
          </div>
          <p className="text-xl font-bold text-slate-900 mt-1">
            Bs. {formatBs(globalStats.totalNeto87)}
          </p>
          <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[10px] font-bold mt-2 pt-2 border-t border-slate-100">
            <span className="text-purple-800">ADM: {formatBs(globalStats.admNeto)}</span>
            <span className="text-emerald-800">COM: {formatBs(globalStats.comNeto)}</span>
            <span className="text-blue-800">OP: {formatBs(globalStats.opNeto)}</span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-[#001e47] to-[#003876] text-white rounded-2xl border border-amber-400/50 p-4 shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-amber-300">
              100% Total PPTO Corporación
            </span>
            <TrendingUp className="w-4 h-4 text-amber-300" />
          </div>
          <p className="text-xl font-bold text-white mt-1">
            Bs. {formatBs(globalStats.totalBruto100)}
          </p>
          <p className="text-[10px] text-blue-200 mt-2 pt-2 border-t border-white/15">
            Fórmula oficial Corporación: SUMA(ENE:DIC) / 0.87
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-500">
              Compras Ejecutadas Reales
            </span>
            <Building2 className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-xl font-bold text-emerald-800 mt-1">
            Bs. {formatBs(globalStats.totalEjecutadoBruto100)}{' '}
            <span className="text-xs font-bold text-[#002f6c]">
              ({globalStats.pctEjecucionGlobal}%)
            </span>
          </p>
          <p className="text-[10px] font-semibold text-slate-500 mt-2 pt-2 border-t border-slate-100">
            {computedItems.length} compras · {globalStats.activeUnitsCount} unidades activas
          </p>
        </div>

        <div
          className={`rounded-2xl border p-4 shadow-sm ${
            globalStats.unalignedCount > 0 || globalStats.exceededUnitsCount > 0
              ? 'bg-red-50 border-red-300'
              : 'bg-emerald-50/70 border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`text-[11px] font-bold uppercase ${
                globalStats.unalignedCount > 0 || globalStats.exceededUnitsCount > 0
                  ? 'text-red-800'
                  : 'text-emerald-800'
              }`}
            >
              Validación de Cálculos y Topes
            </span>
            {globalStats.unalignedCount > 0 || globalStats.exceededUnitsCount > 0 ? (
              <AlertTriangle className="w-4 h-4 text-red-600" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            )}
          </div>
          {globalStats.unalignedCount === 0 && globalStats.exceededUnitsCount === 0 ? (
            <>
              <p className="text-sm font-bold text-emerald-950 mt-1.5">
                100% Cuadrado sin alertas
              </p>
              <p className="text-[10px] text-emerald-800 mt-2 pt-2 border-t border-emerald-200/70">
                Cant × P.Unit = Suma Ene–Dic y dentro de topes
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-bold text-red-900 mt-1">
                {globalStats.unalignedCount} descuadre(s) · {globalStats.exceededUnitsCount} tope(s)
                excedido(s)
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('items');
                  setOnlyAlerts(true);
                }}
                className="mt-2 text-[11px] font-bold text-red-800 underline cursor-pointer"
              >
                Ver ítems observados →
              </button>
            </>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* PESTAÑAS PRINCIPALES DEL MÓDULO (5 VISTAS CONECTADAS)               */}
      {/* =================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200 p-1.5 shadow-sm flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('items')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'items'
                ? 'bg-[#002f6c] text-white shadow-sm border border-amber-400/60'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Layers className={`w-4 h-4 ${activeTab === 'items' ? 'text-amber-300' : 'text-[#002f6c]'}`} />
            <span>1. Planilla Editable por Área</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('corporacion')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'corporacion'
                ? 'bg-[#002f6c] text-white shadow-sm border border-amber-400/60'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <TrendingUp
              className={`w-4 h-4 ${activeTab === 'corporacion' ? 'text-amber-300' : 'text-emerald-700'}`}
            />
            <span>2. Consolidado Corporación</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('estadisticas')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'estadisticas'
                ? 'bg-[#002f6c] text-white shadow-sm border border-amber-400/60'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <BarChart3
              className={`w-4 h-4 ${activeTab === 'estadisticas' ? 'text-amber-300' : 'text-amber-600'}`}
            />
            <span>3. Estadísticas y Gráficos</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('unidades')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'unidades'
                ? 'bg-[#002f6c] text-white shadow-sm border border-amber-400/60'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Building2
              className={`w-4 h-4 ${activeTab === 'unidades' ? 'text-amber-300' : 'text-purple-700'}`}
            />
            <span>4. Unidades y Topes (Editable)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('catalogos')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'catalogos'
                ? 'bg-[#002f6c] text-white shadow-sm border border-amber-400/60'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Settings2
              className={`w-4 h-4 ${activeTab === 'catalogos' ? 'text-amber-300' : 'text-slate-600'}`}
            />
            <span>5. Catálogos CCO y Partidas</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => openNewItemModal()}
          className="flex items-center gap-1.5 bg-gradient-to-r from-[#003876] to-[#002f6c] hover:from-[#004b93] hover:to-[#003876] text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-md border border-amber-400/60 cursor-pointer"
        >
          <Plus className="w-4 h-4 text-amber-300" />
          <span>Nuevo Gasto / Ítem</span>
        </button>
      </div>

      {/* =================================================================== */}
      {/* VISTA 1: PLANILLA 100% EDITABLE EN LÍNEA POR ÁREA (ADM / COM / OP)  */}
      {/* =================================================================== */}
      {activeTab === 'items' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setFilterMacro('ALL');
                    setFilterUnit('ALL');
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    filterMacro === 'ALL'
                      ? 'bg-[#001e47] text-white border-[#001e47]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Todas ({computedItems.length})
                </button>
                {(['ADM', 'COM', 'OP'] as GastosMacroArea[]).map((mKey) => {
                  const meta = GASTOS_MACRO_AREAS[mKey];
                  const cnt = computedItems.filter((i) => i.macroArea === mKey).length;
                  return (
                    <button
                      key={mKey}
                      type="button"
                      onClick={() => {
                        setFilterMacro(mKey);
                        setFilterUnit('ALL');
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        filterMacro === mKey
                          ? 'bg-[#002f6c] text-white border-amber-400 shadow-sm'
                          : `${meta.badgeClass} hover:opacity-90`
                      }`}
                    >
                      {meta.shortLabel} ({cnt})
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setOnlyAlerts(!onlyAlerts)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    onlyAlerts
                      ? 'bg-red-600 text-white border-red-700'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Solo Alertas ({globalStats.unalignedCount})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(filterUnit !== 'ALL' || filterMacro !== 'ALL') && (
                  <button
                    type="button"
                    onClick={() =>
                      void downloadAreaUnitExcel(workspace, {
                        unitCode: filterUnit !== 'ALL' ? filterUnit : undefined,
                        macroArea: filterMacro !== 'ALL' ? filterMacro : undefined,
                      })
                    }
                    className="flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                    title="Descargar Excel solo del área seleccionada para enviarlo a revisión"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-700" />
                    <span>
                      Descargar Excel{' '}
                      {filterUnit !== 'ALL'
                        ? `Unidad ${filterUnit}`
                        : GASTOS_MACRO_AREAS[filterMacro as GastosMacroArea].id}
                    </span>
                  </button>
                )}

                {workspace.items.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearAllItems()}
                    className="text-[11px] font-bold text-red-600 hover:text-red-800 px-2.5 py-1.5 rounded-xl hover:bg-red-50 cursor-pointer"
                  >
                    Limpiar Ítems
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <select
                value={filterUnit}
                onChange={(e) => setFilterUnit(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#002f6c]"
              >
                <option value="ALL">Todas las Unidades de ENDE DEORURO</option>
                {workspace.unidades
                  .filter((u) => filterMacro === 'ALL' || u.macroArea === filterMacro)
                  .map((u) => (
                    <option key={u.code} value={u.code}>
                      [{u.macroArea}] {u.name} ({u.code})
                    </option>
                  ))}
              </select>

              <select
                value={filterCuenta}
                onChange={(e) => setFilterCuenta(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:border-[#002f6c]"
              >
                <option value="ALL">Todas las Partidas / Cuentas ({workspace.partidas.length})</option>
                {workspace.partidas
                  .filter((p) => filterMacro === 'ALL' || p.areas.includes(filterMacro))
                  .map((p) => (
                    <option key={p.cnt} value={p.cnt}>
                      {p.cnt} · {p.cuenta} (Grp {p.grp})
                    </option>
                  ))}
              </select>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar código, ítem, cuenta, área, OC..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:border-[#002f6c]"
                />
              </div>
            </div>

            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Edit2 className="w-3.5 h-3.5 text-[#002f6c]" />
              <span>
                <b>Edición directa activa:</b> haz clic sobre cualquier celda (Unidad, Sistema,
                Partida, Descripción, Ítem, Cantidad, Precio, Meses o Ejecución) para editarla al
                instante.
              </span>
            </div>
          </div>

          {/* Tabla 100% Editable en Línea */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {filteredItems.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <Calculator className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-700">
                  No hay requerimientos de gasto en este filtro.
                </p>
                <button
                  type="button"
                  onClick={() => openNewItemModal()}
                  className="inline-flex items-center gap-2 bg-[#002f6c] text-white px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-amber-300" />
                  <span>Registrar Primer Gasto</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#001e47] text-white uppercase text-[10.5px] border-b-2 border-amber-400">
                      <th className="py-3 px-2.5">Área / Unidad / Sistema</th>
                      <th className="py-3 px-2.5">Partida (En qué gasta)</th>
                      <th className="py-3 px-2.5">Descripción, Ítem y Justificación</th>
                      <th className="py-3 px-2.5">Cant. × P/Unit. y Meses</th>
                      <th className="py-3 px-2.5">Ejecución Real (Compra)</th>
                      <th className="py-3 px-2.5 text-right">100% Corp.</th>
                      <th className="py-3 px-2.5 text-center">Estado / Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredItems.map((it) => {
                      const isMonthsOpen = Boolean(expandedMonthRows[it.id]);
                      return (
                        <React.Fragment key={it.id}>
                          <tr className="hover:bg-blue-50/35 transition align-top">
                            {/* 1. UNIDAD, MACRO-ÁREA Y SISTEMA EDITABLES */}
                            <td className="py-2.5 px-2.5 min-w-[195px] space-y-1">
                              <div className="flex items-center gap-1">
                                <select
                                  value={it.macroArea}
                                  onChange={(e) => {
                                    const nextMacro = e.target.value as GastosMacroArea;
                                    void updateItemInline(it.id, (prev) => ({
                                      ...prev,
                                      macroArea: nextMacro,
                                    }));
                                  }}
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded border cursor-pointer ${
                                    GASTOS_MACRO_AREAS[it.macroArea].badgeClass
                                  }`}
                                  title="Cambiar Macro-Área (ADM / COM / OP)"
                                >
                                  <option value="ADM">ADM</option>
                                  <option value="COM">COM</option>
                                  <option value="OP">OP</option>
                                </select>

                                <select
                                  value={it.unitCode}
                                  onChange={(e) => {
                                    const nextCode = e.target.value;
                                    const uFound = workspace.unidades.find(
                                      (u) => u.code === nextCode
                                    );
                                    void updateItemInline(it.id, (prev) => ({
                                      ...prev,
                                      unitCode: nextCode,
                                      ...(uFound
                                        ? {
                                            macroArea: uFound.macroArea,
                                            sistema: uFound.defaultSistema,
                                            solicitante: uFound.name.toUpperCase(),
                                          }
                                        : {}),
                                    }));
                                  }}
                                  className="flex-1 min-w-0 px-1.5 py-0.5 rounded border border-slate-300 bg-white text-[11px] font-bold text-[#002f6c] focus:outline-none focus:border-[#002f6c]"
                                  title="Cambiar Unidad Organizacional"
                                >
                                  {workspace.unidades.map((u) => (
                                    <option key={u.code} value={u.code}>
                                      {u.code} · {u.name}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <select
                                value={it.sistema}
                                onChange={(e) => {
                                  const nextSys = e.target.value;
                                  void updateItemInline(it.id, (prev) => ({
                                    ...prev,
                                    sistema: nextSys,
                                  }));
                                }}
                                className="w-full px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-[10px] font-semibold text-slate-700 focus:outline-none focus:border-[#002f6c]"
                                title="Cambiar Sistema / Centro de Costo"
                              >
                                {uniqueSistemas.map((sys) => (
                                  <option key={sys} value={sys}>
                                    {sys}
                                  </option>
                                ))}
                              </select>

                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className="inline-block font-mono text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-300 px-1.5 py-0.5 rounded"
                                  title="Código Corporativo automático: CCO + GRP + CNT"
                                >
                                  {it.codigoCorporacion}
                                </span>
                                <select
                                  value={it.proceso}
                                  onChange={(e) => {
                                    const nextProc = e.target.value as GastosBudgetItem['proceso'];
                                    void updateItemInline(it.id, (prev) => ({
                                      ...prev,
                                      proceso: nextProc,
                                    }));
                                  }}
                                  className="text-[9.5px] font-bold px-1.5 py-0.5 rounded border border-slate-200 bg-white text-slate-600 cursor-pointer"
                                >
                                  <option value="NUEVO">NUEVO</option>
                                  <option value="RECURRENTE">RECURRENTE</option>
                                  <option value="CONTINUIDAD">CONTINUIDAD</option>
                                </select>
                              </div>
                            </td>

                            {/* 2. PARTIDA / CUENTA EDITABLE */}
                            <td className="py-2.5 px-2.5 min-w-[220px]">
                              <select
                                value={it.cnt}
                                onChange={(e) => {
                                  const nextCnt = e.target.value;
                                  void updateItemInline(it.id, (prev) => ({
                                    ...prev,
                                    cnt: nextCnt,
                                  }));
                                }}
                                className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-900 focus:outline-none focus:border-[#002f6c]"
                                title="Cambiar Partida / Cuenta"
                              >
                                {workspace.partidas.map((pt) => (
                                  <option key={pt.cnt} value={pt.cnt}>
                                    {pt.cnt} · {pt.cuenta}
                                  </option>
                                ))}
                              </select>
                              <div className="text-[10px] text-slate-500 font-semibold mt-1 px-0.5">
                                Cuenta <span className="text-[#002f6c] font-bold">{it.cnt}</span> ·
                                Grupo <span className="font-bold">{it.grp}</span>
                              </div>
                              <div className="text-[9.5px] text-slate-400 truncate px-0.5">
                                {it.grupoNombre}
                              </div>
                            </td>

                            {/* 3. DESCRIPCIÓN, ÍTEM Y JUSTIFICACIÓN EDITABLES EN LÍNEA */}
                            <td className="py-2.5 px-2.5 min-w-[250px] space-y-1">
                              <input
                                type="text"
                                defaultValue={it.descripcion}
                                key={`desc-${it.id}-${it.descripcion}`}
                                placeholder="Descripción del gasto..."
                                onBlur={(e) => {
                                  const val = e.target.value.trim();
                                  if (val && val !== it.descripcion) {
                                    void updateItemInline(it.id, (prev) => ({
                                      ...prev,
                                      descripcion: val,
                                    }));
                                  }
                                }}
                                className="w-full px-2 py-1 rounded-lg border border-transparent hover:border-slate-300 focus:border-[#002f6c] focus:bg-white bg-transparent font-bold text-slate-900 text-xs focus:outline-none"
                                title="Haz clic para editar la descripción"
                              />
                              <div className="flex items-center gap-1 px-1">
                                <span className="text-[10px] font-bold text-slate-400 shrink-0">
                                  Ítem:
                                </span>
                                <input
                                  type="text"
                                  defaultValue={it.item}
                                  key={`item-${it.id}-${it.item}`}
                                  placeholder="Detalle del ítem..."
                                  onBlur={(e) => {
                                    const val = e.target.value.trim();
                                    if (val !== it.item) {
                                      void updateItemInline(it.id, (prev) => ({
                                        ...prev,
                                        item: val || prev.descripcion,
                                      }));
                                    }
                                  }}
                                  className="w-full px-1.5 py-0.5 rounded border border-transparent hover:border-slate-300 focus:border-[#002f6c] bg-transparent text-[11px] text-slate-700 focus:bg-white focus:outline-none"
                                />
                              </div>
                              <div className="flex items-center gap-1 px-1">
                                <span className="text-[10px] font-bold text-slate-400 shrink-0">
                                  Justif:
                                </span>
                                <input
                                  type="text"
                                  defaultValue={it.justificacion}
                                  key={`just-${it.id}-${it.justificacion}`}
                                  placeholder="Agregar justificación..."
                                  onBlur={(e) => {
                                    const val = e.target.value.trim();
                                    if (val !== it.justificacion) {
                                      void updateItemInline(it.id, (prev) => ({
                                        ...prev,
                                        justificacion: val,
                                      }));
                                    }
                                  }}
                                  className="w-full px-1.5 py-0.5 rounded border border-transparent hover:border-slate-300 focus:border-[#002f6c] bg-transparent text-[10.5px] italic text-slate-500 focus:bg-white focus:outline-none"
                                />
                              </div>
                            </td>

                            {/* 4. CANTIDAD × PRECIO UNITARIO Y DESPLEGABLE DE 12 MESES EDITABLES */}
                            <td className="py-2.5 px-2.5 min-w-[205px]">
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  defaultValue={it.cantidad}
                                  key={`qty-${it.id}-${it.cantidad}`}
                                  onBlur={(e) => {
                                    const nextQ = Number(e.target.value) || 0;
                                    if (Math.abs(nextQ - it.cantidad) > 0.001) {
                                      void handleInlineQtyOrPriceChange(
                                        it,
                                        nextQ,
                                        it.precioUnitario
                                      );
                                    }
                                  }}
                                  className="w-16 px-1.5 py-1 rounded-lg border border-slate-300 bg-white text-right text-[11px] font-bold text-slate-900 focus:outline-none focus:border-[#002f6c]"
                                  title="Cantidad editable"
                                />
                                <span className="text-slate-400 font-bold">×</span>
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  defaultValue={it.precioUnitario}
                                  key={`prc-${it.id}-${it.precioUnitario}`}
                                  onBlur={(e) => {
                                    const nextP = Number(e.target.value) || 0;
                                    if (Math.abs(nextP - it.precioUnitario) > 0.001) {
                                      void handleInlineQtyOrPriceChange(it, it.cantidad, nextP);
                                    }
                                  }}
                                  className="w-24 px-1.5 py-1 rounded-lg border border-slate-300 bg-white text-right text-[11px] font-bold text-slate-900 focus:outline-none focus:border-[#002f6c]"
                                  title="Precio Unitario (Bs.) editable"
                                />
                              </div>

                              <div className="flex items-center justify-between mt-1">
                                <span className="font-bold text-slate-900 text-[11.5px]">
                                  = Bs. {formatBs(it.totalCantidadPrecio)}
                                </span>
                                {!it.isCuadrado && (
                                  <span className="text-[9.5px] font-bold text-red-700 bg-red-100 px-1.5 py-0.5 rounded">
                                    Dif: {formatBs(it.diferenciaCuadre)}
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedMonthRows((prev) => ({
                                    ...prev,
                                    [it.id]: !prev[it.id],
                                  }))
                                }
                                className={`mt-1 w-full flex items-center justify-between gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold transition cursor-pointer ${
                                  isMonthsOpen
                                    ? 'bg-[#002f6c] text-white border-[#002f6c]'
                                    : 'bg-slate-50 hover:bg-blue-50 text-[#002f6c] border-slate-200'
                                }`}
                                title="Desplegar y editar los 12 meses (Enero a Diciembre) aquí mismo"
                              >
                                <span className="truncate">{summarizeActiveMonths(it.meses)}</span>
                                {isMonthsOpen ? (
                                  <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                                )}
                              </button>
                            </td>

                            {/* 5. EJECUCIÓN REAL (MONTO COMPRADO + N° OC EDITABLES) */}
                            <td className="py-2.5 px-2.5 min-w-[185px]">
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  defaultValue={it.ejecutadoRaw || ''}
                                  key={`exec-${it.id}-${it.ejecutadoRaw}`}
                                  placeholder="0.00 ejecutado"
                                  onBlur={(e) => {
                                    const nextVal = round2(Math.max(0, Number(e.target.value) || 0));
                                    if (Math.abs(nextVal - it.ejecutadoRaw) > 0.01) {
                                      void updateItemInline(it.id, (prev) => ({
                                        ...prev,
                                        montoEjecutado: nextVal,
                                      }));
                                    }
                                  }}
                                  className="w-24 px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-900 focus:outline-none focus:border-[#002f6c]"
                                  title="Monto real ejecutado / comprado (Bs.)"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateItemInline(it.id, (prev) => ({
                                      ...prev,
                                      montoEjecutado:
                                        it.totalProgramadoAnual > 0
                                          ? it.totalProgramadoAnual
                                          : it.totalCantidadPrecio,
                                    }))
                                  }
                                  className="px-2 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[10px] font-bold cursor-pointer"
                                  title="Marcar compra ejecutada al 100%"
                                >
                                  100%
                                </button>
                              </div>

                              <input
                                type="text"
                                defaultValue={it.nroOrdenCompra || ''}
                                key={`oc-${it.id}-${it.nroOrdenCompra || ''}`}
                                placeholder="N° OC / Contrato..."
                                onBlur={(e) => {
                                  const val = e.target.value.trim().toUpperCase();
                                  if (val !== (it.nroOrdenCompra || '')) {
                                    void updateItemInline(it.id, (prev) => ({
                                      ...prev,
                                      nroOrdenCompra: val,
                                    }));
                                  }
                                }}
                                className="w-full mt-1 px-1.5 py-0.5 rounded border border-transparent hover:border-slate-300 focus:border-[#002f6c] bg-transparent focus:bg-white font-mono text-[10px] text-[#002f6c] focus:outline-none"
                              />

                              <div className="mt-1">
                                <div className="flex items-center justify-between text-[10px] font-bold">
                                  <span
                                    className={
                                      it.porcentajeEjecucion >= 75
                                        ? 'text-emerald-700'
                                        : it.porcentajeEjecucion > 0
                                        ? 'text-amber-700'
                                        : 'text-slate-400'
                                    }
                                  >
                                    {it.porcentajeEjecucion}% ejecutado
                                  </span>
                                </div>
                                <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden mt-0.5">
                                  <div
                                    className={`h-full rounded-full ${
                                      it.porcentajeEjecucion >= 75
                                        ? 'bg-emerald-600'
                                        : it.porcentajeEjecucion > 0
                                        ? 'bg-amber-500'
                                        : 'bg-slate-300'
                                    }`}
                                    style={{ width: `${Math.min(100, it.porcentajeEjecucion)}%` }}
                                  />
                                </div>
                              </div>
                            </td>

                            {/* 6. 100% CORPORACIÓN */}
                            <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                              <div className="font-bold text-[#002f6c] text-xs">
                                Bs. {formatBs(it.totalBruto100)}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                Neto 87%: {formatBs(it.totalNeto87)}
                              </div>
                            </td>

                            {/* 7. ESTADO Y ACCIONES */}
                            <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                              <select
                                value={it.status}
                                onChange={(e) => {
                                  const nextSt = e.target.value as GastosItemStatus;
                                  void updateItemInline(it.id, (prev) => ({
                                    ...prev,
                                    status: nextSt,
                                  }));
                                }}
                                className={`text-[10.5px] font-bold px-2 py-1 rounded-lg border mb-1.5 cursor-pointer ${
                                  it.status === 'Aprobado Corporación'
                                    ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                                    : it.status === 'Validado'
                                    ? 'bg-blue-50 text-blue-900 border-blue-300'
                                    : it.status === 'Enviado a Área'
                                    ? 'bg-amber-50 text-amber-900 border-amber-300'
                                    : 'bg-slate-100 text-slate-700 border-slate-300'
                                }`}
                              >
                                <option value="Borrador">Borrador</option>
                                <option value="Enviado a Área">Enviado a Área</option>
                                <option value="Validado">Validado</option>
                                <option value="Aprobado Corporación">Aprobado Corp.</option>
                              </select>

                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditItemModal(it)}
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-100 text-[#002f6c] cursor-pointer"
                                  title="Abrir formulario completo"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDuplicateItem(it)}
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 text-amber-800 cursor-pointer"
                                  title="Duplicar gasto"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteItem(it)}
                                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-red-100 text-red-700 cursor-pointer"
                                  title="Eliminar gasto"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>

                          {/* FILA DESPLEGABLE DE EDICIÓN EN LÍNEA DE LOS 12 MESES (ENE–DIC) */}
                          {isMonthsOpen && (
                            <tr className="bg-blue-50/60 border-b border-blue-200">
                              <td colSpan={7} className="p-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                  <span className="text-[11px] font-bold text-[#001e47] flex items-center gap-1.5">
                                    <Calendar className="w-3.5 h-3.5 text-[#002f6c]" />
                                    Edición directa de meses (Ene–Dic) · Total esperado: Bs.{' '}
                                    {formatBs(it.totalCantidadPrecio)} · Suma actual: Bs.{' '}
                                    {formatBs(it.totalProgramadoAnual)}
                                  </span>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void updateItemInline(it.id, (prev) => ({
                                          ...prev,
                                          meses: distributeEqually12Months(it.totalCantidadPrecio),
                                        }))
                                      }
                                      className="px-2.5 py-1 rounded-lg bg-[#002f6c] text-white text-[10.5px] font-bold cursor-pointer"
                                    >
                                      Dividir en 12 meses
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void updateItemInline(it.id, (prev) => ({
                                          ...prev,
                                          meses: distributeQuarterly(it.totalCantidadPrecio),
                                        }))
                                      }
                                      className="px-2.5 py-1 rounded-lg bg-blue-100 text-[#002f6c] text-[10.5px] font-bold cursor-pointer"
                                    >
                                      Trimestral
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void updateItemInline(it.id, (prev) => ({
                                          ...prev,
                                          meses: emptyMonthlySchedule(),
                                        }))
                                      }
                                      className="px-2 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 text-[10.5px] font-bold cursor-pointer"
                                    >
                                      Poner en 0
                                    </button>
                                  </div>
                                </div>

                                <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
                                  {GASTOS_MONTHS.map((m) => (
                                    <div
                                      key={m.key}
                                      className="bg-white rounded-lg border border-blue-200 p-1.5"
                                    >
                                      <label className="block text-[9.5px] font-bold text-slate-500">
                                        {m.shortLabel}
                                      </label>
                                      <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        defaultValue={it.meses[m.key] || ''}
                                        key={`m-${it.id}-${m.key}-${it.meses[m.key]}`}
                                        placeholder="0"
                                        onBlur={(e) => {
                                          const val = round2(Math.max(0, Number(e.target.value) || 0));
                                          if (Math.abs(val - (it.meses[m.key] || 0)) > 0.01) {
                                            void updateItemInline(it.id, (prev) => ({
                                              ...prev,
                                              meses: {
                                                ...prev.meses,
                                                [m.key]: val,
                                              },
                                            }));
                                          }
                                        }}
                                        className="w-full text-[11px] font-bold text-slate-900 focus:outline-none border-b border-transparent focus:border-[#002f6c]"
                                      />
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-900 text-white font-bold text-xs">
                      <td colSpan={3} className="py-3 px-3">
                        SUBTOTAL FILTRADO ({filteredItems.length} requerimiento(s))
                      </td>
                      <td className="py-3 px-3">
                        Bs.{' '}
                        {formatBs(
                          round2(filteredItems.reduce((a, b) => a + b.totalCantidadPrecio, 0))
                        )}
                      </td>
                      <td className="py-3 px-3">
                        Ejecutado: Bs.{' '}
                        {formatBs(round2(filteredItems.reduce((a, b) => a + b.ejecutadoRaw, 0)))}
                      </td>
                      <td className="py-3 px-3 text-right text-amber-300">
                        Bs.{' '}
                        {formatBs(round2(filteredItems.reduce((a, b) => a + b.totalBruto100, 0)))}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VISTA 2: CONSOLIDADO OFICIAL ENDE CORPORACIÓN (100% EDITABLE)       */}
      {/* =================================================================== */}
      {activeTab === 'corporacion' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={consolSystemFilter}
                  onChange={(e) => setConsolSystemFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-[#001e47]"
                >
                  <option value="ALL">Todos los Sistemas Eléctricos ENDE DEORURO</option>
                  {uniqueSistemas.map((sys) => (
                    <option key={sys} value={sys}>
                      {sys}
                    </option>
                  ))}
                </select>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={consolSearch}
                    onChange={(e) => setConsolSearch(e.target.value)}
                    placeholder="Filtrar CCO, código o partida..."
                    className="pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold w-64"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleAddDirectConsolidatedRow()}
                  className="flex items-center gap-1.5 bg-[#002f6c] hover:bg-[#003876] text-white px-3.5 py-2 rounded-xl text-xs font-bold border border-amber-400/60 shadow-sm cursor-pointer"
                  title="Agregar una nueva fila editable directamente al Consolidado Corporación"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-300" />
                  <span>+ Nueva Fila en Consolidado</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir Consolidado</span>
                </button>

                <button
                  type="button"
                  onClick={() => void downloadCorporacionConsolidatedExcel(workspace)}
                  className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-amber-300" />
                  <span>Exportar Libro 5 Hojas (.xlsx)</span>
                </button>
              </div>
            </div>

            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Edit2 className="w-3.5 h-3.5 text-[#002f6c]" />
              <span>
                <b>Consolidado 100% editable:</b> puedes editar directamente los títulos, el{' '}
                <b>CCO</b>, el <b>Centro de Costo</b>, la <b>Partida</b>, cualquiera de los{' '}
                <b>12 meses (ENE–DIC)</b> o escribir directo en <b>Neto 87%</b> o{' '}
                <b>100% PPTO</b> (todo se sincroniza automáticamente con las áreas y gráficos).
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-4 print:shadow-none print:border-none print:p-0">
            <div className="flex items-center justify-between border-b-2 border-[#001e47] pb-3 mb-4">
              <div className="flex items-center gap-3 w-full">
                <img
                  src="/logo_ende_deoruro.png"
                  alt="ENDE DEORURO"
                  className="h-10 w-auto object-contain shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <input
                    type="text"
                    defaultValue={
                      workspace.consolTitle ||
                      `ENDE DEORURO S.A. · PPTO SIST GAST ${workspace.fiscalYear} (CONSOLIDADO CORPORACIÓN)`
                    }
                    key={`ctitle-${workspace.id}-${workspace.consolTitle || workspace.fiscalYear}`}
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      if (val && val !== workspace.consolTitle) {
                        void persistWorkspaceUpdate({
                          ...workspace,
                          consolTitle: val,
                        });
                      }
                    }}
                    className="w-full text-sm sm:text-base font-bold text-[#001e47] uppercase bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#002f6c] focus:outline-none"
                    title="Haz clic para editar el título del Consolidado"
                  />
                  <input
                    type="text"
                    defaultValue={
                      workspace.consolSubtitle ||
                      `${workspace.versionName} · Agrupación automática por Centro de Costo (CCO), Grupo y Partida · Columna final 100% = SUMA(ENE:DIC) / 0.87`
                    }
                    key={`csub-${workspace.id}-${workspace.consolSubtitle || workspace.versionName}`}
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      if (val && val !== workspace.consolSubtitle) {
                        void persistWorkspaceUpdate({
                          ...workspace,
                          consolSubtitle: val,
                        });
                      }
                    }}
                    className="w-full text-[11px] font-semibold text-slate-600 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#002f6c] focus:outline-none mt-0.5"
                    title="Haz clic para editar el subtítulo del Consolidado"
                  />
                </div>
              </div>
            </div>

            {filteredConsolidated.length === 0 ? (
              <div className="text-center py-10 space-y-3">
                <p className="text-xs font-bold text-slate-500">
                  No hay partidas consolidadas para mostrar.
                </p>
                <button
                  type="button"
                  onClick={() => void handleAddDirectConsolidatedRow()}
                  className="inline-flex items-center gap-1.5 bg-[#002f6c] text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer print:hidden"
                >
                  <Plus className="w-4 h-4 text-amber-300" />
                  <span>Agregar Primera Fila al Consolidado</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[10.5px]">
                  <thead>
                    <tr className="bg-[#001e47] text-white uppercase">
                      <th className="p-2 border border-slate-700 text-left">CCO</th>
                      <th className="p-2 border border-slate-700 text-left">Centro de Costo</th>
                      <th className="p-2 border border-slate-700 text-left">Concepto / Cuenta</th>
                      <th className="p-2 border border-slate-700 text-center">Código Corp.</th>
                      {GASTOS_MONTHS.map((m) => (
                        <th key={m.key} className="p-2 border border-slate-700 text-right">
                          {m.shortLabel}
                        </th>
                      ))}
                      <th className="p-2 border border-slate-700 text-right bg-slate-800">
                        Neto 87%
                      </th>
                      <th className="p-2 border border-slate-700 text-right bg-amber-500 text-[#001e47]">
                        100% PPTO {workspace.fiscalYear}
                      </th>
                      <th className="p-2 border border-slate-700 text-center print:hidden">
                        Acción
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredConsolidated.map((row) => (
                      <tr key={row.key} className="hover:bg-blue-50/40">
                        {/* CCO EDITABLE */}
                        <td className="p-1.5 border border-slate-200">
                          <input
                            type="text"
                            maxLength={6}
                            defaultValue={row.cco}
                            key={`rcco-${row.key}-${row.cco}`}
                            onBlur={(e) => {
                              const nextCco = e.target.value.trim();
                              if (nextCco && nextCco !== row.cco) {
                                void handleConsolidatedCenterEdit(row, { cco: nextCco });
                              }
                            }}
                            className="w-14 px-1 py-0.5 rounded border border-transparent hover:border-slate-300 focus:border-[#002f6c] bg-transparent focus:bg-white font-mono font-bold text-[#002f6c] focus:outline-none"
                            title="Editar código CCO"
                          />
                        </td>

                        {/* CENTRO DE COSTO EDITABLE */}
                        <td className="p-1.5 border border-slate-200 min-w-[180px]">
                          <input
                            type="text"
                            defaultValue={row.centroNombre}
                            key={`rcnom-${row.key}-${row.centroNombre}`}
                            onBlur={(e) => {
                              const nextName = e.target.value.trim().toUpperCase();
                              if (nextName && nextName !== row.centroNombre) {
                                void handleConsolidatedCenterEdit(row, {
                                  centroNombre: nextName,
                                });
                              }
                            }}
                            className="w-full px-1 py-0.5 rounded border border-transparent hover:border-slate-300 focus:border-[#002f6c] bg-transparent focus:bg-white font-semibold text-slate-800 focus:outline-none"
                            title="Editar nombre del Centro de Costo"
                          />
                        </td>

                        {/* CONCEPTO / CUENTA EDITABLE */}
                        <td className="p-1.5 border border-slate-200 min-w-[200px]">
                          <select
                            value={row.cnt}
                            onChange={(e) =>
                              void handleConsolidatedPartidaChange(row, e.target.value)
                            }
                            className="w-full px-1 py-0.5 rounded border border-transparent hover:border-slate-300 focus:border-[#002f6c] bg-transparent focus:bg-white font-bold text-slate-900 focus:outline-none cursor-pointer"
                            title="Cambiar Partida / Cuenta"
                          >
                            {workspace.partidas.map((pt) => (
                              <option key={pt.cnt} value={pt.cnt}>
                                {pt.cnt} · {pt.cuenta}
                              </option>
                            ))}
                          </select>
                          <div className="text-[9.5px] text-slate-500 px-1 truncate">
                            Grp {row.grp} · {row.grupoNombre}
                          </div>
                        </td>

                        {/* CÓDIGO CORPORACIÓN 12 DÍGITOS AUTOMÁTICO */}
                        <td className="p-1.5 border border-slate-200 text-center font-mono font-bold text-slate-800 whitespace-nowrap">
                          {row.codigoCorporacion}
                        </td>

                        {/* 12 MESES (ENE..DIC) 100% EDITABLES EN LÍNEA */}
                        {GASTOS_MONTHS.map((m) => (
                          <td key={m.key} className="p-1 border border-slate-200 text-right">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              defaultValue={row.mesesNeto87[m.key] || ''}
                              key={`cm-${row.key}-${m.key}-${row.mesesNeto87[m.key]}`}
                              placeholder="-"
                              onBlur={(e) => {
                                const nextVal = round2(Math.max(0, Number(e.target.value) || 0));
                                if (Math.abs(nextVal - row.mesesNeto87[m.key]) > 0.01) {
                                  void handleConsolidatedMonthEdit(row, m.key, nextVal);
                                }
                              }}
                              className={`w-18 text-right px-1 py-0.5 rounded border border-transparent hover:border-slate-300 focus:border-[#002f6c] bg-transparent focus:bg-white focus:outline-none ${
                                row.mesesNeto87[m.key] > 0
                                  ? 'font-semibold text-slate-900'
                                  : 'text-slate-400'
                              }`}
                              title={`Editar ${m.label} (Neto 87%)`}
                            />
                          </td>
                        ))}

                        {/* TOTAL NETO 87% EDITABLE EN LÍNEA */}
                        <td className="p-1 border border-slate-200 text-right bg-slate-50">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            defaultValue={row.totalNeto87}
                            key={`cnet-${row.key}-${row.totalNeto87}`}
                            onBlur={(e) => {
                              const nextNet = round2(Math.max(0, Number(e.target.value) || 0));
                              if (Math.abs(nextNet - row.totalNeto87) > 0.02) {
                                void handleConsolidatedTotalEdit(row, nextNet);
                              }
                            }}
                            className="w-22 text-right px-1.5 py-0.5 rounded border border-transparent hover:border-slate-300 focus:border-[#002f6c] bg-transparent focus:bg-white font-bold text-slate-900 focus:outline-none"
                            title="Editar Total Neto 87% (reajusta automáticamente los meses)"
                          />
                        </td>

                        {/* 100% PPTO CORPORACIÓN EDITABLE EN LÍNEA */}
                        <td className="p-1 border border-slate-200 text-right bg-amber-50">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            defaultValue={row.totalBruto100}
                            key={`cbrut-${row.key}-${row.totalBruto100}`}
                            onBlur={(e) => {
                              const nextBruto = round2(Math.max(0, Number(e.target.value) || 0));
                              if (Math.abs(nextBruto - row.totalBruto100) > 0.02) {
                                void handleConsolidatedTotalEdit(row, round2(nextBruto * 0.87));
                              }
                            }}
                            className="w-24 text-right px-1.5 py-0.5 rounded border border-transparent hover:border-amber-400 focus:border-[#002f6c] bg-transparent focus:bg-white font-bold text-[#001e47] focus:outline-none"
                            title="Editar 100% PPTO Corporación (recalcula Neto 87% y meses automáticamente)"
                          />
                        </td>

                        {/* ELIMINAR FILA */}
                        <td className="p-1.5 border border-slate-200 text-center print:hidden">
                          <button
                            type="button"
                            onClick={() => void handleDeleteConsolidatedRow(row)}
                            className="p-1 rounded-lg hover:bg-red-100 text-red-600 cursor-pointer"
                            title="Eliminar esta fila consolidada"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#001e47] text-white font-bold">
                      <td colSpan={4} className="p-2.5 border border-slate-700">
                        TOTAL GENERAL CONSOLIDADO ENDE DEORURO S.A.
                      </td>
                      {GASTOS_MONTHS.map((m) => {
                        const mTot = round2(
                          filteredConsolidated.reduce((a, b) => a + b.mesesNeto87[m.key], 0)
                        );
                        return (
                          <td key={m.key} className="p-2 border border-slate-700 text-right">
                            {mTot > 0 ? formatBs(mTot) : '0.00'}
                          </td>
                        );
                      })}
                      <td className="p-2.5 border border-slate-700 text-right">
                        {formatBs(
                          round2(filteredConsolidated.reduce((a, b) => a + b.totalNeto87, 0))
                        )}
                      </td>
                      <td className="p-2.5 border border-slate-700 text-right text-amber-300">
                        {formatBs(
                          round2(filteredConsolidated.reduce((a, b) => a + b.totalBruto100, 0))
                        )}
                      </td>
                      <td className="border border-slate-700 print:hidden" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VISTA 3: ESTADÍSTICAS Y GRÁFICOS EJECUTIVOS                         */}
      {/* =================================================================== */}
      {activeTab === 'estadisticas' && (
        <GastosEstadisticasView
          workspace={workspace}
          computedItems={computedItems}
          versions={versions}
        />
      )}

      {/* =================================================================== */}
      {/* VISTA 4: UNIDADES 100% EDITABLES, TOPES Y PLANILLAS POR ÁREA        */}
      {/* =================================================================== */}
      {activeTab === 'unidades' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-[#001e47]">
                Unidades Organizacionales de ENDE DEORURO (100% Editables) · Topes y Exportación por Área
              </h3>
              <p className="text-xs text-slate-600">
                Puedes editar el nombre, sigla, macro-área, sistema por defecto o tope de cualquier
                unidad, agregar nuevas áreas o eliminarlas.
              </p>
            </div>

            {/* Formulario rápido para crear una nueva Unidad Organizacional */}
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 bg-white p-3 rounded-xl border border-slate-200 text-xs">
              <input
                type="text"
                maxLength={10}
                placeholder="Sigla (ej. PLANTA)"
                value={newUnitCode}
                onChange={(e) => setNewUnitCode(e.target.value.toUpperCase())}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono font-bold"
              />
              <input
                type="text"
                placeholder="Nombre de la Nueva Unidad / Área"
                value={newUnitName}
                onChange={(e) => setNewUnitName(e.target.value)}
                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 font-semibold"
              />
              <select
                value={newUnitMacro}
                onChange={(e) => setNewUnitMacro(e.target.value as GastosMacroArea)}
                className="px-2 py-1.5 rounded-lg border border-slate-300 font-bold"
              >
                <option value="ADM">ADM</option>
                <option value="COM">COM</option>
                <option value="OP">OP</option>
              </select>
              <select
                value={newUnitSistema}
                onChange={(e) => setNewUnitSistema(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-300 font-semibold"
              >
                {uniqueSistemas.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min="0"
                  placeholder="Tope Bs."
                  value={newUnitTope}
                  onChange={(e) => setNewUnitTope(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-bold"
                />
                <button
                  type="button"
                  onClick={() => {
                    const codeClean = newUnitCode.trim().toUpperCase();
                    const nameClean = newUnitName.trim();
                    if (!codeClean || !nameClean) {
                      Swal.fire({
                        icon: 'warning',
                        title: 'Datos incompletos',
                        text: 'Ingresa la sigla y el nombre de la unidad.',
                      });
                      return;
                    }
                    if (workspace.unidades.some((u) => u.code === codeClean)) {
                      Swal.fire({
                        icon: 'warning',
                        title: 'Sigla duplicada',
                        text: `Ya existe una unidad con la sigla ${codeClean}.`,
                      });
                      return;
                    }
                    const nextUnit: GastosOrgUnit = {
                      code: codeClean,
                      name: nameClean,
                      macroArea: newUnitMacro,
                      defaultSistema: newUnitSistema,
                    };
                    const topeVal = Math.max(0, Number(newUnitTope) || 0);
                    setNewUnitCode('');
                    setNewUnitName('');
                    setNewUnitTope('');
                    void persistWorkspaceUpdate({
                      ...workspace,
                      unidades: [...workspace.unidades, nextUnit],
                      topesPorUnidad: {
                        ...workspace.topesPorUnidad,
                        ...(topeVal > 0 ? { [codeClean]: topeVal } : {}),
                      },
                    });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#002f6c] hover:bg-[#003876] text-white font-bold shrink-0 cursor-pointer"
                >
                  + Unidad
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#001e47] text-white uppercase text-[10.5px]">
                  <th className="py-3 px-3">Macro-Área</th>
                  <th className="py-3 px-3">Sigla y Nombre de Unidad (Editable)</th>
                  <th className="py-3 px-3">Sistema por Defecto</th>
                  <th className="py-3 px-3 text-center">Ítems</th>
                  <th className="py-3 px-3 text-right">100% Corp. (Bs.)</th>
                  <th className="py-3 px-3 text-right">Tope Presupuestario</th>
                  <th className="py-3 px-3">Ejecución vs. Tope</th>
                  <th className="py-3 px-3 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {unitSummaries.map(
                  ({ unit, itemsCount, totalBruto100, tope, exceedsTope, pctTope }) => (
                    <tr key={unit.code} className="hover:bg-blue-50/30">
                      <td className="py-2.5 px-3">
                        <select
                          value={unit.macroArea}
                          onChange={(e) => {
                            const nextM = e.target.value as GastosMacroArea;
                            void persistWorkspaceUpdate({
                              ...workspace,
                              unidades: workspace.unidades.map((u) =>
                                u.code === unit.code ? { ...u, macroArea: nextM } : u
                              ),
                            });
                          }}
                          className={`text-[10px] font-bold px-2 py-1 rounded-md border cursor-pointer ${
                            GASTOS_MACRO_AREAS[unit.macroArea].badgeClass
                          }`}
                        >
                          <option value="ADM">ADM</option>
                          <option value="COM">COM</option>
                          <option value="OP">OP</option>
                        </select>
                      </td>

                      <td className="py-2.5 px-3 min-w-[260px]">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={10}
                            defaultValue={unit.code}
                            key={`ucode-${unit.code}`}
                            onBlur={(e) => {
                              const nextCode = e.target.value.trim().toUpperCase();
                              if (!nextCode || nextCode === unit.code) return;
                              if (workspace.unidades.some((u) => u.code === nextCode)) {
                                e.target.value = unit.code;
                                return;
                              }
                              const nextTopes = { ...workspace.topesPorUnidad };
                              if (nextTopes[unit.code] !== undefined) {
                                nextTopes[nextCode] = nextTopes[unit.code];
                                delete nextTopes[unit.code];
                              }
                              void persistWorkspaceUpdate({
                                ...workspace,
                                unidades: workspace.unidades.map((u) =>
                                  u.code === unit.code ? { ...u, code: nextCode } : u
                                ),
                                items: workspace.items.map((it) =>
                                  it.unitCode === unit.code ? { ...it, unitCode: nextCode } : it
                                ),
                                topesPorUnidad: nextTopes,
                              });
                            }}
                            className="w-16 px-1.5 py-1 rounded border border-slate-300 bg-slate-50 font-mono text-[11px] font-bold text-[#002f6c]"
                            title="Editar sigla de la unidad"
                          />
                          <input
                            type="text"
                            defaultValue={unit.name}
                            key={`uname-${unit.code}-${unit.name}`}
                            onBlur={(e) => {
                              const nextName = e.target.value.trim();
                              if (nextName && nextName !== unit.name) {
                                void persistWorkspaceUpdate({
                                  ...workspace,
                                  unidades: workspace.unidades.map((u) =>
                                    u.code === unit.code ? { ...u, name: nextName } : u
                                  ),
                                });
                              }
                            }}
                            className="flex-1 px-2 py-1 rounded border border-transparent hover:border-slate-300 focus:border-[#002f6c] bg-transparent focus:bg-white font-bold text-slate-900 focus:outline-none"
                            title="Editar nombre de la unidad"
                          />
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        <select
                          value={unit.defaultSistema}
                          onChange={(e) => {
                            const nextSys = e.target.value;
                            void persistWorkspaceUpdate({
                              ...workspace,
                              unidades: workspace.unidades.map((u) =>
                                u.code === unit.code ? { ...u, defaultSistema: nextSys } : u
                              ),
                            });
                          }}
                          className="px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700"
                        >
                          {uniqueSistemas.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-2.5 px-3 text-center font-bold">{itemsCount}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-[#002f6c]">
                        {formatBs(totalBruto100)}
                      </td>

                      <td className="py-2.5 px-3 text-right">
                        <input
                          type="number"
                          min={0}
                          step="100"
                          defaultValue={tope || ''}
                          key={`tope-${unit.code}-${tope}`}
                          placeholder="Sin tope"
                          onBlur={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            if (val !== tope) {
                              void persistWorkspaceUpdate({
                                ...workspace,
                                topesPorUnidad: {
                                  ...workspace.topesPorUnidad,
                                  [unit.code]: val,
                                },
                              });
                            }
                          }}
                          className="w-28 text-right px-2 py-1 rounded-lg border border-slate-300 text-xs font-bold focus:outline-none focus:border-[#002f6c]"
                        />
                      </td>

                      <td className="py-2.5 px-3 min-w-[140px]">
                        {tope <= 0 ? (
                          <span className="text-[10px] text-slate-400">Sin tope fijado</span>
                        ) : (
                          <div>
                            <div className="flex justify-between text-[10px] font-bold mb-1">
                              <span className={exceedsTope ? 'text-red-700' : 'text-emerald-800'}>
                                {pctTope}%
                              </span>
                              {exceedsTope && (
                                <span className="text-red-700 font-bold">¡Excedido!</span>
                              )}
                            </div>
                            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className={`h-full ${
                                  exceedsTope ? 'bg-red-600' : 'bg-emerald-600'
                                }`}
                                style={{ width: `${Math.min(100, pctTope)}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openNewItemModal(unit.code, unit.macroArea)}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#002f6c] font-bold text-[11px] border border-blue-200 cursor-pointer"
                          >
                            + Gasto
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void downloadAreaUnitExcel(workspace, { unitCode: unit.code })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-bold text-[11px] border border-emerald-300 cursor-pointer"
                            title={`Descargar Excel individual para ${unit.name}`}
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Excel</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (workspace.unidades.length <= 1) return;
                              const ask = await Swal.fire({
                                icon: 'warning',
                                title: `¿Eliminar unidad ${unit.name}?`,
                                text:
                                  itemsCount > 0
                                    ? `Tiene ${itemsCount} gasto(s) asociados que conservarán la sigla ${unit.code}.`
                                    : 'Se quitará del catálogo de unidades.',
                                showCancelButton: true,
                                confirmButtonColor: '#dc2626',
                                confirmButtonText: 'Eliminar',
                                cancelButtonText: 'Cancelar',
                              });
                              if (!ask.isConfirmed) return;
                              void persistWorkspaceUpdate({
                                ...workspace,
                                unidades: workspace.unidades.filter((u) => u.code !== unit.code),
                              });
                            }}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-red-100 text-red-700 cursor-pointer"
                            title="Eliminar unidad"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VISTA 5: CATÁLOGOS CCO Y PARTIDAS 100% EDITABLES                    */}
      {/* =================================================================== */}
      {activeTab === 'catalogos' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <h3 className="text-sm font-bold text-[#001e47]">
                Regla de Cálculo IVA (87% Neto vs. 100% Facturado para ENDE Corporación)
              </h3>
              <p className="text-xs text-slate-600">
                En el modelo corporativo, las hojas ADM/COM/OP registran el valor neto (87%) y la
                hoja final divide entre 0.87 para obtener el 100%. Puedes alternar la base cuando lo
                requieras.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={workspace.taxMode}
                onChange={(e) =>
                  void persistWorkspaceUpdate({
                    ...workspace,
                    taxMode: e.target.value as GastosWorkspace['taxMode'],
                  })
                }
                className="px-3.5 py-2.5 rounded-xl border-2 border-[#002f6c] bg-blue-50 text-xs font-bold text-[#001e47] cursor-pointer"
              >
                <option value="NETO_87_A_100">
                  Cargar al 87% Neto → Calcular 100% Corp. (/ 0.87) [Estándar Excel]
                </option>
                <option value="FACTURADO_100">
                  Cargar al 100% Facturado → Calcular 87% Neto (× 0.87)
                </option>
              </select>

              {versions.length > 1 && (
                <button
                  type="button"
                  onClick={() => void handleDeleteCurrentVersion()}
                  className="px-3 py-2.5 rounded-xl border border-red-300 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold cursor-pointer"
                >
                  Eliminar esta versión
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Catálogo de Centros de Costo (CCO) 100% Editable */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 bg-[#001e47] text-white border-b-2 border-amber-400">
                <h4 className="text-xs font-bold uppercase">
                  Centros de Costo (CCO) · 100% Editables ({workspace.centros.length})
                </h4>
                <p className="text-[10.5px] text-blue-200">
                  Edita Macro-Área, Sistema, Nombre de Centro o Código CCO, o elimina/crea centros.
                </p>
              </div>

              <div className="p-3 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
                <input
                  type="text"
                  placeholder="Sistema (ej. EUCALIPTUS)"
                  value={newCenterSistema}
                  onChange={(e) => setNewCenterSistema(e.target.value)}
                  className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                />
                <select
                  value={newCenterArea}
                  onChange={(e) => setNewCenterArea(e.target.value as GastosMacroArea)}
                  className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                >
                  <option value="ADM">ADM</option>
                  <option value="COM">COM</option>
                  <option value="OP">OP</option>
                </select>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="CCO (61831)"
                  value={newCenterCco}
                  onChange={(e) => setNewCenterCco(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCenterSistema.trim() || !newCenterCco.trim()) return;
                    const sysUp = newCenterSistema.trim().toUpperCase();
                    const nextCenter: GastosCostCenter = {
                      id: `cc-${Date.now()}`,
                      sistema: sysUp,
                      macroArea: newCenterArea,
                      cco: newCenterCco.trim(),
                      centroNombre:
                        newCenterNombre.trim().toUpperCase() || `${newCenterArea} ${sysUp}`,
                    };
                    setNewCenterSistema('');
                    setNewCenterCco('');
                    setNewCenterNombre('');
                    void persistWorkspaceUpdate({
                      ...workspace,
                      centros: [...workspace.centros, nextCenter],
                    });
                  }}
                  className="bg-[#002f6c] hover:bg-[#003876] text-white font-bold rounded-lg px-3 py-1.5 cursor-pointer"
                >
                  + Agregar
                </button>
              </div>

              <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-200 text-xs">
                {workspace.centros.map((c) => (
                  <div key={c.id} className="p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <select
                          value={c.macroArea}
                          onChange={(e) => {
                            const nextArea = e.target.value as GastosMacroArea;
                            void persistWorkspaceUpdate({
                              ...workspace,
                              centros: workspace.centros.map((x) =>
                                x.id === c.id ? { ...x, macroArea: nextArea } : x
                              ),
                            });
                          }}
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded border cursor-pointer ${
                            GASTOS_MACRO_AREAS[c.macroArea].badgeClass
                          }`}
                        >
                          <option value="ADM">ADM</option>
                          <option value="COM">COM</option>
                          <option value="OP">OP</option>
                        </select>

                        <input
                          type="text"
                          defaultValue={c.sistema}
                          key={`csys-${c.id}-${c.sistema}`}
                          onBlur={(e) => {
                            const val = e.target.value.trim().toUpperCase();
                            if (val && val !== c.sistema) {
                              void persistWorkspaceUpdate({
                                ...workspace,
                                centros: workspace.centros.map((x) =>
                                  x.id === c.id ? { ...x, sistema: val } : x
                                ),
                              });
                            }
                          }}
                          className="flex-1 font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#002f6c] focus:outline-none"
                          title="Editar nombre del Sistema"
                        />
                      </div>

                      <input
                        type="text"
                        defaultValue={c.centroNombre}
                        key={`cnom-${c.id}-${c.centroNombre}`}
                        onBlur={(e) => {
                          const val = e.target.value.trim().toUpperCase();
                          if (val && val !== c.centroNombre) {
                            void persistWorkspaceUpdate({
                              ...workspace,
                              centros: workspace.centros.map((x) =>
                                x.id === c.id ? { ...x, centroNombre: val } : x
                              ),
                            });
                          }
                        }}
                        className="w-full text-[11px] text-slate-600 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-400 focus:outline-none"
                        title="Editar descripción del Centro de Costo"
                      />
                    </div>

                    <input
                      type="text"
                      maxLength={6}
                      defaultValue={c.cco}
                      key={`ccco-${c.id}-${c.cco}`}
                      onBlur={(e) => {
                        const val = e.target.value.trim();
                        if (val && val !== c.cco) {
                          void persistWorkspaceUpdate({
                            ...workspace,
                            centros: workspace.centros.map((x) =>
                              x.id === c.id ? { ...x, cco: val } : x
                            ),
                          });
                        }
                      }}
                      className="w-20 text-center font-mono font-bold px-2 py-1 rounded-lg border border-slate-300 bg-amber-50/50 text-[#001e47]"
                      title="Código CCO editable"
                    />

                    <button
                      type="button"
                      onClick={() => {
                        if (workspace.centros.length <= 1) return;
                        void persistWorkspaceUpdate({
                          ...workspace,
                          centros: workspace.centros.filter((x) => x.id !== c.id),
                        });
                      }}
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-red-100 text-red-700 cursor-pointer"
                      title="Eliminar Centro de Costo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Catálogo de Partidas / Cuentas Corporativas 100% Editable */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 bg-[#001e47] text-white border-b-2 border-amber-400">
                <h4 className="text-xs font-bold uppercase">
                  Partidas y Cuentas Corporativas · 100% Editables ({workspace.partidas.length})
                </h4>
                <p className="text-[10.5px] text-blue-200">
                  Edita Código CNT, Nombre, Grupo (52..61) o haz clic en ADM/COM/OP para activar o
                  desactivar áreas.
                </p>
              </div>

              <div className="p-3 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
                <input
                  type="text"
                  maxLength={6}
                  placeholder="CNT (39950)"
                  value={newPartidaCnt}
                  onChange={(e) => setNewPartidaCnt(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold"
                />
                <input
                  type="text"
                  placeholder="Nombre de Cuenta"
                  value={newPartidaCuenta}
                  onChange={(e) => setNewPartidaCuenta(e.target.value)}
                  className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                />
                <select
                  value={newPartidaGrp}
                  onChange={(e) => {
                    const g = e.target.value;
                    setNewPartidaGrp(g);
                    if (GRUPO_NAMES_MAP[g]) setNewPartidaGrupo(GRUPO_NAMES_MAP[g]);
                  }}
                  className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                >
                  {Object.keys(GRUPO_NAMES_MAP).map((g) => (
                    <option key={g} value={g}>
                      Grp {g}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (!newPartidaCnt.trim() || !newPartidaCuenta.trim()) return;
                    const nextPt: GastosAccountPartida = {
                      cnt: newPartidaCnt.trim(),
                      cuenta: newPartidaCuenta.trim().toUpperCase(),
                      grp: newPartidaGrp,
                      grupo: newPartidaGrupo,
                      areas: ['ADM', 'COM', 'OP'],
                    };
                    setNewPartidaCnt('');
                    setNewPartidaCuenta('');
                    void persistWorkspaceUpdate({
                      ...workspace,
                      partidas: [
                        ...workspace.partidas.filter((p) => p.cnt !== nextPt.cnt),
                        nextPt,
                      ].sort((a, b) => a.cuenta.localeCompare(b.cuenta)),
                    });
                  }}
                  className="bg-[#002f6c] hover:bg-[#003876] text-white font-bold rounded-lg px-3 py-1.5 cursor-pointer"
                >
                  + Cuenta
                </button>
              </div>

              <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-200 text-xs">
                {workspace.partidas.map((pt) => (
                  <div key={pt.cnt} className="p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          maxLength={6}
                          defaultValue={pt.cnt}
                          key={`pcnt-${pt.cnt}`}
                          onBlur={(e) => {
                            const nextCnt = e.target.value.trim();
                            if (!nextCnt || nextCnt === pt.cnt) return;
                            if (workspace.partidas.some((x) => x.cnt === nextCnt)) {
                              e.target.value = pt.cnt;
                              return;
                            }
                            void persistWorkspaceUpdate({
                              ...workspace,
                              partidas: workspace.partidas.map((x) =>
                                x.cnt === pt.cnt ? { ...x, cnt: nextCnt } : x
                              ),
                              items: workspace.items.map((it) =>
                                it.cnt === pt.cnt ? { ...it, cnt: nextCnt } : it
                              ),
                            });
                          }}
                          className="w-16 px-1.5 py-0.5 rounded border border-slate-300 bg-slate-50 font-mono font-bold text-[#002f6c]"
                          title="Editar código CNT de 5 dígitos"
                        />

                        <input
                          type="text"
                          defaultValue={pt.cuenta}
                          key={`pname-${pt.cnt}-${pt.cuenta}`}
                          onBlur={(e) => {
                            const nextCuenta = e.target.value.trim().toUpperCase();
                            if (nextCuenta && nextCuenta !== pt.cuenta) {
                              void persistWorkspaceUpdate({
                                ...workspace,
                                partidas: workspace.partidas.map((x) =>
                                  x.cnt === pt.cnt ? { ...x, cuenta: nextCuenta } : x
                                ),
                              });
                            }
                          }}
                          className="flex-1 font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#002f6c] focus:outline-none"
                          title="Editar nombre de la Cuenta"
                        />
                      </div>

                      <div className="flex items-center gap-1.5">
                        <select
                          value={pt.grp}
                          onChange={(e) => {
                            const g = e.target.value;
                            void persistWorkspaceUpdate({
                              ...workspace,
                              partidas: workspace.partidas.map((x) =>
                                x.cnt === pt.cnt
                                  ? { ...x, grp: g, grupo: GRUPO_NAMES_MAP[g] || x.grupo }
                                  : x
                              ),
                            });
                          }}
                          className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-slate-700 cursor-pointer"
                        >
                          {Object.keys(GRUPO_NAMES_MAP).map((g) => (
                            <option key={g} value={g}>
                              Grupo {g}
                            </option>
                          ))}
                        </select>
                        <span className="text-[10px] text-slate-500 truncate">{pt.grupo}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {(['ADM', 'COM', 'OP'] as GastosMacroArea[]).map((a) => {
                        const active = pt.areas.includes(a);
                        return (
                          <button
                            key={a}
                            type="button"
                            onClick={() => {
                              const nextAreas = active
                                ? pt.areas.filter((x) => x !== a)
                                : [...pt.areas, a];
                              if (nextAreas.length === 0) return;
                              void persistWorkspaceUpdate({
                                ...workspace,
                                partidas: workspace.partidas.map((x) =>
                                  x.cnt === pt.cnt ? { ...x, areas: nextAreas } : x
                                ),
                              });
                            }}
                            className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded border cursor-pointer ${
                              active
                                ? GASTOS_MACRO_AREAS[a].badgeClass
                                : 'bg-slate-100 text-slate-400 border-slate-200 opacity-60'
                            }`}
                            title={`Activar/desactivar cuenta en ${a}`}
                          >
                            {a}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => {
                          if (workspace.partidas.length <= 1) return;
                          void persistWorkspaceUpdate({
                            ...workspace,
                            partidas: workspace.partidas.filter((x) => x.cnt !== pt.cnt),
                          });
                        }}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-red-100 text-red-700 cursor-pointer ml-1"
                        title="Eliminar Partida"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL GUIADO DE REGISTRO / EDICIÓN DE GASTO E ÍTEM MENSUAL          */}
      {/* =================================================================== */}
      {showItemModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto print:hidden">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-4xl w-full overflow-hidden my-auto">
            <div className="bg-[#001e47] text-white px-6 py-4 flex items-center justify-between border-b-2 border-amber-400">
              <div>
                <h3 className="text-sm sm:text-base font-bold uppercase flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>
                    {editingItemId
                      ? 'Editar Requerimiento de Gasto'
                      : 'Registrar Nuevo Gasto por Área · ENDE DEORURO'}
                  </span>
                </h3>
                <p className="text-[11px] text-blue-200 mt-0.5">
                  Código Corporación automático:{' '}
                  <span className="font-mono font-bold text-amber-300">
                    {formLiveCodePreview.codigo12}
                  </span>{' '}
                  ({formLiveCodePreview.centroNombre} · Grp {formLiveCodePreview.grp})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowItemModal(false)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveItemForm(e)}
              className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    1. Unidad / Área ENDE DEORURO *
                  </label>
                  <select
                    value={formUnitCode}
                    onChange={(e) => handleUnitChangeInForm(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900"
                  >
                    {workspace.unidades.map((u) => (
                      <option key={u.code} value={u.code}>
                        [{u.macroArea}] {u.name} ({u.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    2. Sistema / Centro (CCO {formLiveCodePreview.cco}) *
                  </label>
                  <select
                    value={formSistema}
                    onChange={(e) => setFormSistema(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900"
                  >
                    {uniqueSistemas.map((sys) => (
                      <option key={sys} value={sys}>
                        {sys}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    3. Macro-Área Planilla *
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['ADM', 'COM', 'OP'] as GastosMacroArea[]).map((mKey) => (
                      <button
                        key={mKey}
                        type="button"
                        onClick={() => setFormMacroArea(mKey)}
                        className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                          formMacroArea === mKey
                            ? 'bg-[#002f6c] text-white border-amber-400'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {mKey}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    4. Partida / Cuenta Presupuestaria (CNT) *
                  </label>
                  <select
                    value={formCnt}
                    onChange={(e) => setFormCnt(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-amber-50/40 text-xs font-bold text-[#001e47]"
                  >
                    {workspace.partidas.map((pt) => (
                      <option key={pt.cnt} value={pt.cnt}>
                        {pt.cnt} · {pt.cuenta} (Grupo {pt.grp})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Tipo de Proceso
                  </label>
                  <select
                    value={formProceso}
                    onChange={(e) =>
                      setFormProceso(e.target.value as GastosBudgetItem['proceso'])
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                  >
                    <option value="NUEVO">NUEVO</option>
                    <option value="RECURRENTE">RECURRENTE</option>
                    <option value="CONTINUIDAD">CONTINUIDAD</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    5. Descripción de la Actividad / Requerimiento *
                  </label>
                  <input
                    type="text"
                    required
                    value={formDescripcion}
                    onChange={(e) => setFormDescripcion(e.target.value)}
                    placeholder="Ej. Mantenimiento preventivo de computadoras / Adquisición de EPP..."
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Detalle del Ítem Específico
                  </label>
                  <input
                    type="text"
                    value={formItem}
                    onChange={(e) => setFormItem(e.target.value)}
                    placeholder="Ej. Baterías UPS, botines dieléctricos, servicio anual..."
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5 bg-blue-50/60 border border-blue-200 rounded-2xl p-3.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    6. Cantidad *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={formCantidad}
                    onChange={(e) => setFormCantidad(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-blue-300 bg-white text-xs font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    7. Precio Unitario (Bs.) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={formPrecio}
                    onChange={(e) => setFormPrecio(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-blue-300 bg-white text-xs font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    Total Ítem (Cant × P/Unit)
                  </label>
                  <div className="px-3 py-2 rounded-xl bg-white border border-blue-200 text-xs font-bold text-[#001e47]">
                    Bs. {formatBs(formExpectedTotal)}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-amber-800 mb-1">
                    100% PPTO Corporación
                  </label>
                  <div className="px-3 py-2 rounded-xl bg-[#001e47] text-amber-300 text-xs font-bold">
                    Bs.{' '}
                    {formatBs(
                      workspace.taxMode === 'NETO_87_A_100'
                        ? round2(formExpectedTotal / 0.87)
                        : formExpectedTotal
                    )}
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#002f6c]" />
                    <span className="text-xs font-bold uppercase text-[#001e47]">
                      8. Programación Mensual ({workspace.fiscalYear})
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        Math.abs(formDiff) <= 0.05
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      Suma Ene–Dic: Bs. {formatBs(formMonthsSum)}
                      {Math.abs(formDiff) > 0.05 ? ` (Falta/Dif: Bs. ${formatBs(formDiff)})` : ' ✓'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFormMeses(distributeEqually12Months(formExpectedTotal))}
                      className="px-2.5 py-1 rounded-lg bg-[#002f6c] hover:bg-[#003876] text-white text-[11px] font-bold cursor-pointer"
                    >
                      12 meses iguales
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormMeses(distributeQuarterly(formExpectedTotal))}
                      className="px-2.5 py-1 rounded-lg bg-blue-100 hover:bg-blue-200 text-[#002f6c] text-[11px] font-bold cursor-pointer"
                    >
                      Trimestral
                    </button>
                    <div className="inline-flex items-center bg-white border border-slate-300 rounded-lg overflow-hidden">
                      <select
                        value={formSingleMonth}
                        onChange={(e) => setFormSingleMonth(e.target.value as GastosMonthKey)}
                        className="px-2 py-1 text-[11px] font-bold bg-transparent focus:outline-none"
                      >
                        {GASTOS_MONTHS.map((m) => (
                          <option key={m.key} value={m.key}>
                            {m.shortLabel}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setFormMeses(assignSingleMonth(formExpectedTotal, formSingleMonth))
                        }
                        className="px-2.5 py-1 bg-amber-400 hover:bg-amber-300 text-[#001e47] text-[11px] font-bold cursor-pointer"
                      >
                        Todo a este mes
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFormMeses(emptyMonthlySchedule())}
                      className="px-2 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-bold cursor-pointer"
                    >
                      Limpiar
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
                  {GASTOS_MONTHS.map((m) => (
                    <div key={m.key} className="bg-white border border-slate-200 rounded-xl p-2">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">
                        {m.shortLabel}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={formMeses[m.key] || ''}
                        placeholder="0.00"
                        onChange={(e) =>
                          setFormMeses((prev) => ({
                            ...prev,
                            [m.key]: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full mt-0.5 text-xs font-bold text-slate-900 focus:outline-none border-b border-transparent focus:border-[#002f6c]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 bg-emerald-50/60 border border-emerald-200 rounded-2xl p-3.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-emerald-900 mb-1">
                    9. Monto Ejecutado / Comprado Real (Bs.)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={formMontoEjecutado}
                      onChange={(e) => setFormMontoEjecutado(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white text-xs font-bold text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setFormMontoEjecutado(String(formExpectedTotal))}
                      className="px-2.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      100%
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-emerald-900 mb-1">
                    N° Orden de Compra / Contrato (Opcional)
                  </label>
                  <input
                    type="text"
                    value={formOrdenCompra}
                    onChange={(e) => setFormOrdenCompra(e.target.value)}
                    placeholder="Ej. OC-OP-029/2027"
                    className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white text-xs font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-emerald-900 mb-1">
                    % Avance de Ejecución
                  </label>
                  <div className="px-3 py-2 rounded-xl bg-white border border-emerald-200 text-xs font-bold text-emerald-900">
                    {formExpectedTotal > 0
                      ? `${round2(((Number(formMontoEjecutado) || 0) / formExpectedTotal) * 100)}% ejecutado`
                      : '0% ejecutado'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Solicitante / Responsable Área
                  </label>
                  <input
                    type="text"
                    value={formSolicitante}
                    onChange={(e) => setFormSolicitante(e.target.value)}
                    placeholder="Nombre o Jefatura solicitante"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Justificación Técnica / Observaciones para Corporación
                  </label>
                  <input
                    type="text"
                    value={formJustificacion}
                    onChange={(e) => setFormJustificacion(e.target.value)}
                    placeholder="Motivo operativo o respaldo técnico de la partida..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowItemModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-2 bg-gradient-to-r from-[#003876] to-[#002f6c] hover:from-[#004b93] hover:to-[#003876] text-white px-6 py-2.5 rounded-xl text-xs font-bold shadow-lg border border-amber-400/60 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-amber-300" />
                  <span>{editingItemId ? 'Guardar Cambios' : 'Registrar en Presupuesto'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
