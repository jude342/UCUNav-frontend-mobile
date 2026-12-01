import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, AppState, Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as Location from "expo-location";
import * as Clipboard from "expo-clipboard";
import { Ionicons } from "@expo/vector-icons";
import { getBuildings, type Building } from "../api/buildings";
import { getMapCalibration, type MapCalibration } from "../api/mapCalibration";
import { useCampusLocation } from "../utils/useCampusLocation";
import { calibrationIssue, formatDistance, gpsToMap, gpsToMapFromBuildings, haversineMeters } from "../utils/geo";
import { getToken } from "../utils/authStorage";
import { ErrorBanner } from "./ErrorBanner";
import { theme } from "../theme";

type Props = { visible: boolean; onClose: () => void };

export function LocationDiagnosticsPanel({ visible, onClose }: Props) {
  const { coordinate, rawCoordinate, accuracyMeters, accuracyThresholdMeters, lastUpdatedAt, permissionState, error: locationError, startTracking, stopTracking } = useCampusLocation();
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [calibration, setCalibration] = useState<MapCalibration | null>(null);
  const [calibrationStatus, setCalibrationStatus] = useState("Not checked");
  const [headingDegrees, setHeadingDegrees] = useState<number | null>(null);
  const [headingAccuracy, setHeadingAccuracy] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Sign in to load campus location diagnostics.");
      const [items, calibrationResult] = await Promise.all([
        getBuildings(token),
        getMapCalibration(token, true).then((value) => ({ value, error: null as unknown }))
          .catch((reason: unknown) => ({ value: null, error: reason })),
      ]);
      setBuildings(items);
      setCalibration(calibrationResult.value);
      const calibrationError = calibrationResult.error as (Error & { status?: number }) | null;
      setCalibrationStatus(calibrationError
        ? calibrationError.status === 404 ? "Not configured (404)" : `Load failed: ${calibrationError.message}`
        : "Loaded");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load location diagnostics.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!visible) return;
    void load();
    void startTracking();
    if (Platform.OS !== "web") {
      let subscription: Location.LocationSubscription | null = null;
      let active = true;
      const startHeading = () => {
        if (subscription || !active) return;
        void Location.watchHeadingAsync((heading) => {
          if (!active) return;
          const value = heading.trueHeading >= 0 ? heading.trueHeading : heading.magHeading;
          if (Number.isFinite(value)) setHeadingDegrees(value);
          setHeadingAccuracy(Number.isFinite(heading.accuracy) ? heading.accuracy : null);
        }).then((next) => { if (active && AppState.currentState === "active") subscription = next; else next.remove(); }).catch(() => {
          if (active) { setHeadingDegrees(null); setHeadingAccuracy(null); }
        });
      };
      startHeading();
      const stateListener = AppState.addEventListener("change", (state) => {
        if (state !== "active") { subscription?.remove(); subscription = null; }
        else startHeading();
      });
      return () => { active = false; stateListener.remove(); subscription?.remove(); stopTracking(); };
    }
    return () => stopTracking();
  }, [visible, load, startTracking, stopTracking]);

  const gpsBuildings = useMemo(() => buildings.filter((building) => building.latitude != null && building.longitude != null
    && Number.isFinite(Number(building.latitude)) && Number.isFinite(Number(building.longitude))), [buildings]);
  const nearest = useMemo(() => coordinate ? gpsBuildings.map((building) => ({
    building,
    distance: haversineMeters(coordinate, { latitude: Number(building.latitude), longitude: Number(building.longitude) }),
  })).sort((a, b) => a.distance - b.distance)[0] ?? null : null, [coordinate, gpsBuildings]);
  const rawNearest = useMemo(() => rawCoordinate ? gpsBuildings.map((building) => ({
    building,
    distance: haversineMeters(rawCoordinate, { latitude: Number(building.latitude), longitude: Number(building.longitude) }),
  })).sort((a, b) => a.distance - b.distance)[0] ?? null : null, [gpsBuildings, rawCoordinate]);  const calibratedPosition = useMemo(() => coordinate && calibration ? gpsToMap(coordinate, calibration) : null, [calibration, coordinate]);
  const mapped = useMemo(() => {
    if (!coordinate) return null;
    return calibration ? gpsToMap(coordinate, calibration) ?? gpsToMapFromBuildings(coordinate, buildings) : gpsToMapFromBuildings(coordinate, buildings);
  }, [buildings, calibration, coordinate]);

  const calibrationPointSummary = calibration
    ? [1, 2, 3].map((index) => {
      const refs = calibration as unknown as Record<string, unknown>;
      const lat = Number(refs["ref" + index + "Lat"]);
      const lon = Number(refs["ref" + index + "Lon"]);
      const x = Number(refs["ref" + index + "MapX"]);
      const y = Number(refs["ref" + index + "MapY"]);
      return "#" + index + " GPS " + lat.toFixed(7) + "," + lon.toFixed(7) + " -> map " + x.toFixed(2) + "%," + y.toFixed(2) + "%";
    }).join(" | ")
    : "Unavailable";
  const diagnostics = [
    "Raw GPS latitude: " + (rawCoordinate?.latitude.toFixed(7) ?? "Unavailable"),
    "Raw GPS longitude: " + (rawCoordinate?.longitude.toFixed(7) ?? "Unavailable"),
    "Smoothed coordinate used by map: " + (coordinate ? coordinate.latitude.toFixed(7) + ", " + coordinate.longitude.toFixed(7) : "Unavailable"),
    "Accuracy: " + (accuracyMeters == null ? "Unavailable" : accuracyMeters.toFixed(1) + " m"),
    "GPS accuracy threshold: " + accuracyThresholdMeters.toFixed(0) + " m",
    "Heading: " + (headingDegrees == null ? "Unavailable" : headingDegrees.toFixed(1) + "°"),
    "Heading accuracy: " + (headingAccuracy == null ? "Unavailable" : headingAccuracy.toFixed(1) + "°"),
    "Map position: " + (mapped ? mapped.x.toFixed(2) + "%, " + mapped.y.toFixed(2) + "%" : "Unavailable"),
    "Mapped using: " + (calibratedPosition ? "saved calibration" : mapped ? "building fallback" : "none"),
    "Nearest building (raw GPS): " + (rawNearest ? rawNearest.building.name + " (" + formatDistance(rawNearest.distance) + ")" : "Unavailable"),
    "Nearest building (smoothed): " + (nearest ? nearest.building.name + " (" + formatDistance(nearest.distance) + ")" : "Unavailable"),
    "GPS-tagged buildings: " + gpsBuildings.length + " / " + buildings.length + (gpsBuildings.length < buildings.length ? " — Building GPS data missing" : ""),
    "Calibration: " + calibrationStatus + (calibration ? calibrationIssue(calibration) ? " - unusable: " + calibrationIssue(calibration) : " - geometry valid" : ""),
    "Calibration refs: " + calibrationPointSummary,
    "Last location update: " + (lastUpdatedAt ? new Date(lastUpdatedAt).toLocaleString() : "Unavailable"),
    "Permission: " + permissionState,
  ].join("\n");

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(diagnostics);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not copy diagnostics.");
    }
  };

  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={styles.backdrop}>
      <View style={styles.panel}>
        <View style={styles.header}>
          <View style={styles.titleWrap}><View style={styles.icon}><Ionicons name="navigate-outline" size={19} color={theme.colors.primary} /></View><View><Text style={styles.title}>Location diagnostics</Text><Text style={styles.subtitle}>Current device and map calibration state</Text></View></View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close diagnostics" style={styles.close} onPress={onClose}><Ionicons name="close" size={22} color={theme.colors.secondaryText} /></TouchableOpacity>
        </View>
        {loading ? <View style={styles.loading}><ActivityIndicator color={theme.colors.primary} /><Text style={styles.secondary}>Loading campus data…</Text></View> : <ScrollView style={styles.rows}>
          {[
            ["Raw GPS", rawCoordinate ? rawCoordinate.latitude.toFixed(7) + ", " + rawCoordinate.longitude.toFixed(7) : "Waiting for a location fix"],
            ["Smoothed coordinate used by map", coordinate ? coordinate.latitude.toFixed(7) + ", " + coordinate.longitude.toFixed(7) : "Unavailable"],
            ["Accuracy", accuracyMeters == null ? "Unavailable" : `${accuracyMeters.toFixed(1)} m (threshold ${accuracyThresholdMeters.toFixed(0)} m)`],
            ["Heading", headingDegrees == null ? "Unavailable" : `${headingDegrees.toFixed(1)}°`],
            ["Heading accuracy", headingAccuracy == null ? "Unavailable" : `${headingAccuracy.toFixed(1)}°`],
            ["Mapped position", mapped ? `${mapped.x.toFixed(2)}%, ${mapped.y.toFixed(2)}%` : "Unavailable"],
            ["Nearest building (raw GPS)", rawNearest ? rawNearest.building.name + " · " + formatDistance(rawNearest.distance) : "Unavailable"],
            ["Nearest building (smoothed)", nearest ? nearest.building.name + " · " + formatDistance(nearest.distance) : "Unavailable"],
            ["Building GPS", `${gpsBuildings.length} of ${buildings.length} buildings have coordinates${gpsBuildings.length < buildings.length ? " — Building GPS data missing" : ""}`],
            ["Calibration", calibrationStatus],
            ["Last update", lastUpdatedAt ? new Date(lastUpdatedAt).toLocaleString() : "Unavailable"],
            ["Permission", permissionState],
          ].map(([label, value]) => <View key={label} style={styles.row}><Text style={styles.label}>{label}</Text><Text selectable style={styles.value}>{value}</Text></View>)}
          {accuracyMeters != null && accuracyMeters > accuracyThresholdMeters && <Text style={styles.notice}>Weak GPS signal. The location dot may be approximate.</Text>}
          {headingAccuracy != null && (headingAccuracy < 0 || headingAccuracy > 25) && <Text style={styles.notice}>Calibrate compass (wave in a figure 8).</Text>}
          {!!locationError && <ErrorBanner message={locationError.message} onRetry={() => void startTracking()} />}
          {!!error && <ErrorBanner message={error} onRetry={() => void load()} />}
        </ScrollView>}
        <View style={styles.actions}>
          <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={() => { void load(); void startTracking(); }}><Ionicons name="refresh" size={16} color={theme.colors.primary} /><Text style={styles.secondaryButtonText}>Refresh</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={() => void copy()}><Ionicons name={copied ? "checkmark" : "copy-outline"} size={16} color={theme.colors.white} /><Text style={styles.primaryButtonText}>{copied ? "Copied" : "Copy"}</Text></TouchableOpacity>
        </View>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "center", padding: 16, backgroundColor: "rgba(15, 23, 42, 0.55)" },
  panel: { maxHeight: "88%", padding: 17, borderRadius: 18, backgroundColor: theme.colors.white },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingBottom: 13, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  titleWrap: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  icon: { width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: theme.colors.light },
  title: { color: theme.colors.text, fontSize: 16, fontWeight: "800" },
  subtitle: { marginTop: 3, color: theme.colors.secondaryText, fontSize: 10 },
  close: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  rows: { marginTop: 5 },
  row: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  label: { color: theme.colors.secondaryText, fontSize: 10, fontWeight: "700" },
  value: { marginTop: 3, color: theme.colors.text, fontSize: 12, lineHeight: 17 },
  secondary: { color: theme.colors.secondaryText, fontSize: 12 },
  loading: { minHeight: 170, alignItems: "center", justifyContent: "center", gap: 10 },
  notice: { marginTop: 10, padding: 10, color: "#92400E", borderRadius: 9, backgroundColor: "#FFFBEB", fontSize: 11, fontWeight: "700" },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8, paddingTop: 13, borderTopWidth: 1, borderTopColor: theme.colors.border },
  secondaryButton: { minHeight: 42, paddingHorizontal: 13, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 10, flexDirection: "row", alignItems: "center", gap: 7 },
  secondaryButtonText: { color: theme.colors.primary, fontSize: 12, fontWeight: "700" },
  primaryButton: { minHeight: 42, paddingHorizontal: 15, borderRadius: 10, backgroundColor: theme.colors.primary, flexDirection: "row", alignItems: "center", gap: 7 },
  primaryButtonText: { color: theme.colors.white, fontSize: 12, fontWeight: "700" },
});
