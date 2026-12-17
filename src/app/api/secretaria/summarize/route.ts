import { z } from 'zod';
import { summarizeSecretariaAttachment } from '@/lib/secretariaAi';

export const runtime = 'nodejs';
export const maxDuration = 60;

const requestSchema = z.object({
  fileUrl: z.string().url().max(1500),
  fileName: z.string().trim().min(1).max(300),
  mimeType: z.string().max(150).optional(),
  context: z
    .object({
      docType: z.string().max(60).optional(),
      senderUnit: z.string().max(160).optional(),
      targetArea: z.string().max(160).optional(),
      subject: z.string().max(500).optional(),
      citeNumber: z.string().max(100).optional(),
    })
    .optional(),
});

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) {
    return Response.json({ error: 'Solicitud no permitida.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = requestSchema.parse(body);
    const result = await summarizeSecretariaAttachment(parsed);
    return Response.json(result);
  } catch (err) {
    const message =
      err instanceof z.ZodError
        ? 'Datos de archivo inválidos para resumir.'
        : err instanceof Error
        ? err.message
        : 'No se pudo generar el resumen con IA.';
    return Response.json({ error: message }, { status: 422 });
  }
}
