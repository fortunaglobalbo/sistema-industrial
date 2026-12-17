import {
  cleanAiSummaryText,
  formatFriendlyLabel,
  type SecretariaDocument,
} from './secretariaTypes';

export async function downloadSecretariaExcel(
  records: SecretariaDocument[],
  subtitle?: string
): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Libro Correspondencia', {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: '1:5',
    },
  });

  sheet.columns = [
    { width: 9 },  // N° Reg
    { width: 11 }, // Flujo
    { width: 12 }, // Fecha
    { width: 9 },  // Hora
    { width: 14 }, // Tipo Doc
    { width: 20 }, // N° CITE
    { width: 28 }, // Procedencia / Remitente
    { width: 28 }, // Área Destino
    { width: 42 }, // Referencia / Asunto
    { width: 12 }, // Fojas
    { width: 13 }, // Prioridad
    { width: 13 }, // Estado
    { width: 32 }, // Archivos Adjuntos
    { width: 28 }, // Observaciones
  ];

  sheet.mergeCells('B1:N1');
  const titleCell = sheet.getCell('B1');
  titleCell.value = 'ENDE DEORURO S.A. · LIBRO DIGITAL DE CORRESPONDENCIA Y ARCHIVOS — SECRETARÍA';
  titleCell.font = { name: 'Tahoma', bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };

  sheet.mergeCells('A2:N2');
  const subCell = sheet.getCell('A2');
  subCell.value =
    subtitle ||
    `REPORTE GENERADO EL ${new Date().toLocaleDateString('es-BO')} · TOTAL REGISTROS: ${records.length}`;
  subCell.font = { name: 'Tahoma', bold: true, size: 10, color: { argb: 'FF002F6C' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left' };
  sheet.getRow(2).height = 24;

  sheet.mergeCells('A3:N3');
  sheet.getCell('A3').value =
    'Control oficial de recepción, derivación por área, clasificación documental (Nota / Carta / Informe) y repositorio digital.';
  sheet.getCell('A3').font = { name: 'Tahoma', italic: true, size: 9, color: { argb: 'FF475569' } };
  sheet.getRow(3).height = 18;

  sheet.addRow([]);

  const headerRow = sheet.addRow([
    'N° Reg.',
    'Flujo',
    'Fecha',
    'Hora',
    'Tipo Doc.',
    'N° CITE / Doc.',
    'Procedencia / Remitente',
    'Área Destino',
    'Referencia / Asunto',
    'Fojas',
    'Prioridad',
    'Estado',
    'Archivos Digitales',
    'Observaciones / Proveído',
  ]);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF002F6C' } };
    cell.font = { name: 'Tahoma', bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF001E47' } },
      bottom: { style: 'medium', color: { argb: 'FFFFB800' } },
      left: { style: 'thin', color: { argb: 'FF004B93' } },
      right: { style: 'thin', color: { argb: 'FF004B93' } },
    };
  });

  records.forEach((doc, idx) => {
    const senderInfo = doc.sender_name
      ? `${doc.sender_unit}\n(${doc.sender_name})`
      : doc.sender_unit;
    const targetInfo = doc.target_person
      ? `${doc.target_area}\n(${doc.target_person})`
      : doc.target_area;
    const filesSummary =
      doc.attachments.length > 0
        ? `${doc.attachments.length} archivo(s):\n` +
          doc.attachments
            .map((a) => {
              const cleaned = cleanAiSummaryText(a.aiSummary);
              return `${a.name}${cleaned ? `\nResumen IA: ${cleaned.replace(/\n+/g, ' ')}` : ''}`;
            })
            .join('\n\n')
        : 'Pendiente de digitalizar';

    const row = sheet.addRow([
      doc.correlative_number,
      doc.flow_direction,
      doc.received_date,
      doc.received_time,
      doc.doc_type,
      doc.cite_number,
      senderInfo,
      targetInfo,
      doc.subject,
      doc.folios,
      doc.priority,
      doc.status,
      filesSummary,
      doc.observations || '',
    ]);

    row.height = Math.max(24, 16 + doc.attachments.length * 14);
    const bgHex = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';

    const isUrgent = doc.priority === 'Urgente' || doc.priority === 'Muy Urgente';
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: colNumber === 11 && isUrgent ? 'FFFEE2E2' : bgHex },
      };
      cell.font = {
        name: 'Tahoma',
        size: 9,
        color: { argb: colNumber === 11 && isUrgent ? 'FFB91C1C' : 'FF0F172A' },
        bold: colNumber === 1 || colNumber === 5 || (colNumber === 11 && isUrgent),
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNumber <= 5 || colNumber === 10 || colNumber === 11 || colNumber === 12 ? 'center' : 'left',
        wrapText: true,
      };
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'hair', color: { argb: 'FFE2E8F0' } },
        right: { style: 'hair', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  // Fondo institucional fila 1 y logo ENDE
  sheet.getRow(1).height = 46;
  sheet.getRow(1).eachCell({ includeEmpty: true }, (c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001E47' } };
  });

  try {
    const logoResponse = await fetch('/logo_ende_deoruro.png');
    if (logoResponse.ok) {
      const logoBytes = new Uint8Array(await logoResponse.arrayBuffer());
      let binary = '';
      for (const byte of logoBytes) binary += String.fromCharCode(byte);
      const logo = book.addImage({
        base64: 'data:image/png;base64,' + btoa(binary),
        extension: 'png',
      });
      sheet.addImage(logo, { tl: { col: 0, row: 0 }, ext: { width: 88, height: 42 } });
    }
  } catch {
    // Continuar exportación aunque falle la carga de imagen
  }

  sheet.pageSetup.printArea = 'A1:N' + sheet.rowCount;
  sheet.headerFooter.oddFooter = 'ENDE DEORURO S.A. · Secretaría · Página &P de &N';

  const bytes = await book.xlsx.writeBuffer();
  const url = URL.createObjectURL(
    new Blob([bytes as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `Libro_Secretaria_ENDE_${new Date().toISOString().split('T')[0]}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatDateDdMmYyyy(isoDate: string): string {
  const parts = (isoDate || '').split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoDate || '';
}

/**
 * Descarga la Hoja de Ruta oficial aprobada GAF-05-01 en Excel (.xlsx) rellenada con los datos del documento
 */
export async function downloadHojaDeRutaGafExcel(
  doc: SecretariaDocument,
  options?: { responsibleName?: string; prefillPass1?: boolean }
): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const tplRes = await fetch('/templates/GAF-05-01_ENDE_DEORURO.xlsx');
  if (!tplRes.ok) {
    throw new Error('No se encontró la plantilla oficial GAF-05-01.');
  }

  const tplBuffer = await tplRes.arrayBuffer();
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(tplBuffer);

  const sheet = book.worksheets[0];
  if (!sheet) {
    throw new Error('La plantilla GAF-05-01 no contiene hojas válidas.');
  }

  const formattedDate = formatDateDdMmYyyy(doc.received_date);
  const receptionDateTime = doc.received_time
    ? `${formattedDate} ${doc.received_time}`
    : formattedDate;
  const senderDisplay = doc.sender_name
    ? `${doc.sender_name} - ${formatFriendlyLabel(doc.sender_unit)}`
    : formatFriendlyLabel(doc.sender_unit);
  const targetDisplay = doc.target_person
    ? `${formatFriendlyLabel(doc.target_area)} (${doc.target_person})`
    : formatFriendlyLabel(doc.target_area);

  sheet.getCell('C5').value = receptionDateTime;
  sheet.getCell('F5').value = String(doc.correlative_number).padStart(4, '0');
  sheet.getCell('H5').value = options?.responsibleName || doc.created_by || 'Secretaría';

  sheet.getCell('C6').value = senderDisplay;
  sheet.getCell('H6').value = doc.cite_number && doc.cite_number !== 'S/N' ? doc.cite_number : 'S/N';

  sheet.getCell('C7').value = `${formatFriendlyLabel(doc.doc_type).toUpperCase()} — ${doc.subject}`;

  sheet.getCell('C8').value = formattedDate;
  sheet.getCell('F8').value = doc.folios || '1';

  if (options?.prefillPass1 !== false) {
    sheet.getCell('D11').value = targetDisplay;
    if (doc.observations) {
      sheet.getCell('B12').value = doc.observations;
    }
  }

  const outBytes = await book.xlsx.writeBuffer();
  const url = URL.createObjectURL(
    new Blob([outBytes as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `GAF-05-01_Hoja_de_Ruta_${String(doc.correlative_number).padStart(4, '0')}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
