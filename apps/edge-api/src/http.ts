import type { Context } from 'hono';
import type { ZodType } from 'zod';
import type { AppEnv } from './env';

export interface ErrorBody {
  error: {
    code: string;
    message: string;
    requestId?: string;
    details?: unknown;
  };
}

export function sendError(
  c: Context<AppEnv>,
  status: 400 | 401 | 403 | 404 | 405 | 409 | 413 | 422 | 429 | 500 | 503,
  code: string,
  message: string,
  details?: unknown,
  extraHeaders?: Record<string, string>,
): Response {
  const requestId = c.get('requestId');
  const body: ErrorBody = {
    error: {
      code,
      message,
      ...(requestId ? { requestId } : {}),
      ...(details === undefined ? {} : { details }),
    },
  };
  return c.json(body, status, extraHeaders);
}

export type BytesResult =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; reason: 'too_large' | 'unreadable' };

/** Reads a request body while enforcing a hard byte cap (Content-Length is only a hint). */
export async function readBytesLimited(request: Request, maxBytes: number): Promise<BytesResult> {
  const declared = request.headers.get('content-length');
  if (declared !== null) {
    const length = Number(declared);
    if (Number.isFinite(length) && length > maxBytes) return { ok: false, reason: 'too_large' };
  }
  if (!request.body) return { ok: true, bytes: new Uint8Array(0) };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, reason: 'too_large' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes };
}

export type DrainResult =
  | { ok: true; bytes: number }
  | { ok: false; reason: 'too_large' | 'unreadable' };

/**
 * Reads and discards a request body while enforcing a hard byte cap and counting actual
 * bytes received. Used by the upload meter endpoint so large bodies are never buffered.
 */
export async function drainBytesLimited(request: Request, maxBytes: number, declaredBytes?: number): Promise<DrainResult> {
  const declaredHeader = request.headers.get('content-length');
  if (declaredHeader !== null) {
    const length = Number(declaredHeader);
    if (Number.isFinite(length) && length > maxBytes) return { ok: false, reason: 'too_large' };
  }
  if (!request.body) return { ok: true, bytes: 0 };
  const reader = request.body.getReader();
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes || (declaredBytes !== undefined && total > declaredBytes)) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, reason: 'too_large' };
      }
    }
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
  return { ok: true, bytes: total };
}

export type ParseResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: 400 | 413; code: string; message: string; details?: unknown };

/** Parses a bounded JSON request body and validates it with a Zod schema. */
export async function parseJsonBody<T>(request: Request, schema: ZodType<T>, maxBytes: number): Promise<ParseResult<T>> {
  const raw = await readBytesLimited(request, maxBytes);
  if (!raw.ok) {
    if (raw.reason === 'too_large') {
      return { ok: false, status: 413, code: 'payload_too_large', message: `Request body exceeds ${maxBytes} bytes` };
    }
    return { ok: false, status: 400, code: 'unreadable_body', message: 'Request body could not be read' };
  }
  if (raw.bytes.byteLength === 0) {
    return { ok: false, status: 400, code: 'empty_body', message: 'A JSON request body is required' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(raw.bytes));
  } catch {
    return { ok: false, status: 400, code: 'invalid_json', message: 'Request body must be valid JSON' };
  }
  const result = schema.safeParse(parsed);
  if (!result.success) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_request',
      message: 'Request validation failed',
      details: result.error.issues.slice(0, 12).map((issue) => ({
        path: issue.path.map(String).join('.'),
        message: issue.message,
      })),
    };
  }
  return { ok: true, data: result.data };
}
