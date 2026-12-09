import { API_BASE, ApiError, apiFetch, extractDetail } from "@/lib/api";

export type SigningRequestStatus =
  | "invited"
  | "viewed"
  | "processing"
  | "signed"
  | "rejected"
  | "cancelled"
  | "expired"
  | "failed";

export type SigningRequest = {
  id: string;
  recipient_email: string;
  recipient_name: string | null;
  status: SigningRequestStatus;
  expires_at: string;
  created_at: string;
  viewed_at: string | null;
  responded_at: string | null;
  rejection_reason: string | null;
};

export type SigningRequestCreated = SigningRequest & {
  signer_url: string;
};

export type SigningRequestList = {
  items: SigningRequest[];
  total: number;
};

async function parseError(response: Response, fallback: string): Promise<ApiError> {
  const body = await response.json().catch(() => null);
  return new ApiError(extractDetail(body) ?? fallback, response.status);
}

export async function listSigningRequests(
  documentId: string,
): Promise<SigningRequestList> {
  const response = await apiFetch(
    `${API_BASE}/api/v1/documents/${documentId}/signing-requests`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    throw await parseError(response, "No fue posible obtener las solicitudes");
  }

  return (await response.json()) as SigningRequestList;
}

export async function createSigningRequest(
  documentId: string,
  input: {
    recipient_email: string;
    recipient_name?: string | null;
    expires_in_days?: number;
  },
): Promise<SigningRequestCreated> {
  const response = await apiFetch(
    `${API_BASE}/api/v1/documents/${documentId}/signing-requests`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );

  if (!response.ok) {
    throw await parseError(response, "No fue posible crear la solicitud");
  }

  return (await response.json()) as SigningRequestCreated;
}

export async function resendSigningRequest(
  documentId: string,
  requestId: string,
): Promise<SigningRequestCreated> {
  const response = await apiFetch(
    `${API_BASE}/api/v1/documents/${documentId}/signing-requests/${requestId}/resend`,
    { method: "POST" },
  );

  if (!response.ok) {
    throw await parseError(response, "No fue posible reenviar la solicitud");
  }

  return (await response.json()) as SigningRequestCreated;
}

export async function cancelSigningRequest(
  documentId: string,
  requestId: string,
): Promise<SigningRequest> {
  const response = await apiFetch(
    `${API_BASE}/api/v1/documents/${documentId}/signing-requests/${requestId}`,
    { method: "DELETE" },
  );

  if (!response.ok) {
    throw await parseError(response, "No fue posible cancelar la solicitud");
  }

  return (await response.json()) as SigningRequest;
}
