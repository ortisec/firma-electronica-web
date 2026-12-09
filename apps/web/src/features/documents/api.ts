import type { DocumentList, DocumentRead } from "@/features/documents/types";
import { API_BASE, ApiError, apiFetch, MAX_UPLOAD_MB, extractDetail } from "@/lib/api";

export { MAX_UPLOAD_MB };

export function documentFileUrl(documentId: string): string {
  return `${API_BASE}/api/v1/documents/${documentId}/file`;
}

export function signedDocumentFileUrl(documentId: string): string {
  return `${API_BASE}/api/v1/documents/${documentId}/signed`;
}

export async function listDocuments(limit = 100): Promise<DocumentList> {
  const response = await apiFetch(`${API_BASE}/api/v1/documents?limit=${limit}`, {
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

export async function getDocument(documentId: string): Promise<DocumentRead> {
  const response = await apiFetch(`${API_BASE}/api/v1/documents/${documentId}`, {
    cache: "no-store",
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(
      extractDetail(body) ?? "No fue posible obtener el documento",
      response.status,
    );
  }

  return (await response.json()) as DocumentRead;
}

export async function signDocument(documentId: string): Promise<DocumentRead> {
  const response = await apiFetch(`${API_BASE}/api/v1/documents/${documentId}/sign`, {
    method: "POST",
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(
      extractDetail(body) ?? "No fue posible iniciar la firma del documento",
      response.status,
    );
  }

  return (await response.json()) as DocumentRead;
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
