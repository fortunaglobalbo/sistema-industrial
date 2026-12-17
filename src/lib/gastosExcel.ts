import {
  GASTOS_MACRO_AREAS,
  GASTOS_MONTHS,
  GastosBudgetItem,
  GastosComputedItem,
  GastosMacroArea,
  GastosMonthlySchedule,
  GastosWorkspace,
  buildConsolidatedCorporacionMatrix,
  computeBudgetItem,
  distributeEqually12Months,
  emptyMonthlySchedule,
  round2,
} from './gastosTypes';

function triggerDownloadBlob(buffer: ArrayBuffer | Uint8Array, filename: string) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const blob = new Blob([bytes as unknown as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function colLetter(colIdx1Based: number): string {
  let n = colIdx1Based;
  let str = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    str = String.fromCharCode(65 + rem) + str;
    n = Math.floor((n - 1) / 26);
  }
  return str;
}

const CURRENCY_FMT = '#,##0.00';
const QTY_FMT = '#,##0.##';

/**
 * 1. EXPORTADOR OFICIAL DE 5 HOJAS PARA ENDE CORPORACIÓN
 *    (PARTIDAS | PRESUPUESTO ADM | PRESUPUESTO COM | PRESUPUESTO OP | PPTO SIST GAST YYYY)
 *    100% autónomo con fórmulas internas (cero vínculos rotos a otros archivos)
 */
export async function downloadCorporacionConsolidatedExcel(
  workspace: GastosWorkspace
): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ENDE DEORURO S.A. - Sistema de Presupuesto de Gastos';
  wb.created = new Date();

  const computedAll = workspace.items.map((it) => computeBudgetItem(it, workspace));

  // =========================================================================
  // HOJA 1: PARTIDAS (Catálogo de Cuentas ADM / COM / OP + Centros ENDE DEORURO)
  // =========================================================================
  const wsPartidas = wb.addWorksheet('PARTIDAS', {
    views: [{ state: 'frozen', ySplit: 6 }],
  });

  wsPartidas.columns = [
    { width: 4 },  // A
    { width: 7 },  // B: NRO
    { width: 46 }, // C: CUENTAS
    { width: 10 }, // D: CNT
    { width: 48 }, // E: GRUPO
    { width: 8 },  // F: GRP
    { width: 4 },  // G
    { width: 10 }, // H: CCO
    { width: 32 }, // I: SISTEMA
    { width: 9 },  // J: AREA
    { width: 44 }, // K: CENTRO DE COSTO ENDE DEORURO
  ];

  wsPartidas.mergeCells('B2:F2');
  wsPartidas.getCell('B2').value = 'ENDE DEORURO S.A.';
  wsPartidas.getCell('B2').font = { name: 'Tahoma', bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
  wsPartidas.getCell('B2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001E47' } };
  wsPartidas.getCell('B2').alignment = { horizontal: 'center', vertical: 'middle' };

  wsPartidas.mergeCells('H2:K2');
  wsPartidas.getCell('H2').value = `CENTROS DE COSTO ENDE DEORURO · PPTO ${workspace.fiscalYear}`;
  wsPartidas.getCell('H2').font = { name: 'Tahoma', bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
  wsPartidas.getCell('H2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF002F6C' } };
  wsPartidas.getCell('H2').alignment = { horizontal: 'center', vertical: 'middle' };
  wsPartidas.getRow(2).height = 24;

  // Tabla derecha: Centros de Costo ENDE DEORURO
  const centerHeaders = ['CCO', 'SISTEMA', 'AREA', 'CENTRO DE COSTO'];
  centerHeaders.forEach((h, idx) => {
    const cell = wsPartidas.getRow(5).getCell(8 + idx);
    cell.value = h;
    cell.font = { name: 'Tahoma', bold: true, size: 9, color: { argb: 'FF001E47' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE68A' } };
    cell.border = {
      top: { style: 'thin' },
      bottom: { style: 'thin' },
      left: { style: 'thin' },
      right: { style: 'thin' },
    };
  });

  workspace.centros.forEach((c, idx) => {
    const r = wsPartidas.getRow(6 + idx);
    r.getCell(8).value = c.cco;
    r.getCell(9).value = c.sistema;
    r.getCell(10).value = c.macroArea;
    r.getCell(11).value = c.centroNombre;
    for (let col = 8; col <= 11; col++) {
      r.getCell(col).font = { name: 'Tahoma', size: 9 };
      r.getCell(col).border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    }
  });

  // Tablas izquierdas: Partidas por Macro-Área (ADM, COM, OP)
  let pRow = 4;
  for (const areaKey of ['ADM', 'COM', 'OP'] as GastosMacroArea[]) {
    const areaTitle =
      areaKey === 'ADM'
        ? 'DETALLE DE GASTOS - ADMINISTRACIÓN'
        : areaKey === 'COM'
        ? 'DETALLE DE GASTOS - COMERCIAL'
        : 'DETALLE DE GASTOS - OPERACIÓN Y DISTRIBUCIÓN';

    wsPartidas.mergeCells(`B${pRow}:F${pRow}`);
    const secCell = wsPartidas.getCell(`B${pRow}`);
    secCell.value = `ENDE DEORURO S.A. · ${areaTitle} (${workspace.fiscalYear})`;
    secCell.font = { name: 'Tahoma', bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    secCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF002F6C' } };
    pRow++;

    const pHeaders = ['NRO', 'CUENTAS', 'CNT', 'GRUPO', 'GRP'];
    pHeaders.forEach((h, i) => {
      const c = wsPartidas.getRow(pRow).getCell(2 + i);
      c.value = h;
      c.font = { name: 'Tahoma', bold: true, size: 9, color: { argb: 'FF001E47' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
      c.border = {
        top: { style: 'thin' },
        bottom: { style: 'thin' },
        left: { style: 'thin' },
        right: { style: 'thin' },
      };
    });
    pRow++;

    const areaPartidas = workspace.partidas.filter((p) => p.areas.includes(areaKey));
    areaPartidas.forEach((pt, idx) => {
      const r = wsPartidas.getRow(pRow);
      r.getCell(2).value = idx + 1;
      r.getCell(3).value = pt.cuenta;
      r.getCell(4).value = Number(pt.cnt) || pt.cnt;
      r.getCell(5).value = pt.grupo;
      r.getCell(6).value = Number(pt.grp) || pt.grp;
      for (let col = 2; col <= 6; col++) {
        r.getCell(col).font = { name: 'Tahoma', size: 9 };
        r.getCell(col).border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
      }
      pRow++;
    });

    pRow += 2;
  }

  // =========================================================================
  // HOJAS 2, 3 Y 4: PRESUPUESTO ADM | PRESUPUESTO COM | PRESUPUESTO OP
  // (Estructura exacta de 36 columnas A..AJ con fórmulas internas limpias)
  // =========================================================================
  const areaRanges: Record<GastosMacroArea, { firstRow: number; lastRow: number }> = {
    ADM: { firstRow: 5, lastRow: 5 },
    COM: { firstRow: 5, lastRow: 5 },
    OP: { firstRow: 5, lastRow: 5 },
  };

  for (const areaKey of ['ADM', 'COM', 'OP'] as GastosMacroArea[]) {
    const meta = GASTOS_MACRO_AREAS[areaKey];
    const ws = wb.addWorksheet(meta.sheetName, {
      views: [{ state: 'frozen', xSplit: 4, ySplit: 4 }],
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });

    ws.columns = [
      { width: 6 },  // A: NRO
      { width: 15 }, // B: CODIGO2 (12 dígitos CCO+GRP+CNT)
      { width: 8 },  // C: CNT. (CCO)
      { width: 36 }, // D: CENTRO
      { width: 6 },  // E: GRP.
      { width: 38 }, // F: GRUPO
      { width: 8 },  // G: CNT.2 (Cuenta 5 dígitos)
      { width: 22 }, // H: CNT.3 (SISTEMA+AREA)
      { width: 24 }, // I: SISTEMA
      { width: 7 },  // J: AREA
      { width: 34 }, // K: CUENTA
      { width: 10 }, // L: UNIDAD
      { width: 22 }, // M: SOLICITANTE2
      { width: 13 }, // N: PROCESO
      { width: 6 },  // O: No.
      { width: 42 }, // P: DESCRIPCION
      { width: 6 },  // Q: No.2
      { width: 34 }, // R: ITEM
      { width: 10 }, // S: CANTIDAD
      { width: 13 }, // T: P/UNIT. Bs.
      { width: 14 }, // U: TOTAL
      ...GASTOS_MONTHS.map(() => ({ width: 13 })), // V..AG: ENERO..DICIEMBRE
      { width: 15 }, // AH: TOTAL ANUAL
      { width: 16 }, // AI: TOPE PRESUPUESTARIO
      { width: 40 }, // AJ: JUSTIFICACION
    ];

    ws.mergeCells('A2:AJ2');
    const banner = ws.getCell('A2');
    banner.value = `ENDE DEORURO S.A. · ${meta.label.toUpperCase()} — GESTIÓN ${workspace.fiscalYear} (${workspace.versionName})`;
    banner.font = { name: 'Tahoma', bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
    banner.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001E47' } };
    banner.alignment = { horizontal: 'left', vertical: 'middle' };
    ws.getRow(2).height = 26;

    const colHeaders = [
      'NRO',
      'CODIGO2',
      'CNT.',
      'CENTRO',
      'GRP.',
      'GRUPO',
      'CNT.2',
      'CNT.3',
      'SISTEMA',
      'AREA',
      'CUENTA',
      'UNIDAD',
      'SOLICITANTE2',
      'PROCESO',
      'No.',
      'DESCRIPCION',
      'No.2',
      'ITEM',
      'CANTIDAD',
      'P/UNIT. Bs.',
      'TOTAL',
      ...GASTOS_MONTHS.map((m) => m.label),
      'TOTAL ANUAL',
      'TOPE PRESUPUESTARIO',
      'JUSTIFICACION',
    ];

    const hRow = ws.getRow(4);
    hRow.height = 22;
    colHeaders.forEach((h, i) => {
      const c = hRow.getCell(i + 1);
      c.value = h;
      c.font = { name: 'Tahoma', bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF002F6C' } };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = {
        top: { style: 'thin' },
        bottom: { style: 'medium', color: { argb: 'FFFFB800' } },
        left: { style: 'thin' },
        right: { style: 'thin' },
      };
    });

    const areaPartidas = workspace.partidas.filter((p) => p.areas.includes(areaKey));
    const areaItems = computedAll.filter((it) => it.macroArea === areaKey);

    let currentRow = 5;
    const subtotalRows: number[] = [];

    areaPartidas.forEach((pt, ptIdx) => {
      const ptItems = areaItems.filter((it) => it.cnt === pt.cnt);
      const headerRowIdx = currentRow;
      subtotalRows.push(headerRowIdx);
      currentRow++;

      const firstDetailRow = currentRow;
      if (ptItems.length === 0) {
        // Dejar 1 fila limpia de referencia con valores en 0 para mantener estructura corporativa limpia
        const r = ws.getRow(currentRow);
        r.getCell(1).value = ptIdx + 1;
        r.getCell(2).value = ` ${pt.grp}${pt.cnt}`;
        r.getCell(5).value = Number(pt.grp) || pt.grp;
        r.getCell(6).value = pt.grupo;
        r.getCell(7).value = Number(pt.cnt) || pt.cnt;
        r.getCell(10).value = areaKey;
        r.getCell(11).value = pt.cuenta;
        r.getCell(19).value = 0;
        r.getCell(20).value = 0;
        r.getCell(21).value = { formula: `S${currentRow}*T${currentRow}`, result: 0 };
        for (let m = 0; m < 12; m++) {
          r.getCell(22 + m).value = 0;
          r.getCell(22 + m).numFmt = CURRENCY_FMT;
        }
        r.getCell(34).value = { formula: `SUM(V${currentRow}:AG${currentRow})`, result: 0 };
        r.getCell(21).numFmt = CURRENCY_FMT;
        r.getCell(34).numFmt = CURRENCY_FMT;
        for (let col = 1; col <= 36; col++) {
          r.getCell(col).font = { name: 'Tahoma', size: 8.5, color: { argb: 'FF64748B' } };
        }
        currentRow++;
      } else {
        ptItems.forEach((it, itemIdx) => {
          const r = ws.getRow(currentRow);
          r.getCell(1).value = ptIdx + 1;
          r.getCell(2).value = it.codigoCorporacion; // Clave exacta usada por SUMIFS en PPTO SIST GAST
          r.getCell(3).value = Number(it.cco) || it.cco;
          r.getCell(4).value = it.centroNombre;
          r.getCell(5).value = Number(it.grp) || it.grp;
          r.getCell(6).value = it.grupoNombre;
          r.getCell(7).value = Number(it.cnt) || it.cnt;
          r.getCell(8).value = `${it.sistema}${it.macroArea}`;
          r.getCell(9).value = it.sistema;
          r.getCell(10).value = it.macroArea;
          r.getCell(11).value = it.cuentaNombre;
          r.getCell(12).value = it.unitCode;
          r.getCell(13).value = it.solicitante;
          r.getCell(14).value = it.proceso;
          r.getCell(15).value = itemIdx + 1;
          r.getCell(16).value = it.descripcion;
          r.getCell(17).value = itemIdx + 1;
          r.getCell(18).value = it.item;
          r.getCell(19).value = it.cantidad;
          r.getCell(19).numFmt = QTY_FMT;
          r.getCell(20).value =
            workspace.taxMode === 'NETO_87_A_100'
              ? it.precioUnitario
              : round2(it.precioUnitario * 0.87);
          r.getCell(20).numFmt = CURRENCY_FMT;
          r.getCell(21).value = {
            formula: `S${currentRow}*T${currentRow}`,
            result: it.totalNeto87,
          };
          r.getCell(21).numFmt = CURRENCY_FMT;

          GASTOS_MONTHS.forEach((m, mIdx) => {
            const c = r.getCell(22 + mIdx);
            c.value = it.mesesNeto87[m.key];
            c.numFmt = CURRENCY_FMT;
          });

          r.getCell(34).value = {
            formula: `SUM(V${currentRow}:AG${currentRow})`,
            result: it.totalNeto87,
          };
          r.getCell(34).numFmt = CURRENCY_FMT;
          r.getCell(35).value = workspace.topesPorUnidad[it.unitCode] || 0;
          r.getCell(35).numFmt = CURRENCY_FMT;
          r.getCell(36).value = it.justificacion;

          for (let col = 1; col <= 36; col++) {
            r.getCell(col).font = { name: 'Tahoma', size: 9 };
            r.getCell(col).border = {
              top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
              bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
              left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
              right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            };
          }
          currentRow++;
        });
      }

      const lastDetailRow = currentRow - 1;

      // Rellenar fila cabecera de Partida con fórmulas SUM de sus ítems hijos
      const hPartida = ws.getRow(headerRowIdx);
      const sumTotalPartida = round2(ptItems.reduce((a, b) => a + b.totalNeto87, 0));
      hPartida.getCell(1).value = ptIdx + 1;
      hPartida.getCell(2).value = `SUBTOTAL_${pt.grp}${pt.cnt}`;
      hPartida.getCell(5).value = Number(pt.grp) || pt.grp;
      hPartida.getCell(6).value = pt.grupo;
      hPartida.getCell(7).value = Number(pt.cnt) || pt.cnt;
      hPartida.getCell(11).value = pt.cuenta;
      hPartida.getCell(15).value = {
        formula: `COUNT(O${firstDetailRow}:O${lastDetailRow})`,
        result: ptItems.length,
      };
      hPartida.getCell(19).value = {
        formula: `SUM(S${firstDetailRow}:S${lastDetailRow})`,
        result: ptItems.reduce((a, b) => a + b.cantidad, 0),
      };
      hPartida.getCell(21).value = {
        formula: `SUM(U${firstDetailRow}:U${lastDetailRow})`,
        result: sumTotalPartida,
      };
      hPartida.getCell(21).numFmt = CURRENCY_FMT;

      GASTOS_MONTHS.forEach((m, mIdx) => {
        const colL = colLetter(22 + mIdx);
        const mSum = round2(ptItems.reduce((a, b) => a + b.mesesNeto87[m.key], 0));
        const cell = hPartida.getCell(22 + mIdx);
        cell.value = {
          formula: `SUM(${colL}${firstDetailRow}:${colL}${lastDetailRow})`,
          result: mSum,
        };
        cell.numFmt = CURRENCY_FMT;
      });

      hPartida.getCell(34).value = {
        formula: `SUM(AH${firstDetailRow}:AH${lastDetailRow})`,
        result: sumTotalPartida,
      };
      hPartida.getCell(34).numFmt = CURRENCY_FMT;
      hPartida.getCell(35).value = workspace.topesPorCuenta[`${areaKey}_${pt.cnt}`] || 0;
      hPartida.getCell(35).numFmt = CURRENCY_FMT;

      for (let col = 1; col <= 36; col++) {
        hPartida.getCell(col).font = { name: 'Tahoma', bold: true, size: 9, color: { argb: 'FF001E47' } };
        hPartida.getCell(col).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
        hPartida.getCell(col).border = {
          top: { style: 'thin', color: { argb: 'FF93C5FD' } },
          bottom: { style: 'thin', color: { argb: 'FF93C5FD' } },
        };
      }
    });

    areaRanges[areaKey] = { firstRow: 5, lastRow: Math.max(5, currentRow - 1) };

    // Fila TOTAL GENERAL de la hoja ADM / COM / OP
    const totRow = ws.getRow(currentRow + 1);
    const areaNetSum = round2(areaItems.reduce((a, b) => a + b.totalNeto87, 0));
    totRow.getCell(11).value = `TOTAL ${meta.shortLabel.toUpperCase()} (NETO 87%)`;
    if (subtotalRows.length > 0) {
      totRow.getCell(21).value = {
        formula: subtotalRows.map((r) => `U${r}`).join('+'),
        result: areaNetSum,
      };
      totRow.getCell(21).numFmt = CURRENCY_FMT;
      GASTOS_MONTHS.forEach((m, mIdx) => {
        const colL = colLetter(22 + mIdx);
        const mSum = round2(areaItems.reduce((a, b) => a + b.mesesNeto87[m.key], 0));
        totRow.getCell(22 + mIdx).value = {
          formula: subtotalRows.map((r) => `${colL}${r}`).join('+'),
          result: mSum,
        };
        totRow.getCell(22 + mIdx).numFmt = CURRENCY_FMT;
      });
      totRow.getCell(34).value = {
        formula: subtotalRows.map((r) => `AH${r}`).join('+'),
        result: areaNetSum,
      };
      totRow.getCell(34).numFmt = CURRENCY_FMT;
    }
    for (let col = 1; col <= 36; col++) {
      totRow.getCell(col).font = { name: 'Tahoma', bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
      totRow.getCell(col).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001E47' } };
    }
  }

  // =========================================================================
  // HOJA 5: PPTO SIST GAST YYYY (Consolidado Oficial para ENDE Corporación)
  // Conectado automáticamente con SUMIFS a PRESUPUESTO ADM, COM y OP
  // =========================================================================
  const consolSheetName = `PPTO SIST GAST ${workspace.fiscalYear}`;
  const wsConsol = wb.addWorksheet(consolSheetName, {
    views: [{ state: 'frozen', xSplit: 5, ySplit: 5 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  wsConsol.columns = [
    { width: 9 },  // A: CCO
    { width: 38 }, // B: CENTRO
    { width: 38 }, // C: DSC. TIPO (GRUPO)
    { width: 34 }, // D: CONCEPTO (CUENTA)
    { width: 16 }, // E: CODIGO (12 dígitos CCO+GRP+CNT)
    ...GASTOS_MONTHS.map(() => ({ width: 13 })), // F..Q: PPTO. ENE .. PPTO. DIC
    { width: 17 }, // R: NETO 87% ANUAL
    { width: 19 }, // S: 100% TOTAL PPTO YYYY (=SUM(F:Q)/0.87)
  ];

  wsConsol.mergeCells('A1:S1');
  const cTitle = wsConsol.getCell('A1');
  cTitle.value = `ENDE DEORURO S.A. · PRESUPUESTO CONSOLIDADO POR SISTEMA Y CENTRO DE COSTO — GESTIÓN ${workspace.fiscalYear}`;
  cTitle.font = { name: 'Tahoma', bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  cTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001E47' } };
  cTitle.alignment = { horizontal: 'left', vertical: 'middle' };
  wsConsol.getRow(1).height = 26;

  wsConsol.mergeCells('A2:S2');
  const cSub = wsConsol.getCell('A2');
  cSub.value = `VERSIÓN: ${workspace.versionName} · CONSOLIDADO OFICIAL PARA ENDE CORPORACIÓN (FÓRMULAS INTERNAS VINCULADAS A ADM, COM Y OP)`;
  cSub.font = { name: 'Tahoma', bold: true, size: 9.5, color: { argb: 'FF002F6C' } };
  cSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
  wsConsol.getRow(2).height = 20;

  const matrixRows = buildConsolidatedCorporacionMatrix(computedAll);

  // Agrupar filas por Sistema de ENDE DEORURO
  const orderedSystems = Array.from(
    new Set([
      ...workspace.centros.map((c) => c.sistema),
      ...matrixRows.map((r) => r.sistema),
    ])
  );

  let cRow = 4;
  const systemSubtotalRows: number[] = [];

  for (const sysName of orderedSystems) {
    const sysRows = matrixRows.filter((r) => r.sistema === sysName);
    if (sysRows.length === 0) continue;

    // Título del Sistema
    wsConsol.mergeCells(`A${cRow}:S${cRow}`);
    const sBanner = wsConsol.getCell(`A${cRow}`);
    sBanner.value = sysName.toUpperCase();
    sBanner.font = { name: 'Tahoma', bold: true, size: 10.5, color: { argb: 'FFFFFFFF' } };
    sBanner.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF003876' } };
    wsConsol.getRow(cRow).height = 21;
    cRow++;

    // Cabecera de columnas de la tabla del sistema
    const sysHeaders = [
      'CCO',
      'CENTRO',
      'DSC. TIPO',
      'CONCEPTO',
      'CODIGO',
      ...GASTOS_MONTHS.map((m) => `PPTO. ${m.shortLabel}`),
      'TOTAL NETO (87%)',
      `100% TOTAL PPTO ${workspace.fiscalYear}`,
    ];
    const hSys = wsConsol.getRow(cRow);
    sysHeaders.forEach((h, idx) => {
      const cell = hSys.getCell(idx + 1);
      cell.value = h;
      cell.font = { name: 'Tahoma', bold: true, size: 8.5, color: { argb: 'FF001E47' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE68A' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = {
        top: { style: 'thin' },
        bottom: { style: 'thin' },
        left: { style: 'thin' },
        right: { style: 'thin' },
      };
    });
    cRow++;

    const firstSysDataRow = cRow;
    for (const rowData of sysRows) {
      const r = wsConsol.getRow(cRow);
      const targetSheet = GASTOS_MACRO_AREAS[rowData.macroArea].sheetName;
      const rangeInfo = areaRanges[rowData.macroArea];

      r.getCell(1).value = Number(rowData.cco) || rowData.cco;
      r.getCell(2).value = rowData.centroNombre;
      r.getCell(3).value = rowData.grupoNombre;
      r.getCell(4).value = rowData.cuentaNombre;
      r.getCell(5).value = rowData.codigoCorporacion;

      GASTOS_MONTHS.forEach((m, mIdx) => {
        const srcCol = colLetter(22 + mIdx); // V..AG en PRESUPUESTO ADM/COM/OP
        const cell = r.getCell(6 + mIdx); // F..Q en PPTO SIST GAST
        cell.value = {
          formula: `SUMIFS('${targetSheet}'!$${srcCol}$${rangeInfo.firstRow}:$${srcCol}$${rangeInfo.lastRow},'${targetSheet}'!$B$${rangeInfo.firstRow}:$B$${rangeInfo.lastRow},$E${cRow})`,
          result: rowData.mesesNeto87[m.key],
        };
        cell.numFmt = CURRENCY_FMT;
      });

      // Columna R (18): Total Neto 87%
      r.getCell(18).value = {
        formula: `SUM(F${cRow}:Q${cRow})`,
        result: rowData.totalNeto87,
      };
      r.getCell(18).numFmt = CURRENCY_FMT;

      // Columna S (19): 100% TOTAL PPTO (=SUM(F:Q)/0.87 igual que la fórmula original de Corporación)
      r.getCell(19).value = {
        formula: `SUM(F${cRow}:Q${cRow})/0.87`,
        result: rowData.totalBruto100,
      };
      r.getCell(19).numFmt = CURRENCY_FMT;

      for (let col = 1; col <= 19; col++) {
        r.getCell(col).font = {
          name: 'Tahoma',
          size: 9,
          bold: col === 19,
        };
        r.getCell(col).border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
      }
      cRow++;
    }

    const lastSysDataRow = cRow - 1;
    const subRow = wsConsol.getRow(cRow);
    systemSubtotalRows.push(cRow);

    subRow.getCell(2).value = `TOTAL ${sysName.toUpperCase()}`;
    GASTOS_MONTHS.forEach((m, mIdx) => {
      const colL = colLetter(6 + mIdx);
      const mSum = round2(sysRows.reduce((a, b) => a + b.mesesNeto87[m.key], 0));
      subRow.getCell(6 + mIdx).value = {
        formula: `SUM(${colL}${firstSysDataRow}:${colL}${lastSysDataRow})`,
        result: mSum,
      };
      subRow.getCell(6 + mIdx).numFmt = CURRENCY_FMT;
    });

    const sysNet = round2(sysRows.reduce((a, b) => a + b.totalNeto87, 0));
    const sysBruto = round2(sysRows.reduce((a, b) => a + b.totalBruto100, 0));
    subRow.getCell(18).value = {
      formula: `SUM(R${firstSysDataRow}:R${lastSysDataRow})`,
      result: sysNet,
    };
    subRow.getCell(18).numFmt = CURRENCY_FMT;

    subRow.getCell(19).value = {
      formula: `SUM(S${firstSysDataRow}:S${lastSysDataRow})`,
      result: sysBruto,
    };
    subRow.getCell(19).numFmt = CURRENCY_FMT;

    for (let col = 1; col <= 19; col++) {
      subRow.getCell(col).font = { name: 'Tahoma', bold: true, size: 9, color: { argb: 'FF001E47' } };
      subRow.getCell(col).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      subRow.getCell(col).border = {
        top: { style: 'thin' },
        bottom: { style: 'double' },
      };
    }

    cRow += 2;
  }

  // GRAN TOTAL ENDE DEORURO S.A. PARA CORPORACIÓN
  if (systemSubtotalRows.length > 0) {
    const grandRow = wsConsol.getRow(cRow);
    grandRow.height = 24;
    grandRow.getCell(2).value = `TOTAL GENERAL PRESUPUESTO DE GASTOS ENDE DEORURO S.A. (${workspace.fiscalYear})`;
    GASTOS_MONTHS.forEach((m, mIdx) => {
      const colL = colLetter(6 + mIdx);
      const mSum = round2(matrixRows.reduce((a, b) => a + b.mesesNeto87[m.key], 0));
      grandRow.getCell(6 + mIdx).value = {
        formula: systemSubtotalRows.map((r) => `${colL}${r}`).join('+'),
        result: mSum,
      };
      grandRow.getCell(6 + mIdx).numFmt = CURRENCY_FMT;
    });

    const totalNetAll = round2(matrixRows.reduce((a, b) => a + b.totalNeto87, 0));
    const totalBrutoAll = round2(matrixRows.reduce((a, b) => a + b.totalBruto100, 0));

    grandRow.getCell(18).value = {
      formula: systemSubtotalRows.map((r) => `R${r}`).join('+'),
      result: totalNetAll,
    };
    grandRow.getCell(18).numFmt = CURRENCY_FMT;

    grandRow.getCell(19).value = {
      formula: systemSubtotalRows.map((r) => `S${r}`).join('+'),
      result: totalBrutoAll,
    };
    grandRow.getCell(19).numFmt = CURRENCY_FMT;

    for (let col = 1; col <= 19; col++) {
      grandRow.getCell(col).font = { name: 'Tahoma', bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
      grandRow.getCell(col).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001E47' } };
    }
  }

  const out = await wb.xlsx.writeBuffer();
  const cleanVer = workspace.versionName
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 36);
  triggerDownloadBlob(out, `PLANILLA_DE_GASTOS_ENDE_DEORURO_${cleanVer}.xlsx`);
}

/**
 * 2. EXPORTADOR LIMPIO POR UNIDAD / ÁREA (PARA ENVIAR A CADA ÁREA DE ENDE DEORURO)
 */
export async function downloadAreaUnitExcel(
  workspace: GastosWorkspace,
  filter: { unitCode?: string; macroArea?: GastosMacroArea }
): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();

  const unitObj = filter.unitCode
    ? workspace.unidades.find((u) => u.code === filter.unitCode)
    : undefined;
  const targetTitle = unitObj
    ? `${unitObj.name} (${unitObj.code})`
    : filter.macroArea
    ? GASTOS_MACRO_AREAS[filter.macroArea].label
    : 'Todas las Unidades';

  const items: GastosComputedItem[] = workspace.items
    .filter((it) => {
      if (filter.unitCode && it.unitCode !== filter.unitCode) return false;
      if (filter.macroArea && it.macroArea !== filter.macroArea) return false;
      return true;
    })
    .map((it) => computeBudgetItem(it, workspace));

  const ws = wb.addWorksheet('Presupuesto Área', {
    views: [{ state: 'frozen', xSplit: 4, ySplit: 5 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  ws.columns = [
    { width: 6 },  // A: N°
    { width: 10 }, // B: UNIDAD
    { width: 24 }, // C: SISTEMA
    { width: 9 },  // D: CUENTA (CNT)
    { width: 32 }, // E: NOMBRE PARTIDA
    { width: 16 }, // F: CODIGO CORPORACION
    { width: 13 }, // G: PROCESO
    { width: 38 }, // H: DESCRIPCION
    { width: 30 }, // I: ITEM
    { width: 10 }, // J: CANTIDAD
    { width: 13 }, // K: P/UNIT. Bs.
    { width: 14 }, // L: TOTAL Bs.
    ...GASTOS_MONTHS.map(() => ({ width: 12 })), // M..X: ENE..DIC
    { width: 15 }, // Y: TOTAL ANUAL
    { width: 16 }, // Z: 100% FACTURADO
    { width: 36 }, // AA: JUSTIFICACION
  ];

  ws.mergeCells('A1:AA1');
  const title = ws.getCell('A1');
  title.value = `ENDE DEORURO S.A. · PLANILLA DE PRESUPUESTO DE GASTOS ${workspace.fiscalYear} — ${targetTitle.toUpperCase()}`;
  title.font = { name: 'Tahoma', bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001E47' } };
  title.alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getRow(1).height = 26;

  const topeUnit = filter.unitCode ? workspace.topesPorUnidad[filter.unitCode] || 0 : 0;
  ws.mergeCells('A2:AA2');
  const sub = ws.getCell('A2');
  sub.value = `VERSIÓN: ${workspace.versionName} · FECHA EMISIÓN: ${new Date().toLocaleDateString('es-BO')}${
    topeUnit > 0 ? ` · TOPE ASIGNADO AL ÁREA: Bs. ${topeUnit.toLocaleString('es-BO', { minimumFractionDigits: 2 })}` : ''
  }`;
  sub.font = { name: 'Tahoma', bold: true, size: 9.5, color: { argb: 'FF002F6C' } };
  sub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
  ws.getRow(2).height = 21;

  const headers = [
    'N°',
    'UNIDAD',
    'SISTEMA',
    'CNT',
    'PARTIDA / CUENTA',
    'CÓDIGO CORP.',
    'PROCESO',
    'DESCRIPCIÓN ACTIVIDAD',
    'ÍTEM',
    'CANTIDAD',
    'P/UNIT. Bs.',
    'TOTAL Bs.',
    ...GASTOS_MONTHS.map((m) => m.shortLabel),
    'SUMA ANUAL',
    '100% PPTO CORP.',
    'JUSTIFICACIÓN TÉCNICA',
  ];

  const hRow = ws.getRow(5);
  hRow.height = 22;
  headers.forEach((h, i) => {
    const c = hRow.getCell(i + 1);
    c.value = h;
    c.font = { name: 'Tahoma', bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF002F6C' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  });

  let rIdx = 6;
  items.forEach((it, idx) => {
    const r = ws.getRow(rIdx);
    r.getCell(1).value = idx + 1;
    r.getCell(2).value = it.unitCode;
    r.getCell(3).value = it.sistema;
    r.getCell(4).value = it.cnt;
    r.getCell(5).value = it.cuentaNombre;
    r.getCell(6).value = it.codigoCorporacion;
    r.getCell(7).value = it.proceso;
    r.getCell(8).value = it.descripcion;
    r.getCell(9).value = it.item;
    r.getCell(10).value = it.cantidad;
    r.getCell(10).numFmt = QTY_FMT;
    r.getCell(11).value = it.precioUnitario;
    r.getCell(11).numFmt = CURRENCY_FMT;
    r.getCell(12).value = { formula: `J${rIdx}*K${rIdx}`, result: it.totalCantidadPrecio };
    r.getCell(12).numFmt = CURRENCY_FMT;

    GASTOS_MONTHS.forEach((m, mIdx) => {
      const c = r.getCell(13 + mIdx);
      c.value = it.meses[m.key];
      c.numFmt = CURRENCY_FMT;
    });

    r.getCell(25).value = { formula: `SUM(M${rIdx}:X${rIdx})`, result: it.totalProgramadoAnual };
    r.getCell(25).numFmt = CURRENCY_FMT;

    r.getCell(26).value =
      workspace.taxMode === 'NETO_87_A_100'
        ? { formula: `Y${rIdx}/0.87`, result: it.totalBruto100 }
        : { formula: `Y${rIdx}`, result: it.totalBruto100 };
    r.getCell(26).numFmt = CURRENCY_FMT;

    r.getCell(27).value = it.justificacion;

    for (let col = 1; col <= 27; col++) {
      r.getCell(col).font = { name: 'Tahoma', size: 9 };
      r.getCell(col).border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    }
    rIdx++;
  });

  if (items.length > 0) {
    const lastRow = rIdx - 1;
    const tRow = ws.getRow(rIdx);
    tRow.height = 23;
    tRow.getCell(5).value = `TOTAL ${targetTitle.toUpperCase()}`;
    tRow.getCell(12).value = {
      formula: `SUM(L6:L${lastRow})`,
      result: round2(items.reduce((a, b) => a + b.totalCantidadPrecio, 0)),
    };
    tRow.getCell(12).numFmt = CURRENCY_FMT;

    GASTOS_MONTHS.forEach((m, mIdx) => {
      const colL = colLetter(13 + mIdx);
      tRow.getCell(13 + mIdx).value = {
        formula: `SUM(${colL}6:${colL}${lastRow})`,
        result: round2(items.reduce((a, b) => a + b.meses[m.key], 0)),
      };
      tRow.getCell(13 + mIdx).numFmt = CURRENCY_FMT;
    });

    tRow.getCell(25).value = {
      formula: `SUM(Y6:Y${lastRow})`,
      result: round2(items.reduce((a, b) => a + b.totalProgramadoAnual, 0)),
    };
    tRow.getCell(25).numFmt = CURRENCY_FMT;

    tRow.getCell(26).value = {
      formula: `SUM(Z6:Z${lastRow})`,
      result: round2(items.reduce((a, b) => a + b.totalBruto100, 0)),
    };
    tRow.getCell(26).numFmt = CURRENCY_FMT;

    for (let col = 1; col <= 27; col++) {
      tRow.getCell(col).font = { name: 'Tahoma', bold: true, size: 9.5, color: { argb: 'FFFFFFFF' } };
      tRow.getCell(col).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001E47' } };
    }
  }

  const out = await wb.xlsx.writeBuffer();
  const slug = (filter.unitCode || filter.macroArea || 'GENERAL').toUpperCase();
  triggerDownloadBlob(out, `PPTO_${workspace.fiscalYear}_ENDE_DEORURO_AREA_${slug}.xlsx`);
}

function cellText(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if ('result' in obj && obj.result !== undefined && obj.result !== null) {
      return String(obj.result).trim();
    }
    if ('richText' in obj && Array.isArray(obj.richText)) {
      return obj.richText.map((t: { text?: string }) => t.text || '').join('').trim();
    }
  }
  return String(val).trim();
}

function cellNum(val: unknown): number {
  const txt = cellText(val).replace(/,/g, '');
  const n = Number(txt);
  return Number.isFinite(n) ? round2(n) : 0;
}

/**
 * 3. IMPORTADOR INTELIGENTE DE PLANILLAS EXCEL (TANTO DE ÁREA COMO FORMATO CORPORATIVO)
 */
export async function parseImportedGastosExcel(
  file: File,
  workspace: GastosWorkspace,
  defaultMacroArea: GastosMacroArea = 'ADM',
  defaultUnitCode = 'SAF'
): Promise<{ imported: GastosBudgetItem[]; warnings: string[] }> {
  const { default: ExcelJS } = await import('exceljs');
  const buf = await file.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);

  const imported: GastosBudgetItem[] = [];
  const warnings: string[] = [];
  const now = new Date().toISOString();

  for (const ws of wb.worksheets) {
    const sheetUpper = ws.name.trim().toUpperCase();
    if (sheetUpper === 'PARTIDAS' || sheetUpper.startsWith('PPTO SIST')) continue;

    const detectedMacro: GastosMacroArea = sheetUpper.includes('COM')
      ? 'COM'
      : sheetUpper.includes('OP')
      ? 'OP'
      : defaultMacroArea;

    // Buscar fila de cabeceras en las primeras 10 filas
    let headerRowIdx = -1;
    const colMap: Record<string, number> = {};

    for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
      const row = ws.getRow(r);
      const foundCols: Record<string, number> = {};
      for (let c = 1; c <= Math.min(40, ws.columnCount); c++) {
        const h = cellText(row.getCell(c).value)
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toUpperCase();
        if (!h) continue;
        if (h === 'DESCRIPCION' || h.includes('DESCRIPCION ACTIVIDAD')) foundCols.desc = c;
        if (h === 'ITEM') foundCols.item = c;
        if (h === 'CANTIDAD') foundCols.qty = c;
        if (h.includes('P/UNIT')) foundCols.price = c;
        if (h === 'CNT.2' || h === 'CNT') foundCols.cnt = c;
        if (h === 'CUENTA' || h.includes('PARTIDA')) foundCols.cuenta = c;
        if (h === 'UNIDAD') foundCols.unidad = c;
        if (h === 'SISTEMA' || h === 'SESITEMA') foundCols.sistema = c;
        if (h.includes('SOLICITANTE')) foundCols.solicitante = c;
        if (h === 'PROCESO') foundCols.proceso = c;
        if (h.includes('JUSTIFICACION')) foundCols.justificacion = c;
        if (h === 'ENERO' || h === 'ENE') foundCols.ene = c;
      }
      if (foundCols.desc && foundCols.qty && foundCols.price) {
        headerRowIdx = r;
        Object.assign(colMap, foundCols);
        break;
      }
    }

    if (headerRowIdx < 0) continue;

    for (let r = headerRowIdx + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const desc = cellText(row.getCell(colMap.desc).value);
      const itemTxt = colMap.item ? cellText(row.getCell(colMap.item).value) : '';
      const qty = cellNum(row.getCell(colMap.qty).value);
      const price = cellNum(row.getCell(colMap.price).value);

      // Ignorar filas vacías, filas de subtotal o totales
      if (!desc && !itemTxt) continue;
      if (/^TOTAL\b|^SUBTOTAL/i.test(desc)) continue;
      if (qty <= 0 && price <= 0) continue;

      const rawCnt = colMap.cnt ? cellText(row.getCell(colMap.cnt).value) : '';
      const rawCuenta = colMap.cuenta ? cellText(row.getCell(colMap.cuenta).value).toUpperCase() : '';

      const matchedPartida =
        workspace.partidas.find((p) => p.cnt === rawCnt) ||
        workspace.partidas.find((p) => p.cuenta.toUpperCase() === rawCuenta) ||
        workspace.partidas.find((p) => p.areas.includes(detectedMacro)) ||
        workspace.partidas[0];

      const rawUnit = colMap.unidad ? cellText(row.getCell(colMap.unidad).value).toUpperCase() : '';
      const matchedUnit =
        workspace.unidades.find((u) => u.code.toUpperCase() === rawUnit) ||
        workspace.unidades.find((u) => u.macroArea === detectedMacro) ||
        workspace.unidades.find((u) => u.code === defaultUnitCode);

      const rawSys = colMap.sistema ? cellText(row.getCell(colMap.sistema).value).toUpperCase() : '';
      const matchedCenter =
        workspace.centros.find(
          (c) => c.macroArea === detectedMacro && c.sistema.toUpperCase().includes(rawSys) && rawSys.length > 2
        ) ||
        workspace.centros.find((c) => c.sistema === matchedUnit?.defaultSistema) ||
        workspace.centros[0];

      const meses: GastosMonthlySchedule = emptyMonthlySchedule();
      let monthSum = 0;
      if (colMap.ene) {
        GASTOS_MONTHS.forEach((m, idx) => {
          const val = cellNum(row.getCell(colMap.ene + idx).value);
          meses[m.key] = val;
          monthSum += val;
        });
      }

      const calcTotal = round2(qty * price);
      const finalMeses = monthSum > 0 ? meses : distributeEqually12Months(calcTotal);

      const rawProceso = colMap.proceso
        ? cellText(row.getCell(colMap.proceso).value).toUpperCase()
        : 'NUEVO';
      const proceso: GastosBudgetItem['proceso'] =
        rawProceso === 'CONTINUIDAD' || rawProceso === 'RECURRENTE' ? rawProceso : 'NUEVO';

      imported.push({
        id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${r}`,
        macroArea: detectedMacro,
        sistema: matchedCenter?.sistema || 'SISTEMA ORURO URBANO',
        unitCode: matchedUnit?.code || defaultUnitCode,
        cnt: matchedPartida.cnt,
        solicitante: colMap.solicitante
          ? cellText(row.getCell(colMap.solicitante).value) || matchedUnit?.name || ''
          : matchedUnit?.name || '',
        proceso,
        descripcion: desc || itemTxt,
        item: itemTxt || desc,
        cantidad: qty > 0 ? qty : 1,
        precioUnitario: price,
        meses: finalMeses,
        justificacion: colMap.justificacion
          ? cellText(row.getCell(colMap.justificacion).value)
          : '',
        status: 'Validado',
        updatedAt: now,
      });
    }
  }

  if (imported.length === 0) {
    warnings.push(
      'No se encontraron filas con Descripción, Cantidad y Precio Unitario mayores a 0 en el archivo seleccionado.'
    );
  }

  return { imported, warnings };
}

/**
 * 4. EXPORTADOR DE REPORTE ESTADÍSTICO EJECUTIVO PARA GERENCIA Y CORPORACIÓN
 *    (3 Hojas: 1. Flujo Mensual y Macro-Áreas | 2. Grupos y Top Partidas | 3. Ranking Unidades y Sistemas)
 */
export async function downloadEstadisticasEjecutivasExcel(
  workspace: GastosWorkspace
): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ENDE DEORURO S.A. - Estadísticas de Presupuesto';

  const items = workspace.items.map((it) => computeBudgetItem(it, workspace));
  const grandBruto = round2(items.reduce((a, b) => a + b.totalBruto100, 0));
  const grandNeto = round2(items.reduce((a, b) => a + b.totalNeto87, 0));

  // HOJA 1: FLUJO MENSUAL Y MACRO-ÁREAS
  const ws1 = wb.addWorksheet('1. Flujo Mensual y Áreas', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  ws1.columns = [
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 20 },
    { width: 20 },
    { width: 14 },
  ];

  ws1.mergeCells('A1:G1');
  ws1.getCell('A1').value = `ENDE DEORURO S.A. · INFORME ESTADÍSTICO DE PRESUPUESTO DE GASTOS ${workspace.fiscalYear}`;
  ws1.getCell('A1').font = { name: 'Tahoma', bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  ws1.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001E47' } };
  ws1.getRow(1).height = 25;

  ws1.mergeCells('A2:G2');
  ws1.getCell('A2').value = `VERSIÓN: ${workspace.versionName} · TOTAL NETO 87%: Bs. ${grandNeto.toLocaleString('es-BO', { minimumFractionDigits: 2 })} · 100% CORPORACIÓN: Bs. ${grandBruto.toLocaleString('es-BO', { minimumFractionDigits: 2 })}`;
  ws1.getCell('A2').font = { name: 'Tahoma', bold: true, size: 9.5, color: { argb: 'FF002F6C' } };
  ws1.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };

  const h1 = ['MES', 'ADM (100% Bs.)', 'COM (100% Bs.)', 'OP (100% Bs.)', 'TOTAL NETO 87%', 'TOTAL 100% CORP.', '% DEL AÑO'];
  const hr1 = ws1.getRow(4);
  h1.forEach((txt, i) => {
    const c = hr1.getCell(i + 1);
    c.value = txt;
    c.font = { name: 'Tahoma', bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF002F6C' } };
    c.alignment = { horizontal: 'center' };
  });

  GASTOS_MONTHS.forEach((m, idx) => {
    const r = ws1.getRow(5 + idx);
    const admNet = round2(items.filter((i) => i.macroArea === 'ADM').reduce((a, b) => a + b.mesesNeto87[m.key], 0));
    const comNet = round2(items.filter((i) => i.macroArea === 'COM').reduce((a, b) => a + b.mesesNeto87[m.key], 0));
    const opNet = round2(items.filter((i) => i.macroArea === 'OP').reduce((a, b) => a + b.mesesNeto87[m.key], 0));
    const netTot = round2(admNet + comNet + opNet);
    const brutoTot = round2(netTot / 0.87);

    r.getCell(1).value = m.label;
    r.getCell(2).value = round2(admNet / 0.87);
    r.getCell(3).value = round2(comNet / 0.87);
    r.getCell(4).value = round2(opNet / 0.87);
    r.getCell(5).value = netTot;
    r.getCell(6).value = brutoTot;
    r.getCell(7).value = grandBruto > 0 ? round2((brutoTot / grandBruto) * 100) / 100 : 0;

    for (let col = 2; col <= 6; col++) r.getCell(col).numFmt = CURRENCY_FMT;
    r.getCell(7).numFmt = '0.00%';
    for (let col = 1; col <= 7; col++) r.getCell(col).font = { name: 'Tahoma', size: 9 };
  });

  const totM = ws1.getRow(17);
  totM.getCell(1).value = 'TOTAL ANUAL';
  for (let col = 2; col <= 6; col++) {
    const colL = colLetter(col);
    totM.getCell(col).value = { formula: `SUM(${colL}5:${colL}16)` };
    totM.getCell(col).numFmt = CURRENCY_FMT;
  }
  totM.getCell(7).value = 1;
  totM.getCell(7).numFmt = '0.00%';
  for (let col = 1; col <= 7; col++) {
    totM.getCell(col).font = { name: 'Tahoma', bold: true, size: 9.5, color: { argb: 'FFFFFFFF' } };
    totM.getCell(col).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001E47' } };
  }

  // HOJA 2: ¿EN QUÉ SE GASTA MÁS? (RANKING DE PARTIDAS Y EJECUCIÓN)
  const ws2 = wb.addWorksheet('2. En Qué Se Gasta Más');
  ws2.columns = [
    { width: 6 },
    { width: 12 },
    { width: 40 },
    { width: 38 },
    { width: 9 },
    { width: 18 },
    { width: 18 },
    { width: 14 },
    { width: 13 },
  ];

  const h2 = [
    '#',
    'CUENTA (CNT)',
    'RUBRO / PARTIDA',
    'GRUPO PRESUPUESTARIO',
    'ÍTEMS',
    'PRESUPUESTADO 100%',
    'COMPRADO REAL (Bs.)',
    '% EJECUCIÓN',
    '% PESO TOTAL',
  ];
  const hr2 = ws2.getRow(2);
  h2.forEach((txt, i) => {
    const c = hr2.getCell(i + 1);
    c.value = txt;
    c.font = { name: 'Tahoma', bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001E47' } };
  });

  const ptMap = new Map<
    string,
    { cnt: string; cuenta: string; grupo: string; count: number; bruto: number; execBruto: number }
  >();
  for (const it of items) {
    const cur = ptMap.get(it.cnt) || {
      cnt: it.cnt,
      cuenta: it.cuentaNombre,
      grupo: `${it.grp} - ${it.grupoNombre}`,
      count: 0,
      bruto: 0,
      execBruto: 0,
    };
    cur.count += 1;
    cur.bruto = round2(cur.bruto + it.totalBruto100);
    cur.execBruto = round2(cur.execBruto + it.ejecutadoBruto100);
    ptMap.set(it.cnt, cur);
  }

  Array.from(ptMap.values())
    .sort((a, b) => b.bruto - a.bruto)
    .forEach((pt, idx) => {
      const r = ws2.getRow(3 + idx);
      r.getCell(1).value = idx + 1;
      r.getCell(2).value = pt.cnt;
      r.getCell(3).value = pt.cuenta;
      r.getCell(4).value = pt.grupo;
      r.getCell(5).value = pt.count;
      r.getCell(6).value = pt.bruto;
      r.getCell(6).numFmt = CURRENCY_FMT;
      r.getCell(7).value = pt.execBruto;
      r.getCell(7).numFmt = CURRENCY_FMT;
      r.getCell(8).value = pt.bruto > 0 ? round2((pt.execBruto / pt.bruto) * 100) / 100 : 0;
      r.getCell(8).numFmt = '0.00%';
      r.getCell(9).value = grandBruto > 0 ? round2((pt.bruto / grandBruto) * 100) / 100 : 0;
      r.getCell(9).numFmt = '0.00%';
      for (let col = 1; col <= 9; col++) r.getCell(col).font = { name: 'Tahoma', size: 9 };
    });

  // HOJA 3: ¿QUÉ ÁREA COMPRA MÁS, SÍ EJECUTA Y EN QUÉ GASTA MÁS?
  const ws3 = wb.addWorksheet('3. Quién Compra Más y Ejecuta');
  ws3.columns = [
    { width: 6 },
    { width: 9 },
    { width: 36 },
    { width: 9 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 14 },
    { width: 22 },
    { width: 42 },
  ];

  const h3 = [
    '#',
    'ÁREA',
    'UNIDAD ENDE DEORURO',
    'ÍTEMS',
    'PRESUPUESTADO 100%',
    'COMPRADO REAL (Bs.)',
    'SALDO SIN EJECUTAR',
    '% EJECUCIÓN',
    '¿EJECUTA?',
    '¿EN QUÉ GASTA MÁS ESTA ÁREA?',
  ];
  const hr3 = ws3.getRow(2);
  h3.forEach((txt, i) => {
    const c = hr3.getCell(i + 1);
    c.value = txt;
    c.font = { name: 'Tahoma', bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001E47' } };
  });

  workspace.unidades
    .map((u) => {
      const uList = items.filter((i) => i.unitCode === u.code);
      const bruto = round2(uList.reduce((a, b) => a + b.totalBruto100, 0));
      const execBruto = round2(uList.reduce((a, b) => a + b.ejecutadoBruto100, 0));
      const saldo = round2(Math.max(0, bruto - execBruto));
      const execRatio = bruto > 0 ? execBruto / bruto : 0;

      const rubroCount = new Map<string, { cuenta: string; monto: number }>();
      for (const it of uList) {
        const cur = rubroCount.get(it.cnt) || { cuenta: it.cuentaNombre, monto: 0 };
        cur.monto = round2(cur.monto + it.totalBruto100);
        rubroCount.set(it.cnt, cur);
      }
      const topRubro = Array.from(rubroCount.values()).sort((a, b) => b.monto - a.monto)[0];

      return {
        u,
        count: uList.length,
        bruto,
        execBruto,
        saldo,
        execRatio,
        topRubroTxt: topRubro ? `${topRubro.cuenta} (Bs. ${topRubro.monto.toLocaleString('es-BO', { minimumFractionDigits: 2 })})` : 'Sin compras registradas',
      };
    })
    .sort((a, b) => b.execBruto - a.execBruto || b.bruto - a.bruto)
    .forEach((row, idx) => {
      const r = ws3.getRow(3 + idx);
      const pct100 = row.execRatio * 100;
      const verdict =
        row.bruto <= 0
          ? 'SIN PRESUPUESTO'
          : pct100 >= 75
          ? 'SÍ EJECUTA (ALTA)'
          : pct100 >= 30
          ? 'EJECUCIÓN PARCIAL'
          : 'BAJA / NO EJECUTA';

      r.getCell(1).value = idx + 1;
      r.getCell(2).value = row.u.macroArea;
      r.getCell(3).value = `${row.u.name} (${row.u.code})`;
      r.getCell(4).value = row.count;
      r.getCell(5).value = row.bruto;
      r.getCell(5).numFmt = CURRENCY_FMT;
      r.getCell(6).value = row.execBruto;
      r.getCell(6).numFmt = CURRENCY_FMT;
      r.getCell(7).value = row.saldo;
      r.getCell(7).numFmt = CURRENCY_FMT;
      r.getCell(8).value = round2(pct100) / 100;
      r.getCell(8).numFmt = '0.00%';
      r.getCell(9).value = verdict;
      r.getCell(10).value = row.topRubroTxt;
      for (let col = 1; col <= 10; col++) r.getCell(col).font = { name: 'Tahoma', size: 9 };
    });

  const out = await wb.xlsx.writeBuffer();
  triggerDownloadBlob(out, `ESTADISTICAS_PPTO_${workspace.fiscalYear}_ENDE_DEORURO.xlsx`);
}
