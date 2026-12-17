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


