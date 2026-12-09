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
