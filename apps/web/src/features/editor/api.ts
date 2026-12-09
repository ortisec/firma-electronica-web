import type { PlacementInput, PlacementList } from "@/features/editor/types";
import { API_BASE, ApiError, apiFetch, extractDetail } from "@/lib/api";

export async function listPlacements(documentId: string): Promise<PlacementList> {
  const response = await apiFetch(
    `${API_BASE}/api/v1/documents/${documentId}/placements`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(
      extractDetail(body) ?? "No fue posible obtener las posiciones",
      response.status,
    );
  }

  return (await response.json()) as PlacementList;
}

export async function savePlacements(
  documentId: string,
  items: PlacementInput[],
): Promise<PlacementList> {
  const response = await apiFetch(
    `${API_BASE}/api/v1/documents/${documentId}/placements`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    },
  );

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(
      extractDetail(body) ?? "No fue posible guardar las posiciones",
      response.status,
    );
  }

  return (await response.json()) as PlacementList;
}
