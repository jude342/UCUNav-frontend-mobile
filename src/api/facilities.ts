import { apiRequest } from "./client";
import { cachedRequest } from "./memoryCache";

export type Facility = {
  id: number;
  buildingId: number | null;
  name: string;
  category: "office" | "laboratory" | "facility" | "other";
  description: string | null;
  locationNote: string | null;
  accessible: boolean;
  accessibilityNotes: string | null;
  imageUrl: string | null;
};

export const getFacilities = (token: string, signal?: AbortSignal) =>
  apiRequest<Facility[]>("/api/facilities", { token, signal });

export const getFacility = (token: string, id: number) =>
  apiRequest<Facility>(`/api/facilities/${id}`, { token });

export const getBuildingFacilities = (token: string, buildingId: number) =>
  cachedRequest(`building-facilities:${token}:${buildingId}`, () =>
    apiRequest<Facility[]>(`/api/buildings/${buildingId}/facilities`, { token }), 60_000);
