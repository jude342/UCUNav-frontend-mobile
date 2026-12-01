import { describe, expect, it } from "vitest";
import type { MapCalibration } from "../api/mapCalibration";
import { affineFromCalibration, followMapRotationDegrees, gpsToMap, mapNorthCorrectionDegrees } from "./geo";

const campusCalibration: MapCalibration = {
  id: 1,
  ref1Lat: 15.978526, ref1Lon: 120.560571, ref1MapX: 9.17, ref1MapY: 15.54,
  ref2Lat: 15.978748, ref2Lon: 120.560839, ref2MapX: 18.05, ref2MapY: 26.04,
  ref3Lat: 15.978442, ref3Lon: 120.560979, ref3MapX: 10.08, ref3MapY: 30.54,
  updatedAt: null,
};

describe("GPS to campus map transform", () => {
  it("maps the three real calibration references exactly and a fourth campus check point within 1.1 map percentage points", () => {
    const references = [
      { latitude: campusCalibration.ref1Lat, longitude: campusCalibration.ref1Lon, x: campusCalibration.ref1MapX, y: campusCalibration.ref1MapY },
      { latitude: campusCalibration.ref2Lat, longitude: campusCalibration.ref2Lon, x: campusCalibration.ref2MapX, y: campusCalibration.ref2MapY },
      { latitude: campusCalibration.ref3Lat, longitude: campusCalibration.ref3Lon, x: campusCalibration.ref3MapX, y: campusCalibration.ref3MapY },
    ];
    for (const reference of references) {
      const mapped = gpsToMap({ latitude: reference.latitude, longitude: reference.longitude }, campusCalibration);
      expect(mapped?.x).toBeCloseTo(reference.x, 8);
      expect(mapped?.y).toBeCloseTo(reference.y, 8);
    }

    const check = gpsToMap({ latitude: 15.979013, longitude: 120.560567 }, campusCalibration);
    const expected = { x: 24.52, y: 16.29 };
    expect(check).not.toBeNull();
    expect(Math.hypot(check!.x - expected.x, check!.y - expected.y)).toBeLessThan(1.1);
  });

  it("rejects calibration references that are relatively collinear", () => {
    const collinear: MapCalibration = {
      ...campusCalibration,
      ref2Lat: campusCalibration.ref1Lat + 0.001,
      ref2Lon: campusCalibration.ref1Lon,
      ref3Lat: campusCalibration.ref1Lat + 0.002,
      ref3Lon: campusCalibration.ref1Lon,
    };
    expect(gpsToMap({ latitude: 15.979, longitude: 120.561 }, collinear)).toBeNull();
  });

  it("corrects a map whose geographic north is rotated 30 degrees", () => {
    const rotated: MapCalibration = {
      id: 2,
      ref1Lat: 0, ref1Lon: 0, ref1MapX: 50, ref1MapY: 50,
      ref2Lat: 0, ref2Lon: 100 / 111_320, ref2MapX: 58.66, ref2MapY: 55,
      ref3Lat: 100 / 110_540, ref3Lon: 0, ref3MapX: 55, ref3MapY: 41.34,
      updatedAt: null,
    };
    const affine = affineFromCalibration(rotated);
    expect(affine).not.toBeNull();
    const affineNorthCorrection = mapNorthCorrectionDegrees(affine!.transform);
    expect(affineNorthCorrection).not.toBeNull();
    expect(affineNorthCorrection!).toBeCloseTo(-30, 0);
    expect(followMapRotationDegrees(0, affineNorthCorrection!)).toBeCloseTo(-30, 0);
    expect(followMapRotationDegrees(70, affineNorthCorrection!)).toBeCloseTo(-100, 0);
    expect(gpsToMap({ latitude: rotated.ref1Lat, longitude: rotated.ref1Lon }, rotated)?.x).toBeCloseTo(50, 8);
  });
});
