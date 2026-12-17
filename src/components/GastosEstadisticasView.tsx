'use client';

import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  PieChart,
  TrendingUp,
  Award,
  Printer,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Building2,
  Layers,
  GitCompare,
  ShoppingCart,
  Target,
  Flame,
} from 'lucide-react';
import {
  GASTOS_MACRO_AREAS,
  GASTOS_MONTHS,
  GASTOS_TAHOMA_FONT,
  GastosComputedItem,
  GastosMacroArea,
  GastosWorkspace,
  GastosWorkspaceSummaryMeta,
  formatBs,
  round2,
} from '@/lib/gastosTypes';
import { downloadEstadisticasEjecutivasExcel } from '@/lib/gastosExcel';

interface GastosEstadisticasViewProps {
  workspace: GastosWorkspace;
  computedItems: GastosComputedItem[];
  versions: GastosWorkspaceSummaryMeta[];
}

const MACRO_COLORS: Record<
  GastosMacroArea,
  { hex: string; bg: string; text: string; light: string }
> = {
  OP: { hex: '#1d4ed8', bg: 'bg-blue-600', text: 'text-blue-900', light: 'bg-blue-50' },
  ADM: { hex: '#7e22ce', bg: 'bg-purple-600', text: 'text-purple-900', light: 'bg-purple-50' },
  COM: { hex: '#059669', bg: 'bg-emerald-600', text: 'text-emerald-900', light: 'bg-emerald-50' },
};

const GROUP_LABELS: Record<string, { short: string; color: string }> = {
  '52': { short: '52 · Contratación de Servicios', color: 'bg-[#003876]' },
  '54': { short: '54 · Materiales, Repuestos y Combustibles', color: 'bg-blue-600' },
  '55': { short: '55 · Ropa de Trabajo, EPP y Personal', color: 'bg-amber-500' },
  '57': { short: '57 · Servicios Generales y Mantenimiento', color: 'bg-purple-600' },
  '59': { short: '59 · Tributos y Aportes (Tarifa Dignidad)', color: 'bg-emerald-600' },
  '61': { short: '61 · Otros Gastos y Ajustes', color: 'bg-slate-600' },
};

function getExecutionBadge(pct: number): {
  label: string;
  shortLabel: string;
  badgeClass: string;
  barClass: string;
} {
  if (pct >= 75) {
    return {
      label: 'SÍ EJECUTA (Alta Ejecución)',
      shortLabel: 'SÍ EJECUTA',
      badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      barClass: 'bg-emerald-600',
    };
  }
  if (pct >= 30) {
    return {
      label: 'EJECUCIÓN PARCIAL / EN PROCESO',
      shortLabel: 'PARCIAL',
      badgeClass: 'bg-amber-100 text-amber-950 border-amber-300',
      barClass: 'bg-amber-500',
    };
  }
  if (pct > 0) {
    return {
      label: 'BAJA EJECUCIÓN (Rezagada)',
      shortLabel: 'BAJA EJECUCIÓN',
      badgeClass: 'bg-red-100 text-red-900 border-red-300',
      barClass: 'bg-red-500',
    };
  }
  return {
    label: 'NO EJECUTA (0% Comprado)',
    shortLabel: 'SIN EJECUTAR',
    badgeClass: 'bg-red-100 text-red-900 border-red-300',
    barClass: 'bg-slate-300',
  };
}

export default function GastosEstadisticasView({
  workspace,
  computedItems,
  versions,
}: GastosEstadisticasViewProps) {
  const [filterMacro, setFilterMacro] = useState<GastosMacroArea | 'ALL'>('ALL');
  const [filterSistema, setFilterSistema] = useState<string>('ALL');
  const [metricBase, setMetricBase] = useState<'BRUTO_100' | 'NETO_87'>('BRUTO_100');
  const [sortAreasBy, setSortAreasBy] = useState<'EJECUTADO' | 'PRESUPUESTADO'>('EJECUTADO');
  const [selectedUnitSpotlight, setSelectedUnitSpotlight] = useState<string>('ALL');
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);

  const uniqueSistemas = useMemo(
    () => Array.from(new Set(workspace.centros.map((c) => c.sistema))),
    [workspace.centros]
  );

  const scopedItems = useMemo(() => {
    return computedItems.filter((it) => {
      if (filterMacro !== 'ALL' && it.macroArea !== filterMacro) return false;
      if (filterSistema !== 'ALL' && it.sistema !== filterSistema) return false;
      return true;
    });
  }, [computedItems, filterMacro, filterSistema]);

  const itemPlanned = (it: GastosComputedItem): number =>
    metricBase === 'BRUTO_100' ? it.totalBruto100 : it.totalNeto87;

  const itemExecuted = (it: GastosComputedItem): number =>
    metricBase === 'BRUTO_100' ? it.ejecutadoBruto100 : it.ejecutadoNeto87;

  const itemMonthAmount = (
    it: GastosComputedItem,
    monthKey: (typeof GASTOS_MONTHS)[number]['key']
  ): number => {
    const net = it.mesesNeto87[monthKey] || 0;
    return metricBase === 'BRUTO_100' ? round2(net / 0.87) : net;
  };

  // =========================================================================
  // MOTOR DE RESPUESTAS EJECUTIVAS:
  // 1. ¿QUÉ ÁREA COMPRA MÁS?
  // 2. ¿SÍ EJECUTA O NO EJECUTA?
  // 3. ¿EN QUÉ GASTA MÁS (GENERAL Y CADA ÁREA)?
  // =========================================================================
  const stats = useMemo(() => {
    const grandTotal = round2(scopedItems.reduce((acc, it) => acc + itemPlanned(it), 0));
    const grandExecuted = round2(scopedItems.reduce((acc, it) => acc + itemExecuted(it), 0));
    const grandPending = round2(Math.max(0, grandTotal - grandExecuted));
    const globalExecPct = grandTotal > 0 ? round2((grandExecuted / grandTotal) * 100) : 0;
    const grandBruto = round2(scopedItems.reduce((acc, it) => acc + it.totalBruto100, 0));
    const avgMonthly = round2(grandTotal / 12);

    // RADIOGRAFÍA COMPLETA POR UNIDAD / ÁREA DE ENDE DEORURO
    const unitMap = new Map<
      string,
      {
        code: string;
        name: string;
        macroArea: GastosMacroArea;
        planned: number;
        executed: number;
        netoPlanned: number;
        brutoPlanned: number;
        count: number;
        executedItemsCount: number;
        rubrosMap: Map<string, { cnt: string; cuenta: string; planned: number; executed: number }>;
        biggestItem: { desc: string; item: string; amount: number; executed: number } | null;
      }
    >();

    for (const it of scopedItems) {
      const pVal = itemPlanned(it);
      const eVal = itemExecuted(it);
      const cur = unitMap.get(it.unitCode) || {
        code: it.unitCode,
        name: it.unitName,
        macroArea: it.macroArea,
        planned: 0,
        executed: 0,
        netoPlanned: 0,
        brutoPlanned: 0,
        count: 0,
        executedItemsCount: 0,
        rubrosMap: new Map(),
        biggestItem: null,
      };

      cur.planned = round2(cur.planned + pVal);
      cur.executed = round2(cur.executed + eVal);
      cur.netoPlanned = round2(cur.netoPlanned + it.totalNeto87);
      cur.brutoPlanned = round2(cur.brutoPlanned + it.totalBruto100);
      cur.count += 1;
      if (eVal > 0) cur.executedItemsCount += 1;

      const rEntry = cur.rubrosMap.get(it.cnt) || {
        cnt: it.cnt,
        cuenta: it.cuentaNombre,
        planned: 0,
        executed: 0,
      };
      rEntry.planned = round2(rEntry.planned + pVal);
      rEntry.executed = round2(rEntry.executed + eVal);
      cur.rubrosMap.set(it.cnt, rEntry);

      const refVal = eVal > 0 ? eVal : pVal;
      if (!cur.biggestItem || refVal > cur.biggestItem.amount) {
        cur.biggestItem = {
          desc: it.descripcion,
          item: it.item,
          amount: pVal,
          executed: eVal,
        };
      }

      unitMap.set(it.unitCode, cur);
    }

    const areaProfiles = Array.from(unitMap.values()).map((u) => {
      const pending = round2(Math.max(0, u.planned - u.executed));
      const execPct = u.planned > 0 ? round2((u.executed / u.planned) * 100) : 0;
      const shareOfCompanyPlanned = grandTotal > 0 ? round2((u.planned / grandTotal) * 100) : 0;
      const shareOfCompanyExecuted =
        grandExecuted > 0 ? round2((u.executed / grandExecuted) * 100) : 0;

      const tope = Number(workspace.topesPorUnidad[u.code] || 0);
      const comparedTope = workspace.taxMode === 'NETO_87_A_100' ? u.netoPlanned : u.brutoPlanned;
      const exceedsTope = tope > 0 && comparedTope > tope + 0.05;
      const pctOfTope = tope > 0 ? round2((comparedTope / tope) * 100) : 0;

      // Top rubros en los que más gasta esta área específica
      const topRubros = Array.from(u.rubrosMap.values())
        .sort((a, b) => (b.executed || b.planned) - (a.executed || a.planned))
        .map((r) => ({
          ...r,
          pctWithinArea: u.planned > 0 ? round2((r.planned / u.planned) * 100) : 0,
        }));

      return {
        ...u,
        pending,
        execPct,
        execBadge: getExecutionBadge(execPct),
        shareOfCompanyPlanned,
        shareOfCompanyExecuted,
        tope,
        exceedsTope,
        pctOfTope,
        topRubros,
        mainRubro: topRubros[0] || null,
      };
    });

    // Ordenar áreas según lo que el usuario quiera ver: Quién COMPRA/EJECUTA más vs Quién PRESUPUESTA más
    const areasRankedByPurchases = [...areaProfiles].sort(
      (a, b) => b.executed - a.executed || b.planned - a.planned
    );
    const areasRankedByBudget = [...areaProfiles].sort(
      (a, b) => b.planned - a.planned || b.executed - a.executed
    );
    const displayedAreas =
      sortAreasBy === 'EJECUTADO' ? areasRankedByPurchases : areasRankedByBudget;

    const topBuyerArea =
      grandExecuted > 0 ? areasRankedByPurchases[0] : areasRankedByBudget[0];
    const bestExecutorArea = [...areaProfiles]
      .filter((a) => a.planned > 0)
      .sort((a, b) => b.execPct - a.execPct || b.executed - a.executed)[0];
    const laggingAreasCount = areaProfiles.filter((a) => a.execPct < 30).length;

    // RANKING DE PARTIDAS / RUBROS: ¿EN QUÉ SE GASTA MÁS EN TODA LA EMPRESA?
    const partidaMap = new Map<
      string,
      {
        cnt: string;
        cuenta: string;
        grp: string;
        planned: number;
        executed: number;
        count: number;
        unitsSet: Set<string>;
      }
    >();
    for (const it of scopedItems) {
      const cur = partidaMap.get(it.cnt) || {
        cnt: it.cnt,
        cuenta: it.cuentaNombre,
        grp: it.grp,
        planned: 0,
        executed: 0,
        count: 0,
        unitsSet: new Set<string>(),
      };
      cur.planned = round2(cur.planned + itemPlanned(it));
      cur.executed = round2(cur.executed + itemExecuted(it));
      cur.count += 1;
      cur.unitsSet.add(it.unitCode);
      partidaMap.set(it.cnt, cur);
    }

    const topPartidas = Array.from(partidaMap.values())
      .map((p) => ({
        cnt: p.cnt,
        cuenta: p.cuenta,
        grp: p.grp,
        planned: p.planned,
        executed: p.executed,
        pending: round2(Math.max(0, p.planned - p.executed)),
        count: p.count,
        unitsCount: p.unitsSet.size,
        pctPlanned: grandTotal > 0 ? round2((p.planned / grandTotal) * 100) : 0,
        pctExecutedShare:
          grandExecuted > 0 ? round2((p.executed / grandExecuted) * 100) : 0,
        execPct: p.planned > 0 ? round2((p.executed / p.planned) * 100) : 0,
      }))
      .sort((a, b) =>
        sortAreasBy === 'EJECUTADO' && grandExecuted > 0
          ? b.executed - a.executed || b.planned - a.planned
          : b.planned - a.planned
      );

    const topSpendPartida = topPartidas[0] || null;

    // Serie Mensual Apilada (ADM + COM + OP)
    const monthlySeries = GASTOS_MONTHS.map((m) => {
      let adm = 0;
      let com = 0;
      let op = 0;
      for (const it of scopedItems) {
        const val = itemMonthAmount(it, m.key);
        if (it.macroArea === 'ADM') adm += val;
        else if (it.macroArea === 'COM') com += val;
        else op += val;
      }
      adm = round2(adm);
      com = round2(com);
      op = round2(op);
      const total = round2(adm + com + op);
      const pct = grandTotal > 0 ? round2((total / grandTotal) * 100) : 0;
      return { ...m, adm, com, op, total, pct };
    });

    const maxMonthVal = Math.max(...monthlySeries.map((m) => m.total), 1);
    const activeMonths = monthlySeries.filter((m) => m.total > 0);
    const peakMonth =
      activeMonths.length > 0
        ? [...activeMonths].sort((a, b) => b.total - a.total)[0]
        : monthlySeries[0];

    // Macro-Áreas (ADM, COM, OP) con su % de ejecución real
    const byMacro = (['OP', 'ADM', 'COM'] as GastosMacroArea[]).map((area) => {
      const list = scopedItems.filter((it) => it.macroArea === area);
      const planned = round2(list.reduce((acc, it) => acc + itemPlanned(it), 0));
      const executed = round2(list.reduce((acc, it) => acc + itemExecuted(it), 0));
      const pct = grandTotal > 0 ? round2((planned / grandTotal) * 100) : 0;
      const execPct = planned > 0 ? round2((executed / planned) * 100) : 0;
      return {
        area,
        label: GASTOS_MACRO_AREAS[area].shortLabel,
        count: list.length,
        planned,
        executed,
        pct,
        execPct,
        color: MACRO_COLORS[area],
      };
    });

    // Grupos Presupuestarios (52..61)
    const groupMap = new Map<
      string,
      { grp: string; nombre: string; planned: number; executed: number; count: number }
    >();
    for (const it of scopedItems) {
      const cur = groupMap.get(it.grp) || {
        grp: it.grp,
        nombre: GROUP_LABELS[it.grp]?.short || `${it.grp} · ${it.grupoNombre}`,
        planned: 0,
        executed: 0,
        count: 0,
      };
      cur.planned = round2(cur.planned + itemPlanned(it));
      cur.executed = round2(cur.executed + itemExecuted(it));
      cur.count += 1;
      groupMap.set(it.grp, cur);
    }
    const byGroup = Array.from(groupMap.values())
      .map((g) => ({
        ...g,
        pct: grandTotal > 0 ? round2((g.planned / grandTotal) * 100) : 0,
        execPct: g.planned > 0 ? round2((g.executed / g.planned) * 100) : 0,
        barColor: GROUP_LABELS[g.grp]?.color || 'bg-[#002f6c]',
      }))
      .sort((a, b) => b.planned - a.planned);

    return {
      grandTotal,
      grandExecuted,
      grandPending,
      globalExecPct,
      grandBruto,
      avgMonthly,
      displayedAreas,
      areaProfiles,
      topBuyerArea,
      bestExecutorArea,
      laggingAreasCount,
      topPartidas,
      topSpendPartida,
      monthlySeries,
      maxMonthVal,
      peakMonth,
      byMacro,
      byGroup,
    };
  }, [scopedItems, metricBase, sortAreasBy, workspace.topesPorUnidad, workspace.taxMode]);

  const donutSegments = useMemo(() => {
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let offsetAcc = 0;
    return stats.byMacro.map((seg) => {
      const dash = (seg.pct / 100) * circumference;
      const item = {
        ...seg,
        radius,
        circumference,
        strokeDasharray: `${dash} ${Math.max(0, circumference - dash)}`,
        strokeDashoffset: -offsetAcc,
      };
      offsetAcc += dash;
      return item;
    });
  }, [stats.byMacro]);

  const spotlightArea = useMemo(() => {
    if (selectedUnitSpotlight === 'ALL') return null;
    return stats.areaProfiles.find((a) => a.code === selectedUnitSpotlight) || null;
  }, [selectedUnitSpotlight, stats.areaProfiles]);

  const spotlightItems = useMemo(() => {
    if (!spotlightArea) return [];
    return scopedItems
      .filter((i) => i.unitCode === spotlightArea.code)
      .sort((a, b) => itemExecuted(b) - itemExecuted(a) || itemPlanned(b) - itemPlanned(a));
  }, [spotlightArea, scopedItems, metricBase]);

  return (
    <div className="space-y-5" style={{ fontFamily: GASTOS_TAHOMA_FONT }}>
      {/* BARRA DE CONTROLES Y EXPORTACIÓN */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase text-[#001e47] flex items-center gap-1.5 mr-1">
            <BarChart3 className="w-4 h-4 text-amber-500" />
            <span>Control de Compras y Ejecución:</span>
          </span>

          <select
            value={filterMacro}
            onChange={(e) => {
              setFilterMacro(e.target.value as GastosMacroArea | 'ALL');
              setSelectedUnitSpotlight('ALL');
            }}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-[#001e47] cursor-pointer"
          >
            <option value="ALL">Toda la Empresa (ADM + COM + OP)</option>
            <option value="ADM">Solo Administración (ADM)</option>
            <option value="COM">Solo Comercial (COM)</option>
            <option value="OP">Solo Operación y Distribución (OP)</option>
          </select>

          <select
            value={filterSistema}
            onChange={(e) => setFilterSistema(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
          >
            <option value="ALL">Todos los Sistemas Eléctricos</option>
            {uniqueSistemas.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-slate-300 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setMetricBase('BRUTO_100')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                metricBase === 'BRUTO_100'
                  ? 'bg-[#002f6c] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              100% Corporación
            </button>
            <button
              type="button"
              onClick={() => setMetricBase('NETO_87')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                metricBase === 'NETO_87'
                  ? 'bg-[#002f6c] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              87% Neto
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void downloadEstadisticasEjecutivasExcel(workspace)}
            className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm cursor-pointer"
            title="Descargar Excel con Ranking de Quién Compra Más, Ejecución Real y En Qué Gasta Cada Área"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-amber-300" />
            <span>Excel Estadístico</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 bg-[#002f6c] hover:bg-[#003876] text-white px-4 py-2 rounded-xl text-xs font-bold border border-amber-400/50 shadow-sm cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-amber-300" />
            <span>Imprimir Informe</span>
          </button>
        </div>
      </div>

      {/* CABECERA SOLO PARA IMPRESIÓN OFICIAL */}
      <div className="hidden print:flex items-center justify-between border-b-2 border-[#001e47] pb-3 mb-4">
        <div className="flex items-center gap-3">
          <img
            src="/logo_ende_deoruro.png"
            alt="ENDE DEORURO"
            className="h-11 w-auto object-contain"
          />
          <div>
            <h2 className="text-base font-bold uppercase text-[#001e47]">
              ENDE DEORURO S.A. · DIAGNÓSTICO DE COMPRAS, EJECUCIÓN Y GASTO POR ÁREA{' '}
              {workspace.fiscalYear}
            </h2>
            <p className="text-xs font-semibold text-slate-600">
              {workspace.versionName} · Quién compra más, nivel de ejecución real y en qué gasta cada
              unidad
            </p>
          </div>
        </div>
        <div className="text-right text-[10px] font-bold text-slate-600">
          EMISIÓN: {new Date().toLocaleDateString('es-BO')}
        </div>
      </div>

      {scopedItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
          <BarChart3 className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            No hay gastos registrados en este filtro para calcular estadísticas.
          </p>
        </div>
      ) : (
        <>
          {/* =============================================================== */}
          {/* LAS 3 RESPUESTAS EJECUTIVAS DIRECTAS ARRIBA DEL TODO            */}
          {/* =============================================================== */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* RESPUESTA 1: ¿QUÉ ÁREA COMPRA MÁS? */}
            <div className="bg-gradient-to-br from-[#001e47] to-[#003876] text-white rounded-2xl p-5 border-2 border-amber-400/70 shadow-md flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider bg-amber-400/20 text-amber-300 px-2.5 py-0.5 rounded-full border border-amber-400/40">
                    1. ¿Qué Área Compra Más?
                  </span>
                  <ShoppingCart className="w-5 h-5 text-amber-300" />
                </div>
                {stats.topBuyerArea && (
                  <>
                    <h3 className="text-base sm:text-lg font-bold text-white mt-2.5 leading-snug">
                      {stats.topBuyerArea.name}{' '}
                      <span className="text-amber-300 text-xs">({stats.topBuyerArea.code})</span>
                    </h3>
                    <div className="mt-2 space-y-0.5">
                      <p className="text-lg font-bold text-amber-300">
                        Comprado / Ejecutado: Bs. {formatBs(stats.topBuyerArea.executed)}
                      </p>
                      <p className="text-xs text-blue-100">
                        Presupuestado: <b>Bs. {formatBs(stats.topBuyerArea.planned)}</b> (
                        {stats.topBuyerArea.shareOfCompanyPlanned}% de toda la empresa)
                      </p>
                    </div>
                  </>
                )}
              </div>
              {stats.topBuyerArea?.mainRubro && (
                <p className="text-[11px] text-blue-200 mt-3 pt-2.5 border-t border-white/15">
                  Su principal compra:{' '}
                  <b className="text-white">{stats.topBuyerArea.mainRubro.cuenta}</b>
                </p>
              )}
            </div>

            {/* RESPUESTA 2: ¿SÍ EJECUTA O NO EJECUTA? */}
            <div className="bg-white rounded-2xl p-5 border-2 border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-900 px-2.5 py-0.5 rounded-full border border-emerald-300">
                    2. ¿Sí Ejecuta su Presupuesto?
                  </span>
                  <Target className="w-5 h-5 text-emerald-700" />
                </div>

                <div className="flex items-baseline gap-2.5 mt-2.5">
                  <span
                    className={`text-2xl font-bold ${
                      stats.globalExecPct >= 75
                        ? 'text-emerald-700'
                        : stats.globalExecPct >= 30
                        ? 'text-amber-700'
                        : 'text-red-700'
                    }`}
                  >
                    {stats.globalExecPct}%
                  </span>
                  <span className="text-xs font-bold text-slate-700">
                    Ejecutado Global (Bs. {formatBs(stats.grandExecuted)})
                  </span>
                </div>

                <div className="h-3 bg-slate-200 rounded-full overflow-hidden mt-2">
                  <div
                    className={`h-full rounded-full ${
                      stats.globalExecPct >= 75
                        ? 'bg-emerald-600'
                        : stats.globalExecPct >= 30
                        ? 'bg-amber-500'
                        : 'bg-red-600'
                    }`}
                    style={{ width: `${Math.min(100, stats.globalExecPct)}%` }}
                  />
                </div>
                <p className="text-xs text-slate-600 mt-2">
                  Saldo pendiente sin ejecutar:{' '}
                  <b className="text-slate-900">Bs. {formatBs(stats.grandPending)}</b>
                </p>
              </div>

              <div className="text-[11px] text-slate-600 mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                <span>
                  Mejor ejecución:{' '}
                  <b className="text-emerald-800">
                    {stats.bestExecutorArea
                      ? `${stats.bestExecutorArea.code} (${stats.bestExecutorArea.execPct}%)`
                      : '—'}
                  </b>
                </span>
                {stats.laggingAreasCount > 0 && (
                  <span className="text-red-700 font-bold">
                    {stats.laggingAreasCount} área(s) &lt; 30%
                  </span>
                )}
              </div>
            </div>

            {/* RESPUESTA 3: ¿EN QUÉ GASTA MÁS? */}
            <div className="bg-white rounded-2xl p-5 border-2 border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider bg-amber-100 text-amber-950 px-2.5 py-0.5 rounded-full border border-amber-300">
                    3. ¿En Qué Gasta Más?
                  </span>
                  <Flame className="w-5 h-5 text-amber-600" />
                </div>

                {stats.topSpendPartida && (
                  <>
                    <h3 className="text-sm sm:text-base font-bold text-[#001e47] mt-2.5 leading-snug">
                      {stats.topSpendPartida.cuenta}
                    </h3>
                    <p className="text-xs font-mono font-bold text-slate-500">
                      Cuenta {stats.topSpendPartida.cnt} · Grupo {stats.topSpendPartida.grp}
                    </p>
                    <div className="mt-2 space-y-0.5">
                      <p className="text-base font-bold text-slate-900">
                        Presupuestado: Bs. {formatBs(stats.topSpendPartida.planned)}{' '}
                        <span className="text-xs text-amber-700">
                          ({stats.topSpendPartida.pctPlanned}%)
                        </span>
                      </p>
                      <p className="text-xs font-bold text-emerald-800">
                        Comprado Real: Bs. {formatBs(stats.topSpendPartida.executed)} (
                        {stats.topSpendPartida.execPct}% ejecutado)
                      </p>
                    </div>
                  </>
                )}
              </div>
              {stats.topPartidas[1] && (
                <p className="text-[11px] text-slate-500 mt-3 pt-2.5 border-t border-slate-100 truncate">
                  2° mayor gasto: <b className="text-slate-800">{stats.topPartidas[1].cuenta}</b> (
                  {stats.topPartidas[1].pctPlanned}%)
                </p>
              )}
            </div>
          </div>

          {/* =============================================================== */}
          {/* GRÁFICOS VISUALES PRINCIPALES:                                  */}
          {/* IZQUIERDA: BARRAS COMPARATIVAS POR ÁREA (COMPRA Y EJECUCIÓN)    */}
          {/* DERECHA: TORTA / ANILLO DE RUBROS (¿EN QUÉ SE GASTA MÁS?)       */}
          {/* =============================================================== */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* GRÁFICO 1: BARRAS COMPARATIVAS POR ÁREA (7 COLUMNAS) */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#001e47] flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#002f6c]" />
                    <span>Gráfico Comparativo por Área: Presupuesto vs. Compras Ejecutadas</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Comparación visual de qué unidad pide más y cuánto ejecutó realmente.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-bold">
                  <span className="inline-flex items-center gap-1.5 text-[#002f6c]">
                    <span className="w-3 h-3 rounded-sm bg-[#002f6c] inline-block" />
                    Presupuestado
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <span className="w-3 h-3 rounded-sm bg-emerald-500 inline-block" />
                    Comprado Real
                  </span>
                </div>
              </div>

              <div className="space-y-3.5 pt-1">
                {(() => {
                  const topAreasChart = stats.displayedAreas.slice(0, 8);
                  const maxAreaVal = Math.max(
                    ...topAreasChart.map((a) => Math.max(a.planned, a.executed)),
                    1
                  );
                  return topAreasChart.map((area) => {
                    const plannedPctWidth = Math.max(3, (area.planned / maxAreaVal) * 100);
                    const execPctWidth =
                      area.executed > 0 ? Math.max(3, (area.executed / maxAreaVal) * 100) : 0;

                    return (
                      <div
                        key={area.code}
                        onClick={() =>
                          setSelectedUnitSpotlight(
                            selectedUnitSpotlight === area.code ? 'ALL' : area.code
                          )
                        }
                        className="space-y-1.5 cursor-pointer group p-2 rounded-xl hover:bg-slate-50 transition"
                      >
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-bold text-slate-900 truncate group-hover:text-[#002f6c]">
                            {area.name}{' '}
                            <span className="text-[10.5px] text-slate-500">({area.code})</span>
                          </span>
                          <span
                            className={`text-[10.5px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${area.execBadge.badgeClass}`}
                          >
                            {area.execPct}% ejecutado
                          </span>
                        </div>

                        {/* Barra 1: Presupuestado */}
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-3.5 bg-slate-100 rounded-md overflow-hidden">
                            <div
                              className="h-full bg-[#002f6c] rounded-md transition-all"
                              style={{ width: `${plannedPctWidth}%` }}
                            />
                          </div>
                          <span className="w-28 text-right text-[10.5px] font-bold text-[#001e47] shrink-0">
                            Bs. {formatBs(area.planned)}
                          </span>
                        </div>

                        {/* Barra 2: Comprado / Ejecutado Real */}
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-3.5 bg-slate-100 rounded-md overflow-hidden">
                            <div
                              className={`h-full rounded-md transition-all ${
                                area.execPct >= 75
                                  ? 'bg-emerald-500'
                                  : area.execPct >= 30
                                  ? 'bg-amber-500'
                                  : 'bg-red-500'
                              }`}
                              style={{ width: `${execPctWidth}%` }}
                            />
                          </div>
                          <span className="w-28 text-right text-[10.5px] font-bold text-emerald-800 shrink-0">
                            Bs. {formatBs(area.executed)}
                          </span>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>

            {/* GRÁFICO 2: TORTA / ANILLO SVG DE "¿EN QUÉ SE GASTA MÁS?" (5 COLUMNAS) */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4">
              <div>
                <h3 className="text-sm font-bold text-[#001e47] flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-amber-500" />
                  <span>Gráfico Circular: ¿En Qué Se Gasta Más?</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Proporción visual de los principales rubros del presupuesto.
                </p>
              </div>

              {(() => {
                const palette = [
                  '#002f6c',
                  '#f59e0b',
                  '#059669',
                  '#7e22ce',
                  '#0284c7',
                  '#dc2626',
                  '#64748b',
                ];
                const top6 = stats.topPartidas.slice(0, 6);
                const restSum = round2(
                  stats.topPartidas.slice(6).reduce((acc, x) => acc + x.planned, 0)
                );
                const slices = [
                  ...top6.map((p, idx) => ({
                    key: p.cnt,
                    label: p.cuenta,
                    amount: p.planned,
                    pct: p.pctPlanned,
                    color: palette[idx % palette.length],
                  })),
                  ...(restSum > 0
                    ? [
                        {
                          key: 'OTROS',
                          label: 'Otras Partidas Menores',
                          amount: restSum,
                          pct:
                            stats.grandTotal > 0
                              ? round2((restSum / stats.grandTotal) * 100)
                              : 0,
                          color: palette[6],
                        },
                      ]
                    : []),
                ];

                const r = 54;
                const circ = 2 * Math.PI * r;
                let accOffset = 0;

                return (
                  <>
                    <div className="relative w-44 h-44 mx-auto">
                      <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                        <circle
                          cx="70"
                          cy="70"
                          r={r}
                          fill="transparent"
                          stroke="#f1f5f9"
                          strokeWidth="22"
                        />
                        {slices.map((s) => {
                          const dash = (s.pct / 100) * circ;
                          const node = (
                            <circle
                              key={s.key}
                              cx="70"
                              cy="70"
                              r={r}
                              fill="transparent"
                              stroke={s.color}
                              strokeWidth="22"
                              strokeDasharray={`${dash} ${Math.max(0, circ - dash)}`}
                              strokeDashoffset={-accOffset}
                            />
                          );
                          accOffset += dash;
                          return node;
                        })}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                        <span className="text-[9.5px] font-bold uppercase text-slate-500">
                          Rubro #1
                        </span>
                        <span className="text-sm font-bold text-[#001e47]">
                          {slices[0]?.pct || 0}%
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      {slices.map((s) => (
                        <div
                          key={s.key}
                          className="flex items-center justify-between text-[11px] gap-2 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200/80"
                        >
                          <span className="flex items-center gap-2 font-bold text-slate-800 truncate">
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: s.color }}
                            />
                            <span className="truncate">{s.label}</span>
                          </span>
                          <span className="font-bold text-[#001e47] whitespace-nowrap">
                            {s.pct}% · Bs. {formatBs(s.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>

          {/* =============================================================== */}
          {/* BLOQUE PRINCIPAL: RADIOGRAFÍA ÁREA POR ÁREA                     */}
          {/* (¿QUIÉN COMPRA MÁS, SÍ EJECUTA Y EN QUÉ GASTA CADA ÁREA?)       */}
          {/* =============================================================== */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#001e47] flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-[#002f6c]" />
                  <span>
                    Radiografía por Área: ¿Quién Compra Más, Si Ejecuta y En Qué Gasta Más?
                  </span>
                </h3>
                <p className="text-xs text-slate-600">
                  Haz clic en cualquier área para abrir su lupa detallada de compras, o cambia el
                  orden del ranking a la derecha.
                </p>
              </div>

              <div className="inline-flex rounded-xl border border-slate-300 bg-white p-0.5 print:hidden">
                <button
                  type="button"
                  onClick={() => setSortAreasBy('EJECUTADO')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                    sortAreasBy === 'EJECUTADO'
                      ? 'bg-[#002f6c] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ordenar por Compras Ejecutadas
                </button>
                <button
                  type="button"
                  onClick={() => setSortAreasBy('PRESUPUESTADO')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                    sortAreasBy === 'PRESUPUESTADO'
                      ? 'bg-[#002f6c] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ordenar por Presupuesto
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#001e47] text-white uppercase text-[10.5px] border-b-2 border-amber-400">
                    <th className="py-3 px-3">#</th>
                    <th className="py-3 px-3">Área / Unidad ENDE DEORURO</th>
                    <th className="py-3 px-3 text-right">Presupuestado</th>
                    <th className="py-3 px-3 text-right">Comprado Real (Ejecutado)</th>
                    <th className="py-3 px-3">¿Sí Ejecuta? (% y Saldo)</th>
                    <th className="py-3 px-3">¿En Qué Gasta Más esta Área?</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {stats.displayedAreas.map((u, idx) => {
                    const isSelected = selectedUnitSpotlight === u.code;
                    return (
                      <tr
                        key={u.code}
                        onClick={() =>
                          setSelectedUnitSpotlight(isSelected ? 'ALL' : u.code)
                        }
                        className={`cursor-pointer transition align-top ${
                          isSelected ? 'bg-amber-50/80' : 'hover:bg-blue-50/40'
                        }`}
                        title="Haz clic para ver el detalle completo de compras de esta área"
                      >
                        <td className="py-3 px-3 font-bold text-slate-500">
                          {idx === 0 ? (
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-400 text-[#001e47] font-bold text-[11px]">
                              1°
                            </span>
                          ) : (
                            `${idx + 1}°`
                          )}
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded border ${
                                GASTOS_MACRO_AREAS[u.macroArea].badgeClass
                              }`}
                            >
                              {u.macroArea}
                            </span>
                            <span className="font-bold text-slate-900">{u.name}</span>
                          </div>
                          <div className="text-[10.5px] text-slate-500 mt-0.5">
                            Código <b>{u.code}</b> · {u.count} requerimiento(s) ·{' '}
                            <b>{u.shareOfCompanyPlanned}%</b> del presupuesto empresa
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="font-bold text-slate-800">
                            Bs. {formatBs(u.planned)}
                          </div>
                          {u.tope > 0 && (
                            <div
                              className={`text-[10px] font-bold ${
                                u.exceedsTope ? 'text-red-700' : 'text-slate-500'
                              }`}
                            >
                              Tope: {formatBs(u.tope)} ({u.pctOfTope}%)
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="font-bold text-emerald-800 text-xs">
                            Bs. {formatBs(u.executed)}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {u.shareOfCompanyExecuted}% de las compras reales
                          </div>
                        </td>

                        <td className="py-3 px-3 min-w-[190px]">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${u.execBadge.badgeClass}`}
                            >
                              {u.execBadge.shortLabel} · {u.execPct}%
                            </span>
                          </div>
                          <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${u.execBadge.barClass}`}
                              style={{ width: `${Math.min(100, u.execPct)}%` }}
                            />
                          </div>
                          <div className="text-[10px] text-slate-500 mt-1">
                            Sin ejecutar: <b className="text-slate-700">Bs. {formatBs(u.pending)}</b>
                          </div>
                        </td>

                        <td className="py-3 px-3 max-w-[320px]">
                          <div className="space-y-1">
                            {u.topRubros.slice(0, 2).map((r, rIdx) => (
                              <div key={r.cnt} className="text-[11px] leading-snug">
                                <span className="font-bold text-[#002f6c]">
                                  {rIdx + 1}° {r.cuenta}
                                </span>{' '}
                                <span className="text-slate-600 font-semibold">
                                  ({r.pctWithinArea}% · Bs. {formatBs(r.planned)})
                                </span>
                              </div>
                            ))}
                            {u.biggestItem && (
                              <div className="text-[10px] text-slate-500 truncate pt-0.5">
                                Compra mayor: <i>{u.biggestItem.item}</i>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* LUPA DETALLADA AL HACER CLIC EN UN ÁREA ESPECÍFICA */}
            {spotlightArea && (
              <div className="p-5 bg-amber-50/70 border-t-2 border-amber-400 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase bg-[#001e47] text-amber-300 px-2.5 py-0.5 rounded-full">
                      Lupa de Compras del Área Seleccionada
                    </span>
                    <h4 className="text-sm font-bold text-[#001e47] mt-1">
                      {spotlightArea.name} ({spotlightArea.code}) — Ejecución:{' '}
                      {spotlightArea.execPct}% (Comprado: Bs. {formatBs(spotlightArea.executed)} de
                      Bs. {formatBs(spotlightArea.planned)})
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedUnitSpotlight('ALL')}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer print:hidden"
                  >
                    Cerrar lupa
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {spotlightItems.map((it) => (
                    <div
                      key={it.id}
                      className="bg-white rounded-xl border border-amber-300/80 p-3 flex items-start justify-between gap-3 shadow-sm"
                    >
                      <div className="min-w-0">
                        <div className="text-[10.5px] font-bold text-[#002f6c]">
                          {it.cnt} · {it.cuentaNombre}
                        </div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5">
                          {it.descripcion}
                        </div>
                        <div className="text-[11px] text-slate-600">Ítem: {it.item}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-emerald-800">
                          Ejec: Bs. {formatBs(itemExecuted(it))}
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          Ppto: Bs. {formatBs(itemPlanned(it))} ({it.porcentajeEjecucion}%)
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* =============================================================== */}
          {/* RANKING DETALLADO: ¿EN QUÉ SE GASTA MÁS EN TODA LA EMPRESA?     */}
          {/* =============================================================== */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3.5">
              <div>
                <h3 className="text-sm font-bold text-[#001e47] flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-500" />
                  <span>Ranking General: ¿En Qué Rubros / Partidas Se Gasta Más?</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Comparativo entre monto presupuestado (barra gris/azul) y compras reales
                  ejecutadas (barra verde).
                </p>
              </div>

              <div className="space-y-3">
                {stats.topPartidas.slice(0, 10).map((pt, idx) => {
                  const maxRef = Math.max(...stats.topPartidas.map((x) => x.planned), 1);
                  const plannedWidth = Math.max(4, (pt.planned / maxRef) * 100);
                  const execWithinPlanned = Math.min(100, pt.execPct);

                  return (
                    <div
                      key={pt.cnt}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-bold text-slate-900 truncate">
                          <span className="text-amber-700 mr-1.5">#{idx + 1}</span>
                          <span className="font-mono text-[#002f6c] mr-1.5">{pt.cnt}</span>
                          {pt.cuenta}
                        </span>
                        <span className="text-[11px] font-bold text-slate-600 shrink-0">
                          {pt.pctPlanned}% del total
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between text-[11px] gap-2">
                        <span className="text-slate-700">
                          Presupuestado: <b>Bs. {formatBs(pt.planned)}</b> ({pt.unitsCount} área(s))
                        </span>
                        <span className="text-emerald-800 font-bold">
                          Comprado: Bs. {formatBs(pt.executed)} ({pt.execPct}%)
                        </span>
                      </div>

                      <div className="h-2.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-200 rounded-full overflow-hidden"
                          style={{ width: `${plannedWidth}%` }}
                        >
                          <div
                            className="h-full bg-emerald-600 rounded-full"
                            style={{ width: `${execWithinPlanned}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Donut Macro-Áreas + Grupos Presupuestarios con su % de Ejecución */}
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3.5">
                <h3 className="text-sm font-bold text-[#001e47] flex items-center gap-2">
                  <PieChart className="w-4 h-4 text-purple-700" />
                  <span>Compras y Ejecución por Macro-Área (OP vs. ADM vs. COM)</span>
                </h3>

                <div className="flex flex-col sm:flex-row items-center gap-5">
                  <div className="relative w-36 h-36 shrink-0">
                    <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                      <circle
                        cx="70"
                        cy="70"
                        r="56"
                        fill="transparent"
                        stroke="#e2e8f0"
                        strokeWidth="18"
                      />
                      {donutSegments.map((seg) => (
                        <circle
                          key={seg.area}
                          cx="70"
                          cy="70"
                          r={seg.radius}
                          fill="transparent"
                          stroke={seg.color.hex}
                          strokeWidth="18"
                          strokeDasharray={seg.strokeDasharray}
                          strokeDashoffset={seg.strokeDashoffset}
                        />
                      ))}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                      <span className="text-[10px] font-bold uppercase text-slate-500">
                        Ejecutado
                      </span>
                      <span className="text-sm font-bold text-emerald-800">
                        {stats.globalExecPct}%
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 w-full space-y-2">
                    {stats.byMacro.map((m) => (
                      <div
                        key={m.area}
                        className={`p-2.5 rounded-xl border border-slate-200 ${m.color.light}`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className={`flex items-center gap-1.5 ${m.color.text}`}>
                            <span className={`w-2.5 h-2.5 rounded-full ${m.color.bg}`} />
                            {m.label}
                          </span>
                          <span className="text-slate-900">{m.pct}% del ppto.</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] mt-1">
                          <span className="font-semibold text-slate-700">
                            Ppto: Bs. {formatBs(m.planned)}
                          </span>
                          <span className="font-bold text-emerald-800">
                            Ejec: Bs. {formatBs(m.executed)} ({m.execPct}%)
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                <h3 className="text-sm font-bold text-[#001e47] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#002f6c]" />
                  <span>Gasto por Grupo Presupuestario (Materiales, Servicios, EPP...)</span>
                </h3>
                <div className="space-y-2.5">
                  {stats.byGroup.map((g) => (
                    <div key={g.grp} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800 truncate pr-2">{g.nombre}</span>
                        <span className="font-bold text-[#001e47] whitespace-nowrap">
                          Bs. {formatBs(g.planned)} ({g.pct}%) ·{' '}
                          <span className="text-emerald-700">Ejec {g.execPct}%</span>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden border border-slate-200">
                        <div
                          className={`h-full rounded-full ${g.barColor}`}
                          style={{ width: `${Math.max(2, g.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* =============================================================== */}
          {/* CURVA MENSUAL DE GASTOS PROGRAMADOS (ENE - DIC)                 */}
          {/* =============================================================== */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#001e47] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#002f6c]" />
                  <span>Curva Mensual de Gastos {workspace.fiscalYear} (Enero – Diciembre)</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Mes de mayor desembolso programado: <b>{stats.peakMonth.label}</b> (Bs.{' '}
                  {formatBs(stats.peakMonth.total)} · {stats.peakMonth.pct}%)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-blue-600 inline-block" />
                  OP
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-purple-600 inline-block" />
                  ADM
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-emerald-600 inline-block" />
                  COM
                </span>
              </div>
            </div>

            {hoveredMonthIdx !== null && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-bold text-[#001e47]">
                  {stats.monthlySeries[hoveredMonthIdx].label}: Bs.{' '}
                  {formatBs(stats.monthlySeries[hoveredMonthIdx].total)} (
                  {stats.monthlySeries[hoveredMonthIdx].pct}%)
                </div>
                <div className="flex gap-3 text-[11px] font-semibold">
                  <span className="text-blue-800">
                    OP: Bs. {formatBs(stats.monthlySeries[hoveredMonthIdx].op)}
                  </span>
                  <span className="text-purple-800">
                    ADM: Bs. {formatBs(stats.monthlySeries[hoveredMonthIdx].adm)}
                  </span>
                  <span className="text-emerald-800">
                    COM: Bs. {formatBs(stats.monthlySeries[hoveredMonthIdx].com)}
                  </span>
                </div>
              </div>
            )}

            <div className="pt-3">
              <div className="grid grid-cols-12 gap-1.5 sm:gap-2.5 items-end h-44 border-b-2 border-slate-300 px-1 relative">
                {stats.monthlySeries.map((m, idx) => {
                  const totalHeightPct =
                    stats.maxMonthVal > 0 ? Math.max(0, (m.total / stats.maxMonthVal) * 100) : 0;
                  const opShare = m.total > 0 ? (m.op / m.total) * 100 : 0;
                  const admShare = m.total > 0 ? (m.adm / m.total) * 100 : 0;
                  const comShare = m.total > 0 ? (m.com / m.total) * 100 : 0;
                  const isPeak = m.key === stats.peakMonth.key && m.total > 0;

                  return (
                    <div
                      key={m.key}
                      onMouseEnter={() => setHoveredMonthIdx(idx)}
                      onMouseLeave={() => setHoveredMonthIdx(null)}
                      className="h-full flex flex-col justify-end items-center cursor-pointer"
                    >
                      {m.total > 0 && (
                        <span className="text-[9.5px] font-bold mb-1 text-slate-600">
                          {m.pct}%
                        </span>
                      )}
                      <div
                        className={`w-full max-w-[42px] rounded-t-lg overflow-hidden flex flex-col-reverse ${
                          isPeak ? 'ring-2 ring-amber-400' : ''
                        }`}
                        style={{
                          height: m.total > 0 ? `${Math.max(4, totalHeightPct)}%` : '3px',
                          backgroundColor: m.total > 0 ? undefined : '#e2e8f0',
                        }}
                      >
                        {m.op > 0 && (
                          <div className="bg-blue-600 w-full" style={{ height: `${opShare}%` }} />
                        )}
                        {m.adm > 0 && (
                          <div
                            className="bg-purple-600 w-full"
                            style={{ height: `${admShare}%` }}
                          />
                        )}
                        {m.com > 0 && (
                          <div
                            className="bg-emerald-600 w-full"
                            style={{ height: `${comShare}%` }}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-12 gap-1.5 sm:gap-2.5 px-1 pt-2 text-center">
                {stats.monthlySeries.map((m) => (
                  <div key={m.key}>
                    <div className="text-[10.5px] font-bold text-[#001e47]">{m.shortLabel}</div>
                    <div className="text-[9px] text-slate-500 font-semibold truncate">
                      {m.total > 0 ? formatBs(m.total) : '0'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* COMPARATIVO ENTRE VERSIONES SI EXISTEN 2 O MÁS */}
          {versions.length > 1 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-[#001e47] flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-[#002f6c]" />
                <span>Comparativo entre Versiones / Actualizaciones Guardadas</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {versions.map((v) => {
                  const isCurrent = v.id === workspace.id;
                  const diff = round2(stats.grandBruto - v.totalBruto100);
                  return (
                    <div
                      key={v.id}
                      className={`p-3.5 rounded-xl border ${
                        isCurrent
                          ? 'bg-blue-50/70 border-[#002f6c]'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#001e47] truncate">
                          {v.versionName}
                        </span>
                        {isCurrent && (
                          <span className="text-[9.5px] font-bold bg-[#002f6c] text-white px-2 py-0.5 rounded-full">
                            Actual
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-slate-900 mt-1">
                        100% Corp.: Bs. {formatBs(isCurrent ? stats.grandBruto : v.totalBruto100)}
                      </p>
                      {!isCurrent && (
                        <p className="text-[10.5px] font-bold text-slate-600 mt-1">
                          Diferencia: {diff >= 0 ? '+' : ''}Bs. {formatBs(diff)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
