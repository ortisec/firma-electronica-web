import type { DocumentList, DocumentRead } from "@/features/documents/types";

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

function extractDetail(body: unknown): string | null {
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

export function documentFileUrl(documentId: string): string {
  return `${API_BASE}/api/v1/documents/${documentId}/file`;
}

export async function listDocuments(limit = 100): Promise<DocumentList> {
  const response = await fetch(`${API_BASE}/api/v1/documents?limit=${limit}`, {
    cache: "no-store",
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(
      extractDetail(body) ?? "No fue posible obtener los documentos",
      response.status,
    );
  }

  return (await response.json()) as DocumentList;
}

export function uploadDocument(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<DocumentRead> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${API_BASE}/api/v1/documents`);
    request.responseType = "json";

    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress?.(Math.round((event.loaded / event.total) * 100));
      }
    };

    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        resolve(request.response as DocumentRead);
        return;
      }

      reject(
        new ApiError(
          extractDetail(request.response) ?? "No se pudo cargar el documento",
          request.status,
        ),
      );
    };

    request.onerror = () => {
      reject(new ApiError("No fue posible conectar con el servidor"));
    };

    const form = new FormData();
    form.append("file", file);
    request.send(form);
  });
}
