export type GastosMacroArea = 'ADM' | 'COM' | 'OP';

export type GastosTaxMode = 'NETO_87_A_100' | 'FACTURADO_100';

export type GastosItemStatus = 'Borrador' | 'Enviado a Área' | 'Validado' | 'Aprobado Corporación';

export type GastosMonthKey =
  | 'ene'
  | 'feb'
  | 'mar'
  | 'abr'
  | 'may'
  | 'jun'
  | 'jul'
  | 'ago'
  | 'sep'
  | 'oct'
  | 'nov'
  | 'dic';

export const GASTOS_MONTHS: { key: GastosMonthKey; label: string; shortLabel: string; colIndex: number }[] = [
  { key: 'ene', label: 'ENERO', shortLabel: 'ENE', colIndex: 0 },
  { key: 'feb', label: 'FEBRERO', shortLabel: 'FEB', colIndex: 1 },
  { key: 'mar', label: 'MARZO', shortLabel: 'MAR', colIndex: 2 },
  { key: 'abr', label: 'ABRIL', shortLabel: 'ABR', colIndex: 3 },
  { key: 'may', label: 'MAYO', shortLabel: 'MAY', colIndex: 4 },
  { key: 'jun', label: 'JUNIO', shortLabel: 'JUN', colIndex: 5 },
  { key: 'jul', label: 'JULIO', shortLabel: 'JUL', colIndex: 6 },
  { key: 'ago', label: 'AGOSTO', shortLabel: 'AGOS', colIndex: 7 },
  { key: 'sep', label: 'SEPTIEMBRE', shortLabel: 'SEP', colIndex: 8 },
  { key: 'oct', label: 'OCTUBRE', shortLabel: 'OCT', colIndex: 9 },
  { key: 'nov', label: 'NOVIEMBRE', shortLabel: 'NOV', colIndex: 10 },
  { key: 'dic', label: 'DICIEMBRE', shortLabel: 'DIC', colIndex: 11 },
];

export type GastosMonthlySchedule = Record<GastosMonthKey, number>;

export interface GastosMacroAreaMeta {
  id: GastosMacroArea;
  sheetName: string;
  label: string;
  shortLabel: string;
  badgeClass: string;
  headerBgClass: string;
}

export const GASTOS_MACRO_AREAS: Record<GastosMacroArea, GastosMacroAreaMeta> = {
  ADM: {
    id: 'ADM',
    sheetName: 'PRESUPUESTO ADM',
    label: 'Presupuesto Administración (ADM)',
    shortLabel: 'Administración (ADM)',
    badgeClass: 'bg-purple-100 text-purple-950 border-purple-300',
    headerBgClass: 'from-[#001e47] to-[#2e1065]',
  },
  COM: {
    id: 'COM',
    sheetName: 'PRESUPUESTO COM',
    label: 'Presupuesto Comercial (COM)',
    shortLabel: 'Comercial (COM)',
    badgeClass: 'bg-emerald-100 text-emerald-950 border-emerald-300',
    headerBgClass: 'from-[#001e47] to-[#064e3b]',
  },
  OP: {
    id: 'OP',
    sheetName: 'PRESUPUESTO OP',
    label: 'Presupuesto Operación y Distribución (OP)',
    shortLabel: 'Operación / Distribución (OP)',
    badgeClass: 'bg-blue-100 text-blue-950 border-blue-300',
    headerBgClass: 'from-[#001e47] to-[#003876]',
  },
};

export interface GastosAccountPartida {
  cnt: string; // 5 dígitos (ej. 33400)
  cuenta: string; // ej. ACCESORIOS DE COMPUTACION
  grp: string; // 2 dígitos (ej. 54)
  grupo: string; // ej. MATERIALES, REPUESTOS, COMBUSTIBLES Y LUBRICANTES
  areas: GastosMacroArea[];
}

export interface GastosCostCenter {
  id: string;
  sistema: string; // ej. ORURO URBANO, CHALLAPATA, GERENCIA GENERAL
  macroArea: GastosMacroArea;
  cco: string; // 5 dígitos Centro de Costo (ej. 61121)
  centroNombre: string; // ej. ADMINISTRACIÓN SISTEMA ORURO
}

export interface GastosOrgUnit {
  code: string; // ej. TI, SISO, MURB, ODECO
  name: string; // ej. IT (Sistemas / Informática)
  macroArea: GastosMacroArea;
  defaultSistema: string;
  responsibleHint?: string;
}

export interface GastosBudgetItem {
  id: string;
  macroArea: GastosMacroArea;
  sistema: string; // Ej. ORURO URBANO
  unitCode: string; // Ej. SISO, TI, MURB
  cnt: string; // Cuenta 5 dígitos (ej. 31120)
  solicitante: string;
  proceso: 'NUEVO' | 'CONTINUIDAD' | 'RECURRENTE';
  descripcion: string; // Actividad o proceso general
  item: string; // Ítem específico
  cantidad: number;
  precioUnitario: number;
  meses: GastosMonthlySchedule;
  montoEjecutado?: number; // Monto real comprado / ejecutado en Bs. (misma base que Total Ítem)
  nroOrdenCompra?: string; // N° Orden de Compra / Contrato / Factura (opcional)
  justificacion: string;
  status: GastosItemStatus;
  updatedAt: string;
}

export interface GastosComputedItem extends GastosBudgetItem {
  cco: string;
  centroNombre: string;
  grp: string;
  grupoNombre: string;
  cuentaNombre: string;
  unitName: string;
  codigoCorporacion: string; // 12 dígitos: CCO + GRP + CNT
  totalCantidadPrecio: number; // Cantidad * P/Unit.
  totalProgramadoAnual: number; // Suma Enero..Diciembre
  diferenciaCuadre: number; // totalCantidadPrecio - totalProgramadoAnual
  isCuadrado: boolean;
  mesesNeto87: GastosMonthlySchedule;
  totalNeto87: number;
  totalBruto100: number;
  ejecutadoRaw: number;
  ejecutadoNeto87: number;
  ejecutadoBruto100: number;
  saldoPorEjecutarNeto87: number;
  saldoPorEjecutarBruto100: number;
  porcentajeEjecucion: number;
}

export interface GastosConsolidatedRow {
  key: string;
  sistema: string;
  macroArea: GastosMacroArea;
  cco: string;
  centroNombre: string;
  grp: string;
  grupoNombre: string;
  cnt: string;
  cuentaNombre: string;
  codigoCorporacion: string;
  mesesNeto87: GastosMonthlySchedule;
  totalNeto87: number;
  totalBruto100: number;
  itemsCount: number;
}

export interface GastosWorkspace {
  id: string;
  fiscalYear: number;
  versionName: string;
  consolTitle?: string;
  consolSubtitle?: string;
  status: 'En Elaboración' | 'Revisión con Áreas' | 'Cerrado para Corporación';
  taxMode: GastosTaxMode;
  partidas: GastosAccountPartida[];
  centros: GastosCostCenter[];
  unidades: GastosOrgUnit[];
  topesPorUnidad: Record<string, number>; // unitCode -> Tope Bs.
  topesPorCuenta: Record<string, number>; // `${macroArea}_${cnt}` -> Tope Bs.
  items: GastosBudgetItem[];
  updatedAt: string;
}

export interface GastosWorkspaceSummaryMeta {
  id: string;
  fiscalYear: number;
  versionName: string;
  status: GastosWorkspace['status'];
  itemsCount: number;
  totalBruto100: number;
  updatedAt: string;
}

export const GASTOS_TAHOMA_FONT = 'Tahoma, Geneva, Verdana, sans-serif';

export function emptyMonthlySchedule(): GastosMonthlySchedule {
  return {
    ene: 0,
    feb: 0,
    mar: 0,
    abr: 0,
    may: 0,
    jun: 0,
    jul: 0,
    ago: 0,
    sep: 0,
    oct: 0,
    nov: 0,
    dic: 0,
  };
}

export function round2(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function distributeEqually12Months(total: number): GastosMonthlySchedule {
  const safeTotal = round2(Math.max(0, total));
  if (safeTotal === 0) return emptyMonthlySchedule();
  const base = Math.floor((safeTotal / 12) * 100) / 100;
  const schedule = emptyMonthlySchedule();
  let acc = 0;
  GASTOS_MONTHS.forEach((m, idx) => {
    if (idx < 11) {
      schedule[m.key] = round2(base);
      acc = round2(acc + schedule[m.key]);
    } else {
      schedule[m.key] = round2(safeTotal - acc);
    }
  });
  return schedule;
}

export function distributeQuarterly(total: number): GastosMonthlySchedule {
  const safeTotal = round2(Math.max(0, total));
  if (safeTotal === 0) return emptyMonthlySchedule();
  const q = Math.floor((safeTotal / 4) * 100) / 100;
  const schedule = emptyMonthlySchedule();
  schedule.feb = round2(q);
  schedule.may = round2(q);
  schedule.ago = round2(q);
  schedule.nov = round2(safeTotal - round2(q * 3));
  return schedule;
}

export function assignSingleMonth(total: number, month: GastosMonthKey): GastosMonthlySchedule {
  const schedule = emptyMonthlySchedule();
  schedule[month] = round2(Math.max(0, total));
  return schedule;
}

/**
 * Catálogo Oficial de las 33 Partidas/Cuentas Corporativas de ENDE Corporación
 * extraído de la hoja PARTIDAS de PLANILLA DE GASTOS PPTO 2027.xlsx
 */
export const DEFAULT_GASTOS_PARTIDAS: GastosAccountPartida[] = [
  {
    cnt: '33400',
    cuenta: 'ACCESORIOS DE COMPUTACION',
    grp: '54',
    grupo: 'MATERIALES, REPUESTOS, COMBUSTIBLES Y LUBRICANTES',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '32600',
    cuenta: 'ALQUILER ACTIVOS FIJOS',
    grp: '57',
    grupo: 'SERVICIOS GENERALES',
    areas: ['OP'],
  },
  {
    cnt: '32700',
    cuenta: 'ALQUILER SOFTWARE',
    grp: '57',
    grupo: 'SERVICIOS GENERALES',
    areas: ['ADM', 'COM'],
  },
  {
    cnt: '32500',
    cuenta: 'ALQUILERES',
    grp: '57',
    grupo: 'SERVICIOS GENERALES',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '34210',
    cuenta: 'COMBUSTIBLES Y LUBRICANTES (VARIOS)',
    grp: '54',
    grupo: 'MATERIALES, REPUESTOS, COMBUSTIBLES Y LUBRICANTES',
    areas: ['OP'],
  },
  {
    cnt: '34110',
    cuenta: 'COMBUSTIBLES Y LUBRICANTES (VEHICULOS)',
    grp: '54',
    grupo: 'MATERIALES, REPUESTOS, COMBUSTIBLES Y LUBRICANTES',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '21100',
    cuenta: 'COMUNICACIONES',
    grp: '57',
    grupo: 'SERVICIOS GENERALES',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '32210',
    cuenta: 'CORREOS',
    grp: '57',
    grupo: 'SERVICIOS GENERALES',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '34300',
    cuenta: 'DIESEL GENERACIÓN',
    grp: '54',
    grupo: 'MATERIALES, REPUESTOS, COMBUSTIBLES Y LUBRICANTES',
    areas: ['OP'],
  },
  {
    cnt: '25700',
    cuenta: 'FOTOCOPIAS',
    grp: '57',
    grupo: 'SERVICIOS GENERALES',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '34800',
    cuenta: 'HERRAMIENTAS',
    grp: '54',
    grupo: 'MATERIALES, REPUESTOS, COMBUSTIBLES Y LUBRICANTES',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '25600',
    cuenta: 'IMPRENTAS',
    grp: '57',
    grupo: 'SERVICIOS GENERALES',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '39991',
    cuenta: 'LIMPIEZA DE VIA',
    grp: '52',
    grupo: 'CONTRATACION DE SERVICIOS',
    areas: ['OP'],
  },
  {
    cnt: '34301',
    cuenta: 'LUBRICANTES GENERACIÓN',
    grp: '54',
    grupo: 'MATERIALES, REPUESTOS, COMBUSTIBLES Y LUBRICANTES',
    areas: ['OP'],
  },
  {
    cnt: '24110',
    cuenta: 'MANTENIMIENTO Y REPARACION DE EQUIPOS - OFICINAS',
    grp: '57',
    grupo: 'SERVICIOS GENERALES',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '39900',
    cuenta: 'MANTENIMIENTO Y REPARACIÓN GENERADORES',
    grp: '57',
    grupo: 'SERVICIOS GENERALES',
    areas: ['OP'],
  },
  {
    cnt: '39500',
    cuenta: 'MATERIALES DE ESCRITORIO',
    grp: '54',
    grupo: 'MATERIALES, REPUESTOS, COMBUSTIBLES Y LUBRICANTES',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '39700',
    cuenta: 'MATERIALES ELECTRICOS',
    grp: '54',
    grupo: 'MATERIALES, REPUESTOS, COMBUSTIBLES Y LUBRICANTES',
    areas: ['COM', 'OP'],
  },
  {
    cnt: '61104',
    cuenta: 'OTROS MATERIALES',
    grp: '61',
    grupo: 'OTROS GASTOS - AJUSTES',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '61103',
    cuenta: 'OTROS REPUESTOS',
    grp: '61',
    grupo: 'OTROS GASTOS - AJUSTES',
    areas: ['OP'],
  },
  {
    cnt: '25500',
    cuenta: 'PUBLICIDAD Y SUSCRIPCIONES',
    grp: '57',
    grupo: 'SERVICIOS GENERALES',
    areas: ['ADM', 'COM'],
  },
  {
    cnt: '24120',
    cuenta: 'REPARACION Y MANT. DE VEHICULOS',
    grp: '57',
    grupo: 'SERVICIOS GENERALES',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '39910',
    cuenta: 'REPUESTOS PARA GRUPOS DE GENERACION',
    grp: '54',
    grupo: 'MATERIALES, REPUESTOS, COMBUSTIBLES Y LUBRICANTES',
    areas: ['OP'],
  },
  {
    cnt: '32100',
    cuenta: 'REPUESTOS PARA VEHICULOS',
    grp: '54',
    grupo: 'MATERIALES, REPUESTOS, COMBUSTIBLES Y LUBRICANTES',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '31120',
    cuenta: 'ROPA DE TRABAJO Y SEGURIDAD',
    grp: '55',
    grupo: 'OTROS GASTOS ASOCIADOS AL PERSONAL',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '26201',
    cuenta: 'SERVICIO - (SOFTWARE)',
    grp: '52',
    grupo: 'CONTRATACION DE SERVICIOS',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '39990',
    cuenta: 'SERVICIOS EXTERNOS',
    grp: '52',
    grupo: 'CONTRATACION DE SERVICIOS',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '26200',
    cuenta: 'SERVICIOS PROFESIONALES',
    grp: '52',
    grupo: 'CONTRATACION DE SERVICIOS',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '26620',
    cuenta: 'SERVICIOS TECNICOS',
    grp: '52',
    grupo: 'CONTRATACION DE SERVICIOS',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '39800',
    cuenta: 'SERVICIOS Y GASTOS VARIOS',
    grp: '57',
    grupo: 'SERVICIOS GENERALES',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '85500',
    cuenta: 'TARIFA DIGNIDAD',
    grp: '59',
    grupo: 'TRIBUTOS Y APORTES',
    areas: ['COM'],
  },
  {
    cnt: '32200',
    cuenta: 'TRANSPORTES',
    grp: '57',
    grupo: 'SERVICIOS GENERALES',
    areas: ['ADM', 'COM', 'OP'],
  },
  {
    cnt: '39980',
    cuenta: 'VIGILANCIA GUARDIA',
    grp: '52',
    grupo: 'CONTRATACION DE SERVICIOS',
    areas: ['ADM', 'COM', 'OP'],
  },
];

/**
 * Centros de Costo (CCO) y Sistemas Eléctricos de ENDE DEORURO S.A.
 * (100% editables desde el módulo de Catálogos del sistema)
 */
export const DEFAULT_ENDE_DEORURO_CENTROS: GastosCostCenter[] = [
  // GERENCIA GENERAL
  {
    id: 'cc-gg-adm',
    sistema: 'GERENCIA GENERAL',
    macroArea: 'ADM',
    cco: '61011',
    centroNombre: 'GERENCIA GENERAL ENDE DEORURO',
  },

  // SISTEMA ORURO URBANO
  {
    id: 'cc-oru-adm',
    sistema: 'SISTEMA ORURO URBANO',
    macroArea: 'ADM',
    cco: '61121',
    centroNombre: 'ADMINISTRACIÓN SISTEMA ORURO URBANO',
  },
  {
    id: 'cc-oru-op',
    sistema: 'SISTEMA ORURO URBANO',
    macroArea: 'OP',
    cco: '61131',
    centroNombre: 'OPERACIÓN Y DISTRIBUCIÓN SISTEMA ORURO URBANO',
  },
  {
    id: 'cc-oru-com',
    sistema: 'SISTEMA ORURO URBANO',
    macroArea: 'COM',
    cco: '61141',
    centroNombre: 'COMERCIAL SISTEMA ORURO URBANO',
  },

  // SUBESTACIONES Y LÍNEAS A.T.
  {
    id: 'cc-sub-adm',
    sistema: 'SUBESTACIONES Y LÍNEAS A.T.',
    macroArea: 'ADM',
    cco: '61221',
    centroNombre: 'ADMINISTRACIÓN SUBESTACIONES Y LÍNEAS A.T.',
  },
  {
    id: 'cc-sub-op',
    sistema: 'SUBESTACIONES Y LÍNEAS A.T.',
    macroArea: 'OP',
    cco: '61231',
    centroNombre: 'OPERACIÓN SUBESTACIONES Y LÍNEAS A.T. ORURO',
  },

  // SISTEMA RURAL HUANUNI
  {
    id: 'cc-hua-adm',
    sistema: 'SISTEMA HUANUNI',
    macroArea: 'ADM',
    cco: '61321',
    centroNombre: 'ADMINISTRACIÓN SISTEMA HUANUNI',
  },
  {
    id: 'cc-hua-op',
    sistema: 'SISTEMA HUANUNI',
    macroArea: 'OP',
    cco: '61331',
    centroNombre: 'OPERACIÓN SISTEMA HUANUNI',
  },
  {
    id: 'cc-hua-com',
    sistema: 'SISTEMA HUANUNI',
    macroArea: 'COM',
    cco: '61341',
    centroNombre: 'COMERCIAL SISTEMA HUANUNI',
  },

  // SISTEMA RURAL CHALLAPATA
  {
    id: 'cc-cha-adm',
    sistema: 'SISTEMA CHALLAPATA',
    macroArea: 'ADM',
    cco: '61421',
    centroNombre: 'ADMINISTRACIÓN SISTEMA CHALLAPATA',
  },
  {
    id: 'cc-cha-op',
    sistema: 'SISTEMA CHALLAPATA',
    macroArea: 'OP',
    cco: '61431',
    centroNombre: 'OPERACIÓN SISTEMA CHALLAPATA',
  },
  {
    id: 'cc-cha-com',
    sistema: 'SISTEMA CHALLAPATA',
    macroArea: 'COM',
    cco: '61441',
    centroNombre: 'COMERCIAL SISTEMA CHALLAPATA',
  },

  // SISTEMA CARACOLLO
  {
    id: 'cc-car-adm',
    sistema: 'SISTEMA CARACOLLO',
    macroArea: 'ADM',
    cco: '61521',
    centroNombre: 'ADMINISTRACIÓN SISTEMA CARACOLLO',
  },
  {
    id: 'cc-car-op',
    sistema: 'SISTEMA CARACOLLO',
    macroArea: 'OP',
    cco: '61531',
    centroNombre: 'OPERACIÓN SISTEMA CARACOLLO',
  },
  {
    id: 'cc-car-com',
    sistema: 'SISTEMA CARACOLLO',
    macroArea: 'COM',
    cco: '61541',
    centroNombre: 'COMERCIAL SISTEMA CARACOLLO',
  },

  // SISTEMA MACHACAMARCA - POOPÓ
  {
    id: 'cc-poop-adm',
    sistema: 'SISTEMA MACHACAMARCA - POOPÓ',
    macroArea: 'ADM',
    cco: '61621',
    centroNombre: 'ADMINISTRACIÓN SISTEMA MACHACAMARCA - POOPÓ',
  },
  {
    id: 'cc-poop-op',
    sistema: 'SISTEMA MACHACAMARCA - POOPÓ',
    macroArea: 'OP',
    cco: '61631',
    centroNombre: 'OPERACIÓN SISTEMA MACHACAMARCA - POOPÓ',
  },
  {
    id: 'cc-poop-com',
    sistema: 'SISTEMA MACHACAMARCA - POOPÓ',
    macroArea: 'COM',
    cco: '61641',
    centroNombre: 'COMERCIAL SISTEMA MACHACAMARCA - POOPÓ',
  },

  // SISTEMAS RURALES OCCIDENTE / SALINAS / UYUNI
  {
    id: 'cc-occ-adm',
    sistema: 'SISTEMAS RURALES OCCIDENTE / SALINAS',
    macroArea: 'ADM',
    cco: '61721',
    centroNombre: 'ADMINISTRACIÓN SISTEMAS RURALES OCCIDENTE',
  },
  {
    id: 'cc-occ-op',
    sistema: 'SISTEMAS RURALES OCCIDENTE / SALINAS',
    macroArea: 'OP',
    cco: '61731',
    centroNombre: 'OPERACIÓN SISTEMAS RURALES OCCIDENTE / SALINAS',
  },
  {
    id: 'cc-occ-com',
    sistema: 'SISTEMAS RURALES OCCIDENTE / SALINAS',
    macroArea: 'COM',
    cco: '61741',
    centroNombre: 'COMERCIAL SISTEMAS RURALES OCCIDENTE',
  },
];

/**
 * Unidades Organizacionales reales de ENDE DEORURO S.A.
 */
export const DEFAULT_ENDE_DEORURO_UNIDADES: GastosOrgUnit[] = [
  // ADMINISTRACIÓN Y GERENCIA (ADM)
  { code: 'GG', name: 'Gerencia General', macroArea: 'ADM', defaultSistema: 'GERENCIA GENERAL' },
  {
    code: 'SAF',
    name: 'Superintendencia de Administración y Finanzas',
    macroArea: 'ADM',
    defaultSistema: 'SISTEMA ORURO URBANO',
  },
  {
    code: 'CONT',
    name: 'Contabilidad y Finanzas',
    macroArea: 'ADM',
    defaultSistema: 'SISTEMA ORURO URBANO',
  },
  {
    code: 'ADQ',
    name: 'Adquisiciones y Contrataciones',
    macroArea: 'ADM',
    defaultSistema: 'SISTEMA ORURO URBANO',
  },
  { code: 'ALM', name: 'Almacén General', macroArea: 'ADM', defaultSistema: 'SISTEMA ORURO URBANO' },
  {
    code: 'RRHH',
    name: 'Recursos Humanos (RRHH)',
    macroArea: 'ADM',
    defaultSistema: 'SISTEMA ORURO URBANO',
  },
  {
    code: 'SG',
    name: 'Servicios Generales',
    macroArea: 'ADM',
    defaultSistema: 'SISTEMA ORURO URBANO',
  },
  {
    code: 'TI',
    name: 'IT (Sistemas e Informática)',
    macroArea: 'ADM',
    defaultSistema: 'SISTEMA ORURO URBANO',
  },
  {
    code: 'SISO',
    name: 'Seguridad Industrial y Salud Ocupacional',
    macroArea: 'ADM',
    defaultSistema: 'GERENCIA GENERAL',
  },
  { code: 'LEG', name: 'Asesoría Legal', macroArea: 'ADM', defaultSistema: 'GERENCIA GENERAL' },
  {
    code: 'COMU',
    name: 'Comunicación y Acción Exterior',
    macroArea: 'ADM',
    defaultSistema: 'GERENCIA GENERAL',
  },
  { code: 'SD', name: 'Seguro Delegado', macroArea: 'ADM', defaultSistema: 'GERENCIA GENERAL' },

  // COMERCIAL (COM)
  {
    code: 'SCOM',
    name: 'Superintendencia Comercial',
    macroArea: 'COM',
    defaultSistema: 'SISTEMA ORURO URBANO',
  },
  {
    code: 'ODECO',
    name: 'ODECO (Atención al Consumidor)',
    macroArea: 'COM',
    defaultSistema: 'SISTEMA ORURO URBANO',
  },
  {
    code: 'MED',
    name: 'Medidores y Facturación',
    macroArea: 'COM',
    defaultSistema: 'SISTEMA ORURO URBANO',
  },

  // OPERACIÓN / DISTRIBUCIÓN (OP)
  {
    code: 'STEC',
    name: 'Superintendencia Técnica / Distribución',
    macroArea: 'OP',
    defaultSistema: 'SISTEMA ORURO URBANO',
  },
  {
    code: 'MURB',
    name: 'Mantenimiento Urbano',
    macroArea: 'OP',
    defaultSistema: 'SISTEMA ORURO URBANO',
  },
  {
    code: 'MRUR',
    name: 'Mantenimiento Rural',
    macroArea: 'OP',
    defaultSistema: 'SISTEMA CHALLAPATA',
  },
  {
    code: 'SUB',
    name: 'Subestaciones',
    macroArea: 'OP',
    defaultSistema: 'SUBESTACIONES Y LÍNEAS A.T.',
  },
  {
    code: 'LAT',
    name: 'Líneas A.T.',
    macroArea: 'OP',
    defaultSistema: 'SUBESTACIONES Y LÍNEAS A.T.',
  },
  {
    code: 'GACT',
    name: 'Gestión de Activos',
    macroArea: 'OP',
    defaultSistema: 'SISTEMA ORURO URBANO',
  },
  {
    code: 'ING',
    name: 'Ingeniería y Desarrollo',
    macroArea: 'OP',
    defaultSistema: 'SISTEMA ORURO URBANO',
  },
  {
    code: 'SCADA',
    name: 'Centro de Control del Sistema (SCADA)',
    macroArea: 'OP',
    defaultSistema: 'SUBESTACIONES Y LÍNEAS A.T.',
  },
];

export function createSampleEndeDeoruroItems(): GastosBudgetItem[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'item-oru-1',
      macroArea: 'ADM',
      sistema: 'SISTEMA ORURO URBANO',
      unitCode: 'TI',
      cnt: '33400',
      solicitante: 'IT / SISTEMAS',
      proceso: 'NUEVO',
      descripcion: 'Adquisición de repuestos y accesorios para mantenimiento de equipos informáticos',
      item: 'Discos SSD, memorias RAM y baterías UPS',
      cantidad: 20,
      precioUnitario: 650,
      meses: {
        ...emptyMonthlySchedule(),
        mar: 6500,
        ago: 6500,
      },
      montoEjecutado: 6500,
      nroOrdenCompra: 'OC-TI-014/2027',
      justificacion: 'Continuidad operativa de estaciones de trabajo en oficinas ENDE DEORURO.',
      status: 'Validado',
      updatedAt: now,
    },
    {
      id: 'item-oru-2',
      macroArea: 'ADM',
      sistema: 'GERENCIA GENERAL',
      unitCode: 'SISO',
      cnt: '31120',
      solicitante: 'SEGURIDAD INDUSTRIAL',
      proceso: 'RECURRENTE',
      descripcion: 'Dotación anual reglamentaria de EPP y ropa de trabajo dieléctrica',
      item: 'Botines dieléctricos, cascos y ropa ignífuga certificada',
      cantidad: 120,
      precioUnitario: 950,
      meses: {
        ...emptyMonthlySchedule(),
        abr: 57000,
        sep: 57000,
      },
      montoEjecutado: 96900,
      nroOrdenCompra: 'LP-SISO-002/2027',
      justificacion: 'Cumplimiento normativo SySO para personal técnico y operativo de ENDE DEORURO.',
      status: 'Aprobado Corporación',
      updatedAt: now,
    },
    {
      id: 'item-oru-3',
      macroArea: 'COM',
      sistema: 'SISTEMA ORURO URBANO',
      unitCode: 'MED',
      cnt: '39700',
      solicitante: 'MEDIDORES Y FACTURACIÓN',
      proceso: 'CONTINUIDAD',
      descripcion: 'Insumos y precintos eléctricos para verificación y control de medidores',
      item: 'Lote de precintos de policarbonato y borneras de prueba',
      cantidad: 50,
      precioUnitario: 480,
      meses: distributeQuarterly(24000),
      montoEjecutado: 6000,
      justificacion: 'Campaña anual de control de pérdidas comerciales en Oruro.',
      status: 'Validado',
      updatedAt: now,
    },
    {
      id: 'item-oru-4',
      macroArea: 'OP',
      sistema: 'SISTEMA ORURO URBANO',
      unitCode: 'MURB',
      cnt: '34800',
      solicitante: 'MANTENIMIENTO URBANO',
      proceso: 'NUEVO',
      descripcion: 'Reposición de herramientas aisladas para cuadrillas de media y baja tensión',
      item: 'Juegos de pértigas, detectores de tensión y llaves aisladas 1000V',
      cantidad: 12,
      precioUnitario: 2800,
      meses: {
        ...emptyMonthlySchedule(),
        feb: 16800,
        jul: 16800,
      },
      montoEjecutado: 33600,
      nroOrdenCompra: 'OC-OP-029/2027',
      justificacion: 'Equipamiento para atención de emergencias en alimentadores urbanos de Oruro.',
      status: 'Aprobado Corporación',
      updatedAt: now,
    },
    {
      id: 'item-oru-5',
      macroArea: 'OP',
      sistema: 'SISTEMA CHALLAPATA',
      unitCode: 'MRUR',
      cnt: '34110',
      solicitante: 'MANTENIMIENTO RURAL',
      proceso: 'RECURRENTE',
      descripcion: 'Combustibles y lubricantes para camionetas y carros canasta en sistemas rurales',
      item: 'Provisión mensual de combustible operativo sistemas rurales',
      cantidad: 12,
      precioUnitario: 4500,
      meses: distributeEqually12Months(54000),
      montoEjecutado: 36000,
      nroOrdenCompra: 'CONT-COMB-01/2027',
      justificacion: 'Recorridos de mantenimiento preventivo y correctivo en redes rurales.',
      status: 'Validado',
      updatedAt: now,
    },
  ];
}

export function createDefaultGastosWorkspace(
  id = 'ppto-2027-inicial',
  fiscalYear = 2027,
  versionName = 'PPTO 2027 · Formulación Inicial',
  withSampleItems = true
): GastosWorkspace {
  return {
    id,
    fiscalYear,
    versionName,
    status: 'En Elaboración',
    taxMode: 'NETO_87_A_100',
    partidas: DEFAULT_GASTOS_PARTIDAS,
    centros: DEFAULT_ENDE_DEORURO_CENTROS,
    unidades: DEFAULT_ENDE_DEORURO_UNIDADES,
    topesPorUnidad: {
      TI: 45000,
      SISO: 150000,
      MED: 60000,
      MURB: 90000,
      MRUR: 110000,
    },
    topesPorCuenta: {},
    items: withSampleItems ? createSampleEndeDeoruroItems() : [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Resuelve el Centro de Costo (CCO) para una combinación de Sistema + Macro-Área
 * (reemplaza los VLOOKUP rotos a FALLCENTROS / CENTROSPPTO del Excel)
 */
export function resolveCostCenter(
  centros: GastosCostCenter[],
  sistema: string,
  macroArea: GastosMacroArea
): { cco: string; centroNombre: string } {
  const exact = centros.find(
    (c) =>
      c.macroArea === macroArea &&
      c.sistema.trim().toUpperCase() === (sistema || '').trim().toUpperCase()
  );
  if (exact) {
    return { cco: exact.cco, centroNombre: exact.centroNombre };
  }

  const sameArea = centros.find((c) => c.macroArea === macroArea);
  if (sameArea) {
    return {
      cco: sameArea.cco,
      centroNombre: `${macroArea} ${sistema || sameArea.sistema}`.trim().toUpperCase(),
    };
  }

  return {
    cco: '61000',
    centroNombre: `${macroArea} ${sistema || 'ENDE DEORURO'}`.trim().toUpperCase(),
  };
}

/**
 * Calcula todos los campos derivados de un ítem presupuestario en vivo
 * (reemplaza CONCATENATE, VLOOKUP, SUM(V:AG) y / 0.87)
 */
export function computeBudgetItem(
  item: GastosBudgetItem,
  workspace: Pick<GastosWorkspace, 'partidas' | 'centros' | 'unidades' | 'taxMode'>
): GastosComputedItem {
  const partida = workspace.partidas.find((p) => p.cnt === item.cnt) || {
    cnt: item.cnt || '00000',
    cuenta: 'PARTIDA PERSONALIZADA',
    grp: '57',
    grupo: 'SERVICIOS GENERALES',
    areas: [item.macroArea],
  };

  const center = resolveCostCenter(workspace.centros, item.sistema, item.macroArea);
  const unit = workspace.unidades.find((u) => u.code === item.unitCode);

  const codigoCorporacion = `${center.cco}${partida.grp}${partida.cnt}`;
  const totalCantidadPrecio = round2((Number(item.cantidad) || 0) * (Number(item.precioUnitario) || 0));

  let totalProgramadoAnual = 0;
  for (const m of GASTOS_MONTHS) {
    totalProgramadoAnual += Number(item.meses?.[m.key] || 0);
  }
  totalProgramadoAnual = round2(totalProgramadoAnual);

  const diferenciaCuadre = round2(totalCantidadPrecio - totalProgramadoAnual);
  const isCuadrado = Math.abs(diferenciaCuadre) <= 0.05;

  const mesesNeto87 = emptyMonthlySchedule();
  for (const m of GASTOS_MONTHS) {
    const rawMonth = Number(item.meses?.[m.key] || 0);
    mesesNeto87[m.key] =
      workspace.taxMode === 'NETO_87_A_100' ? round2(rawMonth) : round2(rawMonth * 0.87);
  }

  const totalNeto87 =
    workspace.taxMode === 'NETO_87_A_100'
      ? totalProgramadoAnual
      : round2(totalProgramadoAnual * 0.87);

  const totalBruto100 =
    workspace.taxMode === 'NETO_87_A_100'
      ? round2(totalProgramadoAnual / 0.87)
      : totalProgramadoAnual;

  const ejecutadoRaw = round2(Math.max(0, Number(item.montoEjecutado || 0)));
  const ejecutadoNeto87 =
    workspace.taxMode === 'NETO_87_A_100' ? ejecutadoRaw : round2(ejecutadoRaw * 0.87);
  const ejecutadoBruto100 =
    workspace.taxMode === 'NETO_87_A_100' ? round2(ejecutadoRaw / 0.87) : ejecutadoRaw;

  const saldoPorEjecutarNeto87 = round2(Math.max(0, totalNeto87 - ejecutadoNeto87));
  const saldoPorEjecutarBruto100 = round2(Math.max(0, totalBruto100 - ejecutadoBruto100));
  const baseForPct = totalProgramadoAnual > 0 ? totalProgramadoAnual : totalCantidadPrecio;
  const porcentajeEjecucion =
    baseForPct > 0 ? round2((ejecutadoRaw / baseForPct) * 100) : 0;

  return {
    ...item,
    cco: center.cco,
    centroNombre: center.centroNombre,
    grp: partida.grp,
    grupoNombre: partida.grupo,
    cuentaNombre: partida.cuenta,
    unitName: unit?.name || item.unitCode || 'Unidad General',
    codigoCorporacion,
    totalCantidadPrecio,
    totalProgramadoAnual,
    diferenciaCuadre,
    isCuadrado,
    mesesNeto87,
    totalNeto87,
    totalBruto100,
    ejecutadoRaw,
    ejecutadoNeto87,
    ejecutadoBruto100,
    saldoPorEjecutarNeto87,
    saldoPorEjecutarBruto100,
    porcentajeEjecucion,
  };
}

/**
 * Construye la matriz consolidada "PPTO SIST GAST" para ENDE Corporación
 * agrupando automáticamente ADM + COM + OP por Sistema, CCO, Grupo y Cuenta
 */
export function buildConsolidatedCorporacionMatrix(
  computedItems: GastosComputedItem[]
): GastosConsolidatedRow[] {
  const map = new Map<string, GastosConsolidatedRow>();

  for (const it of computedItems) {
    const key = `${it.cco}_${it.grp}_${it.cnt}`;
    let row = map.get(key);
    if (!row) {
      row = {
        key,
        sistema: it.sistema,
        macroArea: it.macroArea,
        cco: it.cco,
        centroNombre: it.centroNombre,
        grp: it.grp,
        grupoNombre: it.grupoNombre,
        cnt: it.cnt,
        cuentaNombre: it.cuentaNombre,
        codigoCorporacion: it.codigoCorporacion,
        mesesNeto87: emptyMonthlySchedule(),
        totalNeto87: 0,
        totalBruto100: 0,
        itemsCount: 0,
      };
      map.set(key, row);
    }

    for (const m of GASTOS_MONTHS) {
      row.mesesNeto87[m.key] = round2(row.mesesNeto87[m.key] + it.mesesNeto87[m.key]);
    }
    row.totalNeto87 = round2(row.totalNeto87 + it.totalNeto87);
    row.itemsCount += 1;
  }

  const rows = Array.from(map.values()).map((r) => ({
    ...r,
    totalBruto100: round2(r.totalNeto87 / 0.87),
  }));

  return rows.sort(
    (a, b) =>
      a.cco.localeCompare(b.cco) ||
      a.grp.localeCompare(b.grp) ||
      a.cnt.localeCompare(b.cnt)
  );
}

export function formatBs(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return safe.toLocaleString('es-BO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
