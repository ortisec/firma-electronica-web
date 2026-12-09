const configured = process.env.NEXT_PUBLIC_API_URL;

export const API_BASE = (configured ?? "http://localhost:8000").replace(/\/+$/, "");

export const MAX_UPLOAD_MB = 25;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * Envuelve fetch para que una caída de red no llegue a la interfaz como el
 * mensaje crudo del navegador ("Failed to fetch").
 */
export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new ApiError(
      "No fue posible conectar con el servidor. Revise su conexión e intente de nuevo.",
    );
  }
}

export function extractDetail(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;

  const detail = (body as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail;

  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) =>
        item && typeof item === "object" && "msg" in item ? String(item.msg) : null,
      )
      .filter((message): message is string => Boolean(message));
    return messages.length > 0 ? messages.join(". ") : null;
  }

  return null;
}
