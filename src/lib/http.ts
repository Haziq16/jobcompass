import { z } from "./zod";
import { randomUUID } from "node:crypto";
import { errorCode, isDatabaseUnavailable, isStorageFull } from "./db-errors";
import { currentRequest } from "./request-context";
import { Prisma } from "@prisma/client";
import { AppError } from "./contracts";
export async function boundedBytes(req: Request, limit = 400000) {
  const reader = req.body?.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  if (reader)
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        throw new AppError("payload_too_large", 413);
      }
      chunks.push(value);
    }
  return Buffer.concat(chunks);
}
export async function readJson(req: Request) {
  try {
    return JSON.parse((await boundedBytes(req)).toString("utf8"));
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError("invalid_json");
  }
}
function errorResponse(
  code: string,
  status: number,
  cause: unknown,
  headers: Record<string, string> = {},
) {
  const context = currentRequest();
  const requestId = context?.requestId || randomUUID();
  const duration = context
    ? Math.round(performance.now() - context.startedAt)
    : null;
  // Codes only, never messages, queries or data. 4xx are expected outcomes.
  const line = [
    "api_error",
    context?.route || "unknown",
    code,
    status >= 500 ? errorCode(cause) : null,
    duration === null ? null : `${duration}ms`,
    requestId,
  ]
    .filter(Boolean)
    .join(" · ");
  if (status >= 500) console.error(line);
  else console.warn(line);
  return Response.json(
    { error: code, requestId },
    { status, headers: { "x-request-id": requestId, ...headers } },
  );
}
export function apiError(e: unknown) {
  if (e instanceof AppError) return errorResponse(e.code, e.status, e);
  if (e instanceof z.ZodError) return errorResponse("invalid_input", 400, e);
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
    return errorResponse("not_found", 404, e);
  if (isStorageFull(e)) return errorResponse("database_storage_full", 507, e);
  if (isDatabaseUnavailable(e))
    return errorResponse("database_unavailable", 503, e, {
      "Retry-After": "5",
    });
  // A bug or an unexpected failure. Don't call it a database outage.
  return errorResponse("server_error", 500, e);
}
