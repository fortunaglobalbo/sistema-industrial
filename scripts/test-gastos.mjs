import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const db = new PGlite();
const sql = await readFile(
  new URL("../supabase/migrations/202612170013_gastos_ppto.sql", import.meta.url),
  "utf8"
);

await db.exec(sql);

// 1. Insertar escenario presupuestario PPTO 2027 ENDE DEORURO
const samplePayload = {
  id: "ppto-2027-inicial",
  fiscalYear: 2027,
  versionName: "PPTO 2027 · Formulación Inicial",
  items: [
    {
      id: "it-1",
      macroArea: "OP",
      sistema: "SISTEMA ORURO URBANO",
      unitCode: "MURB",
      cnt: "34800",
      cantidad: 10,
      precioUnitario: 870,
    },
  ],
};

const ins = await db.query(
  `insert into public.gastos_ppto_workspaces (id, fiscal_year, version_name, status, tax_mode, payload)
   values ($1, $2, $3, $4, $5, $6::jsonb)
   returning *`,
  [
    "ppto-2027-inicial",
    2027,
    "PPTO 2027 · Formulación Inicial",
    "En Elaboración",
    "NETO_87_A_100",
    JSON.stringify(samplePayload),
  ]
);

assert.equal(ins.rows.length, 1);
assert.equal(ins.rows[0].fiscal_year, 2027);
assert.equal(ins.rows[0].tax_mode, "NETO_87_A_100");

// 2. Validar restricción CHECK de tax_mode y payload jsonb object
await assert.rejects(
  db.query(
    `insert into public.gastos_ppto_workspaces (id, version_name, tax_mode)
     values ('invalid-tax', 'TEST', 'INVALIDO')`
  )
);

await assert.rejects(
  db.query(
    `insert into public.gastos_ppto_workspaces (id, version_name, payload)
     values ('invalid-json', 'TEST', '[]'::jsonb)`
  )
);

// 3. Verificar integridad de catálogos ENDE DEORURO y PIN 2020
const typesSrc = await readFile(
  new URL("../src/lib/gastosTypes.ts", import.meta.url),
  "utf8"
);
assert.ok(typesSrc.includes("SISTEMA ORURO URBANO"));
assert.ok(typesSrc.includes("SISTEMA CHALLAPATA"));
assert.ok(typesSrc.includes("SISTEMA HUANUNI"));
assert.ok(!typesSrc.includes("TRINIDAD"), "No debe contener sistemas de Beni/Trinidad");
assert.ok(typesSrc.includes("buildConsolidatedCorporacionMatrix"));
assert.ok(typesSrc.includes("totalNeto87 / 0.87"));

const pageSrc = await readFile(
  new URL("../src/app/gastos/page.tsx", import.meta.url),
  "utf8"
);
assert.ok(pageSrc.includes("'2020'"), "PIN 2020 debe estar habilitado en /gastos");
assert.ok(!pageSrc.includes("(2020)"), "No debe filtrar el PIN 2020 en texto visible");

const statsSrc = await readFile(
  new URL("../src/components/GastosEstadisticasView.tsx", import.meta.url),
  "utf8"
);
assert.ok(statsSrc.includes("1. ¿Qué Área Compra Más?"));
assert.ok(statsSrc.includes("2. ¿Sí Ejecuta su Presupuesto?"));
assert.ok(statsSrc.includes("3. ¿En Qué Gasta Más?"));
assert.ok(statsSrc.includes("downloadEstadisticasEjecutivasExcel"));
assert.ok(typesSrc.includes("porcentajeEjecucion"));

const moduloSrc = await readFile(
  new URL("../src/components/ModuloGastos.tsx", import.meta.url),
  "utf8"
);
const excelSrc = await readFile(
  new URL("../src/lib/gastosExcel.ts", import.meta.url),
  "utf8"
);
assert.ok(!moduloSrc.includes("Importar Excel"), "No debe existir botón de importar Excel");
assert.ok(!moduloSrc.includes('type="file"'), "No debe existir input de subida de archivos en /gastos");
assert.ok(!excelSrc.includes("parseImportedGastosExcel"), "No debe existir importador Excel");
assert.ok(moduloSrc.includes("updateItemInline"), "Edición directa en línea habilitada");
assert.ok(moduloSrc.includes("expandedMonthRows"), "Edición directa de 12 meses en línea habilitada");
assert.ok(moduloSrc.includes("handleConsolidatedMonthEdit"), "Edición directa de meses en Consolidado Corporación habilitada");
assert.ok(moduloSrc.includes("handleConsolidatedTotalEdit"), "Edición directa de totales Neto 87% y 100% en Consolidado habilitada");
assert.ok(moduloSrc.includes("handleAddDirectConsolidatedRow"), "Creación directa de filas en Consolidado Corporación habilitada");

console.log("OK: gastos_ppto migration, ENDE DEORURO catalogs, 87%/100% formulas, Executive Statistics & PIN 2020 verified.");
await db.close();
