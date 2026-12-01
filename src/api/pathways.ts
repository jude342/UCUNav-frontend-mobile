import { apiRequest } from "./client";

export type LocationType = "building" | "facility" | "waypoint";
export type Waypoint = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  mapX: number;
  mapY: number;
};
export type Pathway = {
  id: number;
  fromType: LocationType;
  fromId: number;
  toType: LocationType;
  toId: number;
  description: string;
  accessible: boolean;
  status: "open" | "restricted" | "closed";
};

export const getWaypoints = (token: string) => apiRequest<Waypoint[]>("/api/waypoints", { token });
export const getPathways = (token: string) => apiRequest<Pathway[]>("/api/pathways", { token });

export function lookupPathway(token: string, route: {
  fromType: LocationType;
  fromId: number;
  toType: LocationType;
  toId: number;
}) {
  const query = new URLSearchParams({
    fromType: route.fromType,
    fromId: String(route.fromId),
    toType: route.toType,
    toId: String(route.toId),
  });
  return apiRequest<Pathway>(`/api/pathways/lookup?${query.toString()}`, { token });
}
