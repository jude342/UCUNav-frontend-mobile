import { apiRequest } from "./client";
import type { Building } from "./buildings";
import type { MapCalibration } from "./mapCalibration";

export type BuildingUpdate = Pick<Building,
  "name" | "category" | "description" | "latitude" | "longitude" | "mapX" | "mapY"
  | "accessible" | "accessibilityNotes" | "imageUrl"
>;

export function updateAdminBuilding(token: string, id: number, building: BuildingUpdate) {
  return apiRequest<Building>(`/api/admin/buildings/${id}`, { method: "PUT", body: building, token });
}

export function updateAdminMapCalibration(token: string, calibration: MapCalibration) {
  return apiRequest<MapCalibration>("/api/admin/map-calibration", { method: "PUT", body: calibration, token });
}
