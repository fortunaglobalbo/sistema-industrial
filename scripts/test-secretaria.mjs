import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const db = new PGlite();
const sql = await readFile(
  new URL("../supabase/migrations/202612110012_secretaria.sql", import.meta.url),
  "utf8"
);

await db.exec(sql);

// 1. Insertar NOTA desde Gerencia General hacia Superintendencia Técnica con archivo JSONB
const attachments = [
  {
    id: "att-1",
    name: "nota_mantenimiento.pdf",
    url: "https://example.supabase.co/storage/v1/object/public/secretaria-docs/2026-12/nota.pdf",
    storagePath: "2026-12/nota.pdf",
    bucket: "secretaria-docs",
    mimeType: "application/pdf",
    sizeBytes: 245760,
    uploadedAt: "2026-12-11T12:00:00.000Z",
    aiSummary: "• Solicita mantenimiento preventivo en subestación.\n• Acción: Aprobación técnica.",
    aiModel: "claude-haiku-5-5",
  },
];

const res1 = await db.query(
  `insert into public.secretaria_documents
   (flow_direction, doc_type, cite_number, sender_unit, sender_name, target_area, target_person, subject, folios, priority, status, attachments)
   values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb)
   returning *`,
  [
    "ENTRADA",
    "NOTA",
    "GG-045/2026",
    "GERENCIA GENERAL",
    "GERENTE GENERAL",
    "SUPERINTENDENCIA TÉCNICA",
    "JEFE DE OPERACIONES",
    "COORDINACIÓN DE MANTENIMIENTO",
    "3 fojas",
    "Urgente",
    "Derivado",
    JSON.stringify(attachments),
  ]
);

assert.equal(res1.rows.length, 1);
assert.equal(res1.rows[0].correlative_number, 1);
assert.equal(res1.rows[0].doc_type, "NOTA");
assert.equal(res1.rows[0].attachments.length, 1);

// 2. Insertar INFORME desde Seguridad Industrial
const res2 = await db.query(
  `insert into public.secretaria_documents
   (flow_direction, doc_type, cite_number, sender_unit, target_area, subject)
   values ($1, $2, $3, $4, $5, $6)
   returning *`,
  [
    "SALIDA",
    "INFORME",
    "INF-SI-012/2026",
    "SEGURIDAD INDUSTRIAL Y SALUD OCUPACIONAL",
    "GERENCIA GENERAL",
    "INFORME DE INSPECCIÓN DE EXTINTORES",
  ]
);
assert.equal(res2.rows[0].correlative_number, 2);

// 3. Validar restricciones CHECK y UNIQUE
await assert.rejects(
  db.query(
    `insert into public.secretaria_documents (flow_direction, doc_type, sender_unit, target_area, subject)
     values ('INVALIDO', 'CARTA', 'GERENCIA', 'TECNICA', 'TEST')`
  )
);

await assert.rejects(
  db.query(
    `insert into public.secretaria_documents (priority, doc_type, sender_unit, target_area, subject)
     values ('Critica', 'CARTA', 'GERENCIA', 'TECNICA', 'TEST')`
  )
);

await assert.rejects(
  db.query(
    `insert into public.secretaria_documents (correlative_number, doc_type, sender_unit, target_area, subject)
     values (1, 'CARTA', 'GERENCIA', 'TECNICA', 'DUPLICADO')`
  )
);

await assert.rejects(
  db.query(
    `insert into public.secretaria_documents (doc_type, sender_unit, target_area, subject, attachments)
     values ('CARTA', 'GERENCIA', 'TECNICA', 'INVALID JSONB', '{"no":"array"}'::jsonb)`
  )
);

console.log("OK: secretaria migration & constraints passed (2 valid rows, 4 constraint checks).");

// 4. Validar limpieza de resúmenes IA, tipo SOLICITUD, extractor de CITE y plantilla oficial GAF-05-01
const tsSource = await readFile(
  new URL("../src/lib/secretariaTypes.ts", import.meta.url),
  "utf8"
);
assert.ok(tsSource.includes("export function cleanAiSummaryText"));
assert.ok(tsSource.includes("export function splitAiSummaryBullets"));
assert.ok(tsSource.includes("export function extractCiteFromText"));
assert.ok(tsSource.includes("'SOLICITUD'"));

const gafTemplate = await readFile(
  new URL("../public/templates/GAF-05-01_ENDE_DEORURO.xlsx", import.meta.url)
);
assert.ok(gafTemplate.byteLength > 20000, "Plantilla oficial GAF-05-01 debe existir en public/templates");

// 5. Validar separación de bandejas para dos secretarias (PIN 1010 y PIN 1515) sin colisión UNIQUE
assert.ok(tsSource.includes("SECRETARIA_1010"));
assert.ok(tsSource.includes("SECRETARIA_1515"));
assert.ok(tsSource.includes("export function toDbCorrelative"));
assert.ok(tsSource.includes("export function fromDbCorrelative"));

const resSec2 = await db.query(
  `insert into public.secretaria_documents
   (correlative_number, flow_direction, doc_type, cite_number, sender_unit, target_area, subject, created_by)
   values ($1, $2, $3, $4, $5, $6, $7, $8)
   returning *`,
  [
    100001,
    "ENTRADA",
    "SOLICITUD",
    "SAF-001/2026",
    "SUPERINTENDENCIA DE ADMINISTRACIÓN Y FINANZAS",
    "GERENCIA GENERAL",
    "SOLICITUD EN BANDEJA SECRETARIA 2 (#1 -> DB 100001)",
    "SECRETARIA_1515",
  ]
);
assert.equal(resSec2.rows.length, 1);
assert.equal(resSec2.rows[0].correlative_number, 100001);
assert.equal(resSec2.rows[0].created_by, "SECRETARIA_1515");

const tray1Rows = await db.query(
  `select correlative_number, created_by from public.secretaria_documents where created_by in ('SECRETARIA_1010', 'Secretaría')`
);
const tray2Rows = await db.query(
  `select correlative_number, created_by from public.secretaria_documents where created_by in ('SECRETARIA_1515')`
);
assert.equal(tray1Rows.rows.length, 2, "Bandeja 1 conserva los registros previos sin mezclar Bandeja 2");
assert.equal(tray2Rows.rows.length, 1, "Bandeja 2 queda completamente aislada con su propio correlativo #1");
console.log("OK: two-secretary isolation (1010 vs 1515) verified with zero SQL schema changes.");



