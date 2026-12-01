import { apiRequest } from "./client";
import { cachedRequest } from "./memoryCache";

export type Building = {
  id: number; name: string; category: string | null; description: string | null;
  latitude: number | null; longitude: number | null; mapX: number | null; mapY: number | null;
  accessible: boolean; accessibilityNotes: string | null; imageUrl: string | null;
};

export function getBuildings(token: string, search?: string, signal?: AbortSignal) {
  const query = search ? `?search=${encodeURIComponent(search)}` : "";
  const request = () => apiRequest<Building[]>(`/api/buildings${query}`, { token, signal });
  // Search requests have caller-owned cancellation; cache the shared campus directory only.
  return search || signal
    ? request()
    : cachedRequest(`buildings:${token}`, request, 60_000);
}

export function getBuilding(token: string, id: number) {
  return cachedRequest(`building:${token}:${id}`, () => apiRequest<Building>(`/api/buildings/${id}`, { token }), 60_000);
}

