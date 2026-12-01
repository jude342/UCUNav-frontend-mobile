import type { MapCalibration } from "../api/mapCalibration";

export type Coordinate = { latitude: number; longitude: number };
export type MapPoint = { x: number; y: number };
export type MapGpsReference = { latitude: number | null; longitude: number | null; mapX: number | null; mapY: number | null };
export type AffineMapTransform = {
  xEast: number; xNorth: number; xOffset: number;
  yEast: number; yNorth: number; yOffset: number;
};

const DEG_TO_RAD = Math.PI / 180;
const LONGITUDE_METERS_PER_DEGREE = 111_320;
const LATITUDE_METERS_PER_DEGREE = 110_540;
const IMAGE_WIDTH = 1205;
const IMAGE_HEIGHT = 1200;
const RELATIVE_COLLINEARITY_LIMIT = 1e-5;
// Building-derived transforms are only a fallback. Reject fits whose average residual
// would place the user tens of map pixels away from the supplied building pins.
const MAX_BUILDING_FIT_RMS_PIXELS = 40;

export function haversineMeters(from: Coordinate, to: Coordinate): number {
  const lat1 = from.latitude * DEG_TO_RAD;
  const lat2 = to.latitude * DEG_TO_RAD;
  const dLat = (to.latitude - from.latitude) * DEG_TO_RAD;
  const dLon = (to.longitude - from.longitude) * DEG_TO_RAD;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toLocalMeters(point: Coordinate, origin: Coordinate): MapPoint {
  const longitudeScale = Math.cos(origin.latitude * DEG_TO_RAD) * LONGITUDE_METERS_PER_DEGREE;
  return {
    x: (point.longitude - origin.longitude) * longitudeScale,
    y: (point.latitude - origin.latitude) * LATITUDE_METERS_PER_DEGREE,
  };
}

function fitThreePoints(local: readonly MapPoint[], mapped: readonly MapPoint[]): AffineMapTransform | null {
  const [origin, second, third] = local;
  const [originMap, secondMap, thirdMap] = mapped;
  const east2 = second.x - origin.x;
  const north2 = second.y - origin.y;
  const east3 = third.x - origin.x;
  const north3 = third.y - origin.y;
  const determinant = east2 * north3 - east3 * north2;
  const longestEdgeSquared = Math.max(
    east2 ** 2 + north2 ** 2,
    east3 ** 2 + north3 ** 2,
    (east3 - east2) ** 2 + (north3 - north2) ** 2,
  );
  const relativeArea = longestEdgeSquared === 0 ? 0 : Math.abs(determinant) / longestEdgeSquared;
  if (!Number.isFinite(relativeArea) || relativeArea < RELATIVE_COLLINEARITY_LIMIT) return null;

  const solveAxis = (originValue: number, secondValue: number, thirdValue: number) => {
    const secondDelta = secondValue - originValue;
    const thirdDelta = thirdValue - originValue;
    return {
      east: (secondDelta * north3 - thirdDelta * north2) / determinant,
      north: (east2 * thirdDelta - east3 * secondDelta) / determinant,
    };
  };
  const x = solveAxis(originMap.x, secondMap.x, thirdMap.x);
  const y = solveAxis(originMap.y, secondMap.y, thirdMap.y);
  const transform = { xEast: x.east, xNorth: x.north, xOffset: originMap.x, yEast: y.east, yNorth: y.north, yOffset: originMap.y };
  return Object.values(transform).every(Number.isFinite) ? transform : null;
}

function fitLeastSquares(local: readonly MapPoint[], mapped: readonly MapPoint[]): AffineMapTransform | null {
  if (local.length < 3 || local.length !== mapped.length) return null;
  const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const eastMean = mean(local.map((point) => point.x));
  const northMean = mean(local.map((point) => point.y));
  const xMean = mean(mapped.map((point) => point.x));
  const yMean = mean(mapped.map((point) => point.y));
  let ee = 0; let en = 0; let nn = 0; let ex = 0; let nx = 0; let ey = 0; let ny = 0;
  for (let index = 0; index < local.length; index += 1) {
    const east = local[index].x - eastMean;
    const north = local[index].y - northMean;
    const x = mapped[index].x - xMean;
    const y = mapped[index].y - yMean;
    ee += east * east; en += east * north; nn += north * north;
    ex += east * x; nx += north * x; ey += east * y; ny += north * y;
  }
  const determinant = ee * nn - en * en;
  const scale = (ee + nn) ** 2;
  if (!Number.isFinite(determinant) || scale === 0 || determinant / scale < RELATIVE_COLLINEARITY_LIMIT ** 2) return null;
  const xEast = (ex * nn - nx * en) / determinant;
  const xNorth = (nx * ee - ex * en) / determinant;
  const yEast = (ey * nn - ny * en) / determinant;
  const yNorth = (ny * ee - ey * en) / determinant;
  const transform = {
    xEast, xNorth, xOffset: xMean - xEast * eastMean - xNorth * northMean,
    yEast, yNorth, yOffset: yMean - yEast * eastMean - yNorth * northMean,
  };
  return Object.values(transform).every(Number.isFinite) ? transform : null;
}

function applyTransform(point: Coordinate, origin: Coordinate, transform: AffineMapTransform): MapPoint {
  const local = toLocalMeters(point, origin);
  return {
    x: transform.xEast * local.x + transform.xNorth * local.y + transform.xOffset,
    y: transform.yEast * local.x + transform.yNorth * local.y + transform.yOffset,
  };
}

function finiteNumber(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function validCoordinate(latitude: number, longitude: number): boolean {
  return Number.isFinite(latitude) && latitude >= -90 && latitude <= 90
    && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;
}

export type NormalizedMapGpsReference = { latitude: number; longitude: number; mapX: number; mapY: number };

export function normalizeMapGpsReferences(buildings: readonly MapGpsReference[]): NormalizedMapGpsReference[] {
  return buildings.flatMap((building) => {
    if (building.latitude == null || building.longitude == null || building.mapX == null || building.mapY == null) return [];
    const latitude = finiteNumber(building.latitude);
    const longitude = finiteNumber(building.longitude);
    const mapX = finiteNumber(building.mapX);
    const mapY = finiteNumber(building.mapY);
    if (latitude == null || longitude == null || mapX == null || mapY == null
      || !validCoordinate(latitude, longitude) || mapX < 0 || mapX > 100 || mapY < 0 || mapY > 100) return [];
    return [{ latitude, longitude, mapX, mapY }];
  });
}

export function countGpsMapReferences(buildings: readonly MapGpsReference[]): number {
  return normalizeMapGpsReferences(buildings).length;
}

function relativeTriangleArea(points: readonly MapPoint[]): number {
  const [first, second, third] = points;
  const east2 = second.x - first.x;
  const north2 = second.y - first.y;
  const east3 = third.x - first.x;
  const north3 = third.y - first.y;
  const determinant = east2 * north3 - east3 * north2;
  const longestEdgeSquared = Math.max(
    east2 ** 2 + north2 ** 2,
    east3 ** 2 + north3 ** 2,
    (east3 - east2) ** 2 + (north3 - north2) ** 2,
  );
  return longestEdgeSquared === 0 ? 0 : Math.abs(determinant) / longestEdgeSquared;
}

/** Human-readable reason why the saved three-point calibration cannot be used. */
export function calibrationIssue(calibration: MapCalibration): string | null {
  const rawPoints = [
    { latitude: calibration.ref1Lat, longitude: calibration.ref1Lon, x: calibration.ref1MapX, y: calibration.ref1MapY },
    { latitude: calibration.ref2Lat, longitude: calibration.ref2Lon, x: calibration.ref2MapX, y: calibration.ref2MapY },
    { latitude: calibration.ref3Lat, longitude: calibration.ref3Lon, x: calibration.ref3MapX, y: calibration.ref3MapY },
  ];
  const points = rawPoints.map((point) => ({
    latitude: finiteNumber(point.latitude),
    longitude: finiteNumber(point.longitude),
    x: finiteNumber(point.x),
    y: finiteNumber(point.y),
  }));
  if (points.some((point) => point.latitude == null || point.longitude == null || point.x == null || point.y == null
    || !validCoordinate(point.latitude, point.longitude) || point.x < 0 || point.x > 100 || point.y < 0 || point.y > 100)) {
    return "one or more reference coordinates or map pins are missing or outside valid ranges";
  }

  const references = points as { latitude: number; longitude: number; x: number; y: number }[];
  const origin = { latitude: references[0].latitude, longitude: references[0].longitude };
  const local = references.map((point) => toLocalMeters(point, origin));
  const mapped = references.map((point) => ({ x: point.x, y: point.y }));
  if (relativeTriangleArea(local) < RELATIVE_COLLINEARITY_LIMIT) {
    return "the GPS references are too close together or nearly in a straight line";
  }
  if (relativeTriangleArea(mapped) < RELATIVE_COLLINEARITY_LIMIT) {
    return "the selected map pins are too close together or nearly in a straight line";
  }
  return null;
}

export function affineFromCalibration(calibration: MapCalibration): { origin: Coordinate; transform: AffineMapTransform } | null {
  const references = [
    { latitude: calibration.ref1Lat, longitude: calibration.ref1Lon, x: calibration.ref1MapX, y: calibration.ref1MapY },
    { latitude: calibration.ref2Lat, longitude: calibration.ref2Lon, x: calibration.ref2MapX, y: calibration.ref2MapY },
    { latitude: calibration.ref3Lat, longitude: calibration.ref3Lon, x: calibration.ref3MapX, y: calibration.ref3MapY },
  ].map((point) => ({
    latitude: finiteNumber(point.latitude),
    longitude: finiteNumber(point.longitude),
    x: finiteNumber(point.x),
    y: finiteNumber(point.y),
  }));
  if (references.some((point) => point.latitude == null || point.longitude == null || point.x == null || point.y == null
    || !validCoordinate(point.latitude, point.longitude))) return null;
  const points = references as { latitude: number; longitude: number; x: number; y: number }[];
  const origin = { latitude: points[0].latitude, longitude: points[0].longitude };
  const local = points.map((point) => toLocalMeters(point, origin));
  const mapped = points.map((point) => ({ x: point.x, y: point.y }));
  const transform = fitThreePoints(local, mapped);
  return transform ? { origin, transform } : null;
}

export function affineFromBuildings(buildings: readonly MapGpsReference[]): { origin: Coordinate; transform: AffineMapTransform } | null {
  const references = normalizeMapGpsReferences(buildings);
  if (references.length < 3) return null;
  const origin = { latitude: references[0].latitude, longitude: references[0].longitude };
  const local = references.map((point) => toLocalMeters(point, origin));
  const mapped = references.map((point) => ({ x: point.mapX, y: point.mapY }));
  const transform = fitLeastSquares(local, mapped);
  if (!transform) return null;
  const squaredResiduals = local.map((point, index) => {
    const predictedX = transform.xEast * point.x + transform.xNorth * point.y + transform.xOffset;
    const predictedY = transform.yEast * point.x + transform.yNorth * point.y + transform.yOffset;
    const dxPixels = (predictedX - mapped[index].x) * IMAGE_WIDTH / 100;
    const dyPixels = (predictedY - mapped[index].y) * IMAGE_HEIGHT / 100;
    return dxPixels * dxPixels + dyPixels * dyPixels;
  });
  const rmsPixels = Math.sqrt(squaredResiduals.reduce((sum, error) => sum + error, 0) / squaredResiduals.length);
  if (!Number.isFinite(rmsPixels) || rmsPixels > MAX_BUILDING_FIT_RMS_PIXELS) return null;
  return { origin, transform };
}

export function gpsToMap(point: Coordinate, calibration: MapCalibration): MapPoint | null {
  if (!validCoordinate(point.latitude, point.longitude)) return null;
  const affine = affineFromCalibration(calibration);
  if (!affine) return null;
  return applyTransform(point, affine.origin, affine.transform);
}

export function gpsToMapFromBuildings(point: Coordinate, buildings: readonly MapGpsReference[]): MapPoint | null {
  if (!validCoordinate(point.latitude, point.longitude)) return null;
  const affine = affineFromBuildings(buildings);
  if (!affine) return null;
  return applyTransform(point, affine.origin, affine.transform);
}

/** Signed correction, in degrees, which rotates the map's geographic north vector to screen-up. */
export function mapNorthCorrectionDegrees(transform: AffineMapTransform): number | null {
  const northX = transform.xNorth * IMAGE_WIDTH / 100;
  const northY = transform.yNorth * IMAGE_HEIGHT / 100;
  if (!Number.isFinite(northX) || !Number.isFinite(northY) || Math.hypot(northX, northY) < 1e-10) return null;
  const imageBearing = Math.atan2(northX, -northY) / DEG_TO_RAD;
  return ((-imageBearing + 540) % 360) - 180;
}

/** Rotation applied to the image so the user's heading points to the top of the screen. */
export function followMapRotationDegrees(headingDegrees: number, northCorrectionDegrees: number): number {
  return -(headingDegrees - northCorrectionDegrees);
}

/** Maximum map-pixel displacement for a GPS accuracy radius, using the real SVG/PNG dimensions. */
export function accuracyRadiusPixels(accuracyMeters: number, transform: AffineMapTransform): number | null {
  if (!Number.isFinite(accuracyMeters) || accuracyMeters < 0) return null;
  const a = transform.xEast * IMAGE_WIDTH / 100;
  const b = transform.xNorth * IMAGE_WIDTH / 100;
  const c = transform.yEast * IMAGE_HEIGHT / 100;
  const d = transform.yNorth * IMAGE_HEIGHT / 100;
  const trace = a * a + b * b + c * c + d * d;
  const determinant = a * d - b * c;
  const largestSingularValue = Math.sqrt(Math.max(0, (trace + Math.sqrt(Math.max(0, trace * trace - 4 * determinant * determinant))) / 2));
  return Number.isFinite(largestSingularValue) ? accuracyMeters * largestSingularValue : null;
}

export function outsideMappedBounds(point: MapPoint, marginPercent = 5): boolean {
  return point.x < -marginPercent || point.x > 100 + marginPercent
    || point.y < -marginPercent || point.y > 100 + marginPercent;
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters)) return "Distance unavailable";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}
