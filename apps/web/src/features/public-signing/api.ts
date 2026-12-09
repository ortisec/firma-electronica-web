import { API_BASE, ApiError, apiFetch, extractDetail } from "@/lib/api";

export type PublicSignature = {
  id: string;
  name: string;
  width: number;
  height: number;
};

export type PublicPlacement = {
  signature_id: string;
  page_number: number;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};

export type PublicSigningStatus =
  | "invited"
  | "viewed"
  | "processing"
  | "signed"
  | "rejected"
  | "cancelled"
  | "expired"
  | "failed";

export type PublicSigningRequest = {
  status: PublicSigningStatus;
  expires_at: string;
  recipient_name: string | null;
  recipient_email: string;
  document_filename: string;
  page_count: number;
  created_at: string;
  rejection_reason: string | null;
  placements: PublicPlacement[];
  signatures: PublicSignature[];
};

async function parseError(response: Response, fallback: string): Promise<ApiError> {
  const body = await response.json().catch(() => null);
  return new ApiError(extractDetail(body) ?? fallback, response.status);
}

export function publicDocumentUrl(token: string): string {
  return `${API_BASE}/api/v1/sign/${token}/file`;
}

export function publicSignatureUrl(token: string, signatureId: string): string {
  return `${API_BASE}/api/v1/sign/${token}/signatures/${signatureId}`;
}

export function publicSignedUrl(token: string): string {
  return `${API_BASE}/api/v1/sign/${token}/signed`;
}

export async function getPublicSigning(token: string): Promise<PublicSigningRequest> {
  const response = await apiFetch(`${API_BASE}/api/v1/sign/${token}`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw await parseError(response, "No fue posible abrir el enlace");
  }

  return (await response.json()) as PublicSigningRequest;
}

export async function markPublicViewed(
  token: string,
): Promise<PublicSigningRequest> {
  const response = await apiFetch(`${API_BASE}/api/v1/sign/${token}/view`, {
    method: "POST",
  });

  if (!response.ok) {
    throw await parseError(response, "No fue posible registrar la visita");
  }

  return (await response.json()) as PublicSigningRequest;
}

export async function acceptPublicSigning(
  token: string,
  fullName: string,
): Promise<PublicSigningRequest> {
  const response = await apiFetch(`${API_BASE}/api/v1/sign/${token}/accept`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ full_name: fullName }),
  });

  if (!response.ok) {
    throw await parseError(response, "No fue posible firmar el documento");
  }

  return (await response.json()) as PublicSigningRequest;
}

export async function rejectPublicSigning(
  token: string,
  reason: string,
): Promise<PublicSigningRequest> {
  const response = await apiFetch(`${API_BASE}/api/v1/sign/${token}/reject`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });

  if (!response.ok) {
    throw await parseError(response, "No fue posible rechazar el documento");
  }

  return (await response.json()) as PublicSigningRequest;
}
