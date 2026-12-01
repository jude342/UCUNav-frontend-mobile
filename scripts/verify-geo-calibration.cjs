const fs = require("fs");
const path = require("path");
const ts = require("typescript");
const sourcePath = path.join(__dirname, "..", "src", "utils", "geo.ts");
const source = fs.readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const moduleObject = { exports: {} };
new Function("exports", "require", "module", compiled)(moduleObject.exports, require, moduleObject);
const { gpsToMap } = moduleObject.exports;
const calibration = {
  id: 1,
  ref1Lat: 15.979967, ref1Lon: 120.560438, ref1MapX: 49.92, ref1MapY: 14.04,
  ref2Lat: 15.980135, ref2Lon: 120.560297, ref2MapX: 56.89, ref2MapY: 14.79,
  ref3Lat: 15.978526, ref3Lon: 120.560571, ref3MapX: 9.17, ref3MapY: 15.54,
  updatedAt: null,
};
const references = [
  { latitude: calibration.ref1Lat, longitude: calibration.ref1Lon, x: calibration.ref1MapX, y: calibration.ref1MapY },
  { latitude: calibration.ref2Lat, longitude: calibration.ref2Lon, x: calibration.ref2MapX, y: calibration.ref2MapY },
  { latitude: calibration.ref3Lat, longitude: calibration.ref3Lon, x: calibration.ref3MapX, y: calibration.ref3MapY },
];
for (let index = 0; index < references.length; index += 1) {
  const reference = references[index];
  const result = gpsToMap(reference, calibration);
  if (!result || Math.abs(result.x - reference.x) > 1e-7 || Math.abs(result.y - reference.y) > 1e-7) {
    throw new Error("Reference point " + (index + 1) + " mismatch: expected (" + reference.x + ", " + reference.y + "), got " + JSON.stringify(result));
  }
  console.log("Reference " + (index + 1) + ": ok (" + result.x.toFixed(5) + ", " + result.y.toFixed(5) + ")");
}
console.log("All three GPS calibration references map to their exact map coordinates.");
