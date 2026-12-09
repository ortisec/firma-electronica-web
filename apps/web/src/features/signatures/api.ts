import type {
  SignatureKind,
  SignatureList,
  SignatureRead,
} from "@/features/signatures/types";
import { API_BASE, ApiError, apiFetch, extractDetail } from "@/lib/api";

export function signatureFileUrl(signatureId: string): string {
  return `${API_BASE}/api/v1/signatures/${signatureId}/file`;
}

export async function listSignatures(limit = 100): Promise<SignatureList> {
  const response = await apiFetch(`${API_BASE}/api/v1/signatures?limit=${limit}`, {
    cache: "no-store",
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(
      extractDetail(body) ?? "No fue posible obtener las firmas",
      response.status,
    );
  }

  return (await response.json()) as SignatureList;
}

export async function createSignature(input: {
  file: File;
  name: string;
  kind: SignatureKind;
  removeBackground?: boolean;
}): Promise<SignatureRead> {
  const form = new FormData();
  form.append("file", input.file);
  form.append("name", input.name);
  form.append("kind", input.kind);
  form.append("remove_background", String(input.removeBackground ?? false));

  const response = await apiFetch(`${API_BASE}/api/v1/signatures`, {
    method: "POST",
    body: form,
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(
      extractDetail(body) ?? "No se pudo guardar la firma",
      response.status,
    );
  }

  return (await response.json()) as SignatureRead;
}

export async function deleteSignature(signatureId: string): Promise<void> {
  const response = await apiFetch(`${API_BASE}/api/v1/signatures/${signatureId}`, {
    method: "DELETE",
  });

  if (!response.ok && response.status !== 204) {
    const body = await response.json().catch(() => null);
    throw new ApiError(
      extractDetail(body) ?? "No se pudo eliminar la firma",
      response.status,
    );
  }
}
