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

const MACRO_COLORS: Record<GastosMacroArea, { hex: string; bg: string; text: string; light: string }> = {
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

export default function GastosEstadisticasView({
  workspace,
  computedItems,
  versions,
}: GastosEstadisticasViewProps) {
  const [filterMacro, setFilterMacro] = useState<GastosMacroArea | 'ALL'>('ALL');
  const [filterSistema, setFilterSistema] = useState<string>('ALL');
  const [metricBase, setMetricBase] = useState<'BRUTO_100' | 'NETO_87'>('BRUTO_100');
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

  const itemAmount = (it: GastosComputedItem): number =>
    metricBase === 'BRUTO_100' ? it.totalBruto100 : it.totalNeto87;

  const itemMonthAmount = (it: GastosComputedItem, monthKey: (typeof GASTOS_MONTHS)[number]['key']): number => {
    const net = it.mesesNeto87[monthKey] || 0;
    return metricBase === 'BRUTO_100' ? round2(net / 0.87) : net;
  };

  // =========================================================================
  // CÁLCULO DE SERIES ESTADÍSTICAS
  // =========================================================================
  const stats = useMemo(() => {
    const grandTotal = round2(scopedItems.reduce((acc, it) => acc + itemAmount(it), 0));
    const grandNeto = round2(scopedItems.reduce((acc, it) => acc + it.totalNeto87, 0));
    const grandBruto = round2(scopedItems.reduce((acc, it) => acc + it.totalBruto100, 0));
    const avgMonthly = round2(grandTotal / 12);

    // 1. Serie Mensual Apilada (ADM + COM + OP)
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
    const lowestActiveMonth =
      activeMonths.length > 0
        ? [...activeMonths].sort((a, b) => a.total - b.total)[0]
        : monthlySeries[0];

    // 2. Trimestres (Q1..Q4)
    const quarters = [
      { id: 'T1 (Ene–Mar)', months: [0, 1, 2] },
      { id: 'T2 (Abr–Jun)', months: [3, 4, 5] },
      { id: 'T3 (Jul–Sep)', months: [6, 7, 8] },
      { id: 'T4 (Oct–Dic)', months: [9, 10, 11] },
    ].map((q) => {
      const total = round2(
        q.months.reduce((acc, idx) => acc + monthlySeries[idx].total, 0)
      );
      const pct = grandTotal > 0 ? round2((total / grandTotal) * 100) : 0;
      return { id: q.id, total, pct };
    });
    const topQuarter = [...quarters].sort((a, b) => b.total - a.total)[0];

    // 3. Participación por Macro-Área (Donut)
    const byMacro = (['OP', 'ADM', 'COM'] as GastosMacroArea[]).map((area) => {
      const list = scopedItems.filter((it) => it.macroArea === area);
      const total = round2(list.reduce((acc, it) => acc + itemAmount(it), 0));
      const pct = grandTotal > 0 ? round2((total / grandTotal) * 100) : 0;
      return {
        area,
        label: GASTOS_MACRO_AREAS[area].shortLabel,
        count: list.length,
        total,
        pct,
        color: MACRO_COLORS[area],
      };
    });

    // 4. Participación por Grupo Presupuestario (52..61)
    const groupMap = new Map<string, { grp: string; nombre: string; total: number; count: number }>();
    for (const it of scopedItems) {
      const cur = groupMap.get(it.grp) || {
        grp: it.grp,
        nombre: GROUP_LABELS[it.grp]?.short || `${it.grp} · ${it.grupoNombre}`,
        total: 0,
        count: 0,
      };
      cur.total = round2(cur.total + itemAmount(it));
      cur.count += 1;
      groupMap.set(it.grp, cur);
    }
    const byGroup = Array.from(groupMap.values())
      .map((g) => ({
        ...g,
        pct: grandTotal > 0 ? round2((g.total / grandTotal) * 100) : 0,
        barColor: GROUP_LABELS[g.grp]?.color || 'bg-[#002f6c]',
      }))
      .sort((a, b) => b.total - a.total);

    // 5. Top 10 Partidas / Cuentas (CNT)
    const partidaMap = new Map<
      string,
      { cnt: string; cuenta: string; grp: string; total: number; count: number }
    >();
    for (const it of scopedItems) {
      const cur = partidaMap.get(it.cnt) || {
        cnt: it.cnt,
        cuenta: it.cuentaNombre,
        grp: it.grp,
        total: 0,
        count: 0,
      };
      cur.total = round2(cur.total + itemAmount(it));
      cur.count += 1;
      partidaMap.set(it.cnt, cur);
    }
    const topPartidas = Array.from(partidaMap.values())
      .map((p) => ({
        ...p,
        pct: grandTotal > 0 ? round2((p.total / grandTotal) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);

    // 6. Distribución por Sistema Eléctrico de ENDE DEORURO
    const sysMap = new Map<string, { sistema: string; total: number; count: number }>();
    for (const it of scopedItems) {
      const cur = sysMap.get(it.sistema) || { sistema: it.sistema, total: 0, count: 0 };
      cur.total = round2(cur.total + itemAmount(it));
      cur.count += 1;
      sysMap.set(it.sistema, cur);
    }
    const bySistema = Array.from(sysMap.values())
      .map((s) => ({
        ...s,
        pct: grandTotal > 0 ? round2((s.total / grandTotal) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total);

    // 7. Ranking de Unidades Organizacionales vs. Tope Presupuestario
    const unitMap = new Map<
      string,
      {
        code: string;
        name: string;
        macroArea: GastosMacroArea;
        total: number;
        neto: number;
        bruto: number;
        count: number;
      }
    >();
    for (const it of scopedItems) {
      const cur = unitMap.get(it.unitCode) || {
        code: it.unitCode,
        name: it.unitName,
        macroArea: it.macroArea,
        total: 0,
        neto: 0,
        bruto: 0,
        count: 0,
      };
      cur.total = round2(cur.total + itemAmount(it));
      cur.neto = round2(cur.neto + it.totalNeto87);
      cur.bruto = round2(cur.bruto + it.totalBruto100);
      cur.count += 1;
      unitMap.set(it.unitCode, cur);
    }
    const byUnit = Array.from(unitMap.values())
      .map((u) => {
        const tope = Number(workspace.topesPorUnidad[u.code] || 0);
        const compared = workspace.taxMode === 'NETO_87_A_100' ? u.neto : u.bruto;
        const pctOfTotal = grandTotal > 0 ? round2((u.total / grandTotal) * 100) : 0;
        const pctOfTope = tope > 0 ? round2((compared / tope) * 100) : 0;
        return {
          ...u,
          tope,
          pctOfTotal,
          pctOfTope,
          exceedsTope: tope > 0 && compared > tope + 0.05,
        };
      })
      .sort((a, b) => b.total - a.total);

    // 8. Desglose por Tipo de Proceso y Estado de Validación
    const byProceso = (['RECURRENTE', 'NUEVO', 'CONTINUIDAD'] as const).map((proc) => {
      const list = scopedItems.filter((i) => i.proceso === proc);
      const total = round2(list.reduce((a, b) => a + itemAmount(b), 0));
      const pct = grandTotal > 0 ? round2((total / grandTotal) * 100) : 0;
      return { proc, count: list.length, total, pct };
    });

    const approvedOrValidatedAmt = round2(
      scopedItems
        .filter((i) => i.status === 'Aprobado Corporación' || i.status === 'Validado')
        .reduce((a, b) => a + itemAmount(b), 0)
    );
    const readinessPct =
      grandTotal > 0 ? Math.round((approvedOrValidatedAmt / grandTotal) * 100) : 0;

    return {
      grandTotal,
      grandNeto,
      grandBruto,
      avgMonthly,
      monthlySeries,
      maxMonthVal,
      peakMonth,
      lowestActiveMonth,
      quarters,
      topQuarter,
      byMacro,
      byGroup,
      topPartidas,
      bySistema,
      byUnit,
      byProceso,
      readinessPct,
    };
  }, [scopedItems, metricBase, workspace.topesPorUnidad, workspace.taxMode]);

  // Geometría SVG para el gráfico Donut de Macro-Áreas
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

  return (
    <div className="space-y-5" style={{ fontFamily: GASTOS_TAHOMA_FONT }}>
      {/* BARRA DE FILTROS Y EXPORTACIÓN DEL TABLERO ESTADÍSTICO */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase text-[#001e47] flex items-center gap-1.5 mr-1">
            <BarChart3 className="w-4 h-4 text-amber-500" />
            <span>Analítica Ejecutiva:</span>
          </span>

          <select
            value={filterMacro}
            onChange={(e) => setFilterMacro(e.target.value as GastosMacroArea | 'ALL')}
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
              Base 100% Corporación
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
              Base 87% Neto
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void downloadEstadisticasEjecutivasExcel(workspace)}
            className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm cursor-pointer"
            title="Descargar informe estadístico en Excel (Mensual, Grupos, Top Partidas y Unidades)"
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
            <span>Imprimir Reporte Gerencial</span>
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
              ENDE DEORURO S.A. · REPORTE ESTADÍSTICO EJECUTIVO DE PRESUPUESTO DE GASTOS{' '}
              {workspace.fiscalYear}
            </h2>
            <p className="text-xs font-semibold text-slate-600">
              {workspace.versionName} · Base de análisis:{' '}
              {metricBase === 'BRUTO_100'
                ? '100% Presupuesto Corporación (/ 0.87)'
                : '87% Valor Neto'}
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
            No hay gastos registrados en el filtro actual para graficar estadísticas.
          </p>
        </div>
      ) : (
        <>
          {/* =============================================================== */}
          {/* 1. RESUMEN DE INDICADORES CLAVE DE GERENCIA                     */}
          {/* =============================================================== */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-gradient-to-br from-[#001e47] to-[#003876] text-white rounded-2xl p-4 border border-amber-400/50 shadow-sm">
              <span className="text-[10.5px] font-bold uppercase text-amber-300">
                {metricBase === 'BRUTO_100'
                  ? 'Presupuesto Total (100% Corp.)'
                  : 'Presupuesto Total (87% Neto)'}
              </span>
              <p className="text-xl font-bold mt-1">Bs. {formatBs(stats.grandTotal)}</p>
              <p className="text-[10.5px] text-blue-200 mt-2 pt-2 border-t border-white/15">
                Promedio mensual: <b>Bs. {formatBs(stats.avgMonthly)}</b>/mes
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-bold uppercase text-slate-500">
                  Mes Pico de Desembolso
                </span>
                <Calendar className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-base font-bold text-[#001e47] mt-1">
                {stats.peakMonth.label} ({stats.peakMonth.pct}%)
              </p>
              <p className="text-xs font-bold text-slate-700">
                Bs. {formatBs(stats.peakMonth.total)}
              </p>
              <p className="text-[10px] text-slate-500 mt-1.5 pt-1.5 border-t border-slate-100">
                Trimestre más alto: <b>{stats.topQuarter.id}</b> ({stats.topQuarter.pct}%)
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-bold uppercase text-slate-500">
                  Partida de Mayor Impacto
                </span>
                <Award className="w-4 h-4 text-[#002f6c]" />
              </div>
              {stats.topPartidas[0] ? (
                <>
                  <p className="text-xs font-bold text-[#001e47] mt-1 line-clamp-1">
                    {stats.topPartidas[0].cnt} · {stats.topPartidas[0].cuenta}
                  </p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">
                    Bs. {formatBs(stats.topPartidas[0].total)}{' '}
                    <span className="text-xs text-amber-700">({stats.topPartidas[0].pct}%)</span>
                  </p>
                  <p className="text-[10px] text-slate-500 mt-1.5 pt-1.5 border-t border-slate-100">
                    Concentra {stats.topPartidas[0].count} requerimiento(s)
                  </p>
                </>
              ) : null}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-bold uppercase text-slate-500">
                  Madurez para Corporación
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-xl font-bold text-emerald-800 mt-1">{stats.readinessPct}%</p>
              <div className="h-2 bg-slate-200 rounded-full overflow-hidden mt-1.5">
                <div
                  className="h-full bg-emerald-600 rounded-full"
                  style={{ width: `${Math.min(100, stats.readinessPct)}%` }}
                />
              </div>
              <p className="text-[10px] text-slate-500 mt-1.5">
                Del presupuesto ya está Validado o Aprobado
              </p>
            </div>
          </div>

          {/* =============================================================== */}
          {/* 2. GRÁFICO DE FLUJO MENSUAL APILADO (ENE - DIC) + TRIMESTRES    */}
          {/* =============================================================== */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#001e47] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#002f6c]" />
                  <span>
                    Curva Mensual de Gastos {workspace.fiscalYear} (Enero – Diciembre)
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  Barras apiladas por Macro-Área · Pasa el cursor sobre cualquier mes para ver el
                  desglose exacto.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-blue-600 inline-block" />
                  Operación (OP)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-purple-600 inline-block" />
                  Administración (ADM)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-emerald-600 inline-block" />
                  Comercial (COM)
                </span>
              </div>
            </div>

            {/* Detalle interactivo del mes seleccionado o mes pico */}
            {(() => {
              const focused =
                hoveredMonthIdx !== null
                  ? stats.monthlySeries[hoveredMonthIdx]
                  : stats.peakMonth;
              return (
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-bold text-[#001e47]">
                    {hoveredMonthIdx !== null ? 'Mes seleccionado:' : 'Mes pico automático:'}{' '}
                    <span className="text-[#003876] uppercase">{focused.label}</span> — Bs.{' '}
                    {formatBs(focused.total)} ({focused.pct}% del año)
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                    <span className="text-blue-800">OP: Bs. {formatBs(focused.op)}</span>
                    <span className="text-purple-800">ADM: Bs. {formatBs(focused.adm)}</span>
                    <span className="text-emerald-800">COM: Bs. {formatBs(focused.com)}</span>
                  </div>
                </div>
              );
            })()}

            {/* Barras verticales apiladas de los 12 meses */}
            <div className="pt-4 pb-1">
              <div className="grid grid-cols-12 gap-1.5 sm:gap-2.5 items-end h-52 border-b-2 border-slate-300 px-1 relative">
                {/* Línea punteada de promedio mensual */}
                {stats.avgMonthly > 0 && stats.maxMonthVal > 0 && (
                  <div
                    className="absolute left-0 right-0 border-t-2 border-dashed border-amber-500/80 pointer-events-none z-10"
                    style={{
                      bottom: `${Math.min(100, (stats.avgMonthly / stats.maxMonthVal) * 100)}%`,
                    }}
                  >
                    <span className="bg-amber-100 text-amber-950 border border-amber-400 text-[9.5px] font-bold px-1.5 py-0.5 rounded absolute right-1 -top-3">
                      Prom: Bs. {formatBs(stats.avgMonthly)}
                    </span>
                  </div>
                )}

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
                      className="h-full flex flex-col justify-end items-center group cursor-pointer"
                    >
                      {m.total > 0 && (
                        <span
                          className={`text-[9.5px] font-bold mb-1 ${
                            isPeak ? 'text-amber-700' : 'text-slate-600'
                          }`}
                        >
                          {m.pct}%
                        </span>
                      )}
                      <div
                        className={`w-full max-w-[44px] rounded-t-lg overflow-hidden flex flex-col-reverse transition-all ${
                          isPeak
                            ? 'ring-2 ring-amber-400 shadow-md'
                            : 'group-hover:ring-2 group-hover:ring-blue-400'
                        }`}
                        style={{
                          height: m.total > 0 ? `${Math.max(4, totalHeightPct)}%` : '3px',
                          backgroundColor: m.total > 0 ? undefined : '#e2e8f0',
                        }}
                      >
                        {m.op > 0 && (
                          <div
                            className="bg-blue-600 w-full"
                            style={{ height: `${opShare}%` }}
                          />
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

              {/* Etiquetas inferiores de meses */}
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

            {/* Resumen Trimestral (T1..T4) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100">
              {stats.quarters.map((q) => (
                <div
                  key={q.id}
                  className="bg-slate-50 rounded-xl p-2.5 border border-slate-200 flex items-center justify-between"
                >
                  <div>
                    <div className="text-[10.5px] font-bold text-slate-500">{q.id}</div>
                    <div className="text-xs font-bold text-slate-900 mt-0.5">
                      Bs. {formatBs(q.total)}
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[#002f6c] bg-blue-100 px-2 py-0.5 rounded-lg">
                    {q.pct}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* =============================================================== */}
          {/* 3. DONUT DE MACRO-ÁREAS + GRUPOS PRESUPUESTARIOS CORPORACIÓN    */}
          {/* =============================================================== */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Donut SVG Macro-Áreas + Tipo de Proceso */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-[#001e47] flex items-center gap-2">
                <PieChart className="w-4 h-4 text-purple-700" />
                <span>Distribución por Macro-Área y Tipo de Proceso</span>
              </h3>

              <div className="flex flex-col sm:flex-row items-center gap-6">
                <div className="relative w-40 h-40 shrink-0">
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
                    <span className="text-[10px] font-bold uppercase text-slate-500">Total</span>
                    <span className="text-xs font-bold text-[#001e47]">
                      {scopedItems.length} ítems
                    </span>
                  </div>
                </div>

                <div className="flex-1 w-full space-y-2.5">
                  {stats.byMacro.map((m) => (
                    <div
                      key={m.area}
                      className={`p-2.5 rounded-xl border border-slate-200 ${m.color.light}`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className={`flex items-center gap-1.5 ${m.color.text}`}>
                          <span className={`w-2.5 h-2.5 rounded-full ${m.color.bg}`} />
                          {m.label} ({m.count})
                        </span>
                        <span className="text-slate-900">{m.pct}%</span>
                      </div>
                      <div className="text-xs font-bold text-slate-800 mt-0.5">
                        Bs. {formatBs(m.total)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Naturaleza del gasto: Recurrente vs Nuevo vs Continuidad */}
              <div className="pt-3 border-t border-slate-200">
                <div className="text-[11px] font-bold uppercase text-slate-500 mb-2">
                  Clasificación por Naturaleza del Proceso
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {stats.byProceso.map((p) => (
                    <div
                      key={p.proc}
                      className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-center"
                    >
                      <div className="text-[10px] font-bold text-slate-500">{p.proc}</div>
                      <div className="text-xs font-bold text-[#001e47] mt-0.5">{p.pct}%</div>
                      <div className="text-[10.5px] font-semibold text-slate-700">
                        Bs. {formatBs(p.total)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Grupos Presupuestarios (52, 54, 55, 57, 59, 61) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3.5">
              <h3 className="text-sm font-bold text-[#001e47] flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#002f6c]" />
                <span>Ejecución por Grupo Presupuestario (Clasificador Corporación)</span>
              </h3>

              <div className="space-y-3">
                {stats.byGroup.map((g) => (
                  <div key={g.grp} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800 truncate pr-2">
                        {g.nombre}{' '}
                        <span className="text-[10.5px] text-slate-500">({g.count} ítems)</span>
                      </span>
                      <span className="font-bold text-[#001e47] whitespace-nowrap">
                        Bs. {formatBs(g.total)}{' '}
                        <span className="text-amber-700">({g.pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden border border-slate-200">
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

          {/* =============================================================== */}
          {/* 4. TOP 10 PARTIDAS DE GASTO + SISTEMAS ELÉCTRICOS DE ORURO      */}
          {/* =============================================================== */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Top 10 Partidas / Cuentas */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-[#001e47] flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" />
                <span>Top Partidas / Cuentas con Mayor Presupuesto</span>
              </h3>

              <div className="space-y-2.5">
                {stats.topPartidas.map((pt, idx) => {
                  const maxPt = stats.topPartidas[0]?.total || 1;
                  const relWidth = Math.max(4, (pt.total / maxPt) * 100);
                  return (
                    <div key={pt.cnt} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-bold text-slate-800 truncate">
                          <span className="inline-block w-5 text-slate-400">#{idx + 1}</span>
                          <span className="font-mono text-[#002f6c] mr-1.5">{pt.cnt}</span>
                          {pt.cuenta}
                        </span>
                        <span className="font-bold text-slate-900 whitespace-nowrap">
                          Bs. {formatBs(pt.total)} ({pt.pct}%)
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#002f6c] to-blue-500 rounded-full"
                          style={{ width: `${relWidth}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Distribución por Sistema Eléctrico de ENDE DEORURO */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-[#001e47] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-700" />
                <span>Presupuesto por Sistema Eléctrico · ENDE DEORURO S.A.</span>
              </h3>

              <div className="space-y-2.5">
                {stats.bySistema.map((sys) => {
                  const maxSys = stats.bySistema[0]?.total || 1;
                  const relWidth = Math.max(4, (sys.total / maxSys) * 100);
                  return (
                    <div
                      key={sys.sistema}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#001e47]">
                          {sys.sistema}{' '}
                          <span className="text-[10.5px] text-slate-500 font-semibold">
                            ({sys.count} ítems)
                          </span>
                        </span>
                        <span className="font-bold text-slate-900">
                          Bs. {formatBs(sys.total)}{' '}
                          <span className="text-emerald-800">({sys.pct}%)</span>
                        </span>
                      </div>
                      <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-700 to-emerald-500 rounded-full"
                          style={{ width: `${relWidth}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* =============================================================== */}
          {/* 5. RANKING DE UNIDADES Y CUMPLIMIENTO DE TOPES                  */}
          {/* =============================================================== */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#001e47]">
                Ranking de Unidades Solicitantes y Control de Topes Presupuestarios
              </h3>
              <span className="text-[11px] font-bold text-slate-500">
                {stats.byUnit.length} unidad(es) activa(s)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#001e47] text-white uppercase text-[10.5px]">
                    <th className="py-2.5 px-4">#</th>
                    <th className="py-2.5 px-4">Unidad ENDE DEORURO</th>
                    <th className="py-2.5 px-4 text-center">Ítems</th>
                    <th className="py-2.5 px-4 text-right">Presupuesto (Bs.)</th>
                    <th className="py-2.5 px-4 text-right">% Empresa</th>
                    <th className="py-2.5 px-4 text-right">Tope Asignado</th>
                    <th className="py-2.5 px-4">Semáforo Tope</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {stats.byUnit.map((u, idx) => (
                    <tr key={u.code} className="hover:bg-blue-50/30">
                      <td className="py-2.5 px-4 font-bold text-slate-500">{idx + 1}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded border mr-1.5 ${
                            GASTOS_MACRO_AREAS[u.macroArea].badgeClass
                          }`}
                        >
                          {u.macroArea}
                        </span>
                        <span className="font-bold text-slate-900">{u.name}</span>{' '}
                        <span className="text-[10.5px] text-[#002f6c] font-bold">({u.code})</span>
                      </td>
                      <td className="py-2.5 px-4 text-center font-bold">{u.count}</td>
                      <td className="py-2.5 px-4 text-right font-bold text-[#001e47]">
                        Bs. {formatBs(u.total)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold">{u.pctOfTotal}%</td>
                      <td className="py-2.5 px-4 text-right font-semibold text-slate-600">
                        {u.tope > 0 ? `Bs. ${formatBs(u.tope)}` : '—'}
                      </td>
                      <td className="py-2.5 px-4">
                        {u.tope <= 0 ? (
                          <span className="text-[10.5px] text-slate-400">Sin tope</span>
                        ) : u.exceedsTope ? (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-red-700 bg-red-100 px-2 py-0.5 rounded-md">
                            <AlertTriangle className="w-3 h-3" />
                            Excedido ({u.pctOfTope}%)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md">
                            <CheckCircle2 className="w-3 h-3" />
                            En margen ({u.pctOfTope}%)
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* =============================================================== */}
          {/* 6. COMPARATIVO HISTÓRICO ENTRE VERSIONES / REFORMULADOS         */}
          {/* =============================================================== */}
          {versions.length > 1 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-[#001e47] flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-[#002f6c]" />
                <span>Comparativo de Evolución entre Versiones / Actualizaciones Guardadas</span>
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
                      <p className="text-[10.5px] text-slate-500 mt-0.5">
                        {v.itemsCount} ítems · {v.status}
                      </p>
                      {!isCurrent && (
                        <p
                          className={`text-[10.5px] font-bold mt-1.5 ${
                            diff > 0 ? 'text-amber-700' : diff < 0 ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          Variación actual vs. esta versión: {diff >= 0 ? '+' : ''}Bs.{' '}
                          {formatBs(diff)}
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
