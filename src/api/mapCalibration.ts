import { apiRequest } from "./client";
import { cachedRequest } from "./memoryCache";

export type MapCalibration = {
  id: number;
  ref1Lat: number; ref1Lon: number; ref1MapX: number; ref1MapY: number;
  ref2Lat: number; ref2Lon: number; ref2MapX: number; ref2MapY: number;
  ref3Lat: number; ref3Lon: number; ref3MapX: number; ref3MapY: number;
  updatedAt: string | null;
};

export const getMapCalibration = (token: string, refresh = false) => {
  const request = () => apiRequest<MapCalibration>("/api/map-calibration", { token });
  return refresh ? request() : cachedRequest("map-calibration:" + token, request, 300_000);
};