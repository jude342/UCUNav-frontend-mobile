import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, FlatList, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { Building, getBuildings, getBuilding } from "../../api/buildings";
import { updateAdminBuilding, updateAdminMapCalibration } from "../../api/admin";
import { getMapCalibration, MapCalibration } from "../../api/mapCalibration";
import { clearApiMemoryCache } from "../../api/memoryCache";
import { getToken } from "../../utils/authStorage";
import { ErrorBanner } from "../../components/ErrorBanner";
import { LoadingState } from "../../components/LoadingState";
import { theme } from "../../theme";

type Reading = { latitude: number; longitude: number; accuracy: number };
type CaptureResult = { latitude: number; longitude: number; averageAccuracy: number; count: number };
type CalibrationRef = "" | "ref1" | "ref2" | "ref3";

function apiStatus(reason: unknown) { return (reason as { status?: number })?.status; }

export function CalibrationCapture() {
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [calibration, setCalibration] = useState<MapCalibration | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [calibrationNotice, setCalibrationNotice] = useState("");
  const [buildingId, setBuildingId] = useState<number | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [collecting, setCollecting] = useState(false);
  const [acceptedCount, setAcceptedCount] = useState(0);
  const [rejectedCount, setRejectedCount] = useState(0);
  const [latestAccuracy, setLatestAccuracy] = useState<number | null>(null);
  const [captureError, setCaptureError] = useState("");
  const [result, setResult] = useState<CaptureResult | null>(null);
  const [referenceSlot, setReferenceSlot] = useState<CalibrationRef>("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const subscription = useRef<Location.LocationSubscription | null>(null);
  const samples = useRef<Reading[]>([]);
  const captureId = useRef(0);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(""); setCalibrationNotice("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Sign in again to use calibration capture.");
      const [items, calibrationResult] = await Promise.all([
        getBuildings(token),
        getMapCalibration(token).then((value) => ({ value, error: null as unknown }))
          .catch((reason: unknown) => ({ value: null, error: reason })),
      ]);
      setBuildings(items);
      const calibrationError = calibrationResult.error;
      if (!calibrationError) {
        setCalibration(calibrationResult.value);
      } else if (apiStatus(calibrationError) === 404) {
        setCalibration(null);
        setCalibrationNotice("Map calibration is not configured yet. You can save building GPS coordinates now; configure all three references on the Map Calibration page first.");
      } else {
        setCalibration(null);
        setCalibrationNotice(calibrationError instanceof Error ? calibrationError.message : "Could not load existing calibration references.");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load buildings for calibration.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const stopCapture = useCallback(() => {
    captureId.current += 1;
    subscription.current?.remove();
    subscription.current = null;
    if (timeout.current) clearTimeout(timeout.current);
    timeout.current = null;
    setCollecting(false);
  }, []);

  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active" && subscription.current) {
        stopCapture();
        setCaptureError("GPS capture stopped because the app went to the background. Start again when you are at the building.");
      }
    });
    return () => {
      listener.remove();
      captureId.current += 1;
      subscription.current?.remove();
      subscription.current = null;
      if (timeout.current) clearTimeout(timeout.current);
      timeout.current = null;
    };
  }, [stopCapture]);

  const startCapture = async () => {
    setCaptureError(""); setSaveMessage(""); setResult(null); setAcceptedCount(0); setRejectedCount(0); setLatestAccuracy(null); samples.current = [];
    if (!buildingId) { setCaptureError("Choose a building before starting GPS capture."); return; }
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== "granted" && permission.canAskAgain) permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setCaptureError(permission.canAskAgain ? "Location permission is required to capture coordinates." : "Location permission is blocked. Enable it in device settings and retry.");
        return;
      }
      if (Platform.OS !== "web") {
        try { if (!(await Location.hasServicesEnabledAsync())) { setCaptureError("Location services are off. Turn on GPS and retry."); return; } }
        catch { /* Some browsers do not expose a separate location-services switch. */ }
      }
      const currentCapture = ++captureId.current;
      setCollecting(true);
      const watch = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 1 },
        (position) => {
          if (captureId.current !== currentCapture) return;
          const accuracy = position.coords.accuracy;
          setLatestAccuracy(Number.isFinite(accuracy) ? accuracy : null);
          if (accuracy == null || !Number.isFinite(accuracy) || accuracy > 15
            || !Number.isFinite(position.coords.latitude) || !Number.isFinite(position.coords.longitude)
            || position.coords.latitude < -90 || position.coords.latitude > 90
            || position.coords.longitude < -180 || position.coords.longitude > 180) {
            setRejectedCount((count) => count + 1);
            return;
          }
          const reading = { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy };
          const next = [...samples.current, reading];
          samples.current = next;
          setAcceptedCount(next.length);
          if (next.length >= 10) {
            const completed = {
              latitude: next.reduce((sum, item) => sum + item.latitude, 0) / next.length,
              longitude: next.reduce((sum, item) => sum + item.longitude, 0) / next.length,
              averageAccuracy: next.reduce((sum, item) => sum + item.accuracy, 0) / next.length,
              count: next.length,
            };
            setResult(completed);
            setSaveMessage("");
            stopCapture();
          }
        },
        (reason) => { if (captureId.current === currentCapture) { stopCapture(); setCaptureError(reason || "GPS could not provide readings."); } },
      );
      if (captureId.current === currentCapture && AppState.currentState === "active") subscription.current = watch;
      else {
        watch.remove();
        if (captureId.current === currentCapture) {
          stopCapture();
          setCaptureError("GPS capture stopped because the app went to the background. Start again when you are at the building.");
        }
      }
      if (captureId.current === currentCapture) timeout.current = setTimeout(() => {
        if (captureId.current === currentCapture) {
          stopCapture();
          setCaptureError(`Capture timed out after ${samples.current.length} acceptable readings. Move to a clearer GPS area and retry.`);
        }
      }, 90_000);
    } catch (reason) {
      stopCapture();
      setCaptureError(reason instanceof Error ? reason.message : "Could not start GPS capture.");
    }
  };

  const building = buildings.find((item) => item.id === buildingId) ?? null;
  const filteredBuildings = useMemo(() => buildings.filter((item) => item.name.toLowerCase().includes(pickerQuery.trim().toLowerCase())), [buildings, pickerQuery]);

  const saveCapture = async () => {
    if (!building || !result) return;
    setSaving(true); setCaptureError(""); setSaveMessage("");
    let buildingSaved = false;
    try {
      const token = await getToken();
      if (!token) throw new Error("Sign in again to save captured coordinates.");
      const freshBuilding = await getBuilding(token, building.id);
      const mapX = Number(freshBuilding.mapX);
      const mapY = Number(freshBuilding.mapY);
      if (referenceSlot && (!calibration || !Number.isFinite(mapX) || !Number.isFinite(mapY) || mapX < 0 || mapX > 100 || mapY < 0 || mapY > 100)) {
        throw new Error("This building needs valid map X/Y coordinates before it can be used as a calibration reference.");
      }

      await updateAdminBuilding(token, building.id, { ...freshBuilding, latitude: result.latitude, longitude: result.longitude });
      buildingSaved = true;
      clearApiMemoryCache();
      if (referenceSlot && calibration) {
        const prefix = referenceSlot;
        const updated: MapCalibration = {
          ...calibration,
          [`${prefix}Lat`]: result.latitude,
          [`${prefix}Lon`]: result.longitude,
          [`${prefix}MapX`]: mapX,
          [`${prefix}MapY`]: mapY,
        } as MapCalibration;
        const saved = await updateAdminMapCalibration(token, updated);
        setCalibration(saved);
      }
      setSaveMessage(referenceSlot ? `Saved coordinates for ${building.name} and updated ${referenceSlot.toUpperCase()} while retaining the other calibration references.` : `Saved GPS coordinates for ${building.name}.`);
      setConfirmOpen(false);
    } catch (reason) {
      const detail = reason instanceof Error ? reason.message : "Save failed.";
      setCaptureError(buildingSaved ? `Building GPS was saved, but the calibration reference update failed: ${detail}` : detail);
    } finally { setSaving(false); }
  };

  return <View style={styles.card}>
    <View style={styles.cardHeading}><View style={styles.headingIcon}><Ionicons name="locate-outline" size={19} color={theme.colors.primary} /></View><View style={styles.headingCopy}><Text style={styles.title}>Calibration capture</Text><Text style={styles.subtitle}>Record accurate GPS coordinates at a campus building.</Text></View></View>
    {loading ? <LoadingState message="Loading buildings and saved calibration..." /> : error ? <ErrorBanner message={error} onRetry={() => void load()} /> : <>
      <TouchableOpacity accessibilityRole="button" style={styles.selectBuilding} onPress={() => setPickerOpen(true)}>
        <View style={{ flex: 1 }}><Text style={styles.selectLabel}>Building</Text><Text style={styles.selectValue}>{building?.name || "Choose a building"}</Text></View><Ionicons name="chevron-down" size={18} color={theme.colors.secondaryText} />
      </TouchableOpacity>
      {!!calibrationNotice && <Text style={styles.notice}>{calibrationNotice}</Text>}
      <View style={styles.instructions}><Ionicons name="information-circle-outline" size={17} color={theme.colors.primary} /><Text style={styles.instructionsText}>Stand near the building entrance and hold still. The tool accepts 10 readings with accuracy of 15 m or better.</Text></View>
      <View style={styles.captureRow}>
        <TouchableOpacity accessibilityRole="button" disabled={!building || collecting} style={[styles.primaryButton, (!building || collecting) && styles.disabledButton]} onPress={() => void startCapture()}>
          {collecting ? <ActivityIndicator color={theme.colors.white} /> : <Ionicons name="radio-button-on-outline" size={17} color={theme.colors.white} />}
          <Text style={styles.primaryButtonText}>{collecting ? "Capturing..." : "Start GPS capture"}</Text>
        </TouchableOpacity>
        {collecting && <TouchableOpacity accessibilityRole="button" style={styles.cancelButton} onPress={() => { stopCapture(); setCaptureError("Capture stopped."); }}><Text style={styles.cancelText}>Stop</Text></TouchableOpacity>}
      </View>
      {(collecting || acceptedCount > 0 || rejectedCount > 0) && <View style={styles.progress}>
        <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.min(100, acceptedCount * 10)}%` }]} /></View>
        <Text style={styles.progressText}>{acceptedCount}/10 acceptable readings · {rejectedCount} rejected{latestAccuracy != null ? ` · latest ${latestAccuracy.toFixed(1)} m` : ""}</Text>
        {latestAccuracy != null && latestAccuracy > 15 && <Text style={styles.weakGps}>Weak GPS fix rejected. Wait for accuracy to reach 15 m or better.</Text>}
      </View>}
      {result && <View style={styles.summary}>
        <Text style={styles.summaryTitle}>Capture summary</Text>
        <Text style={styles.summaryValue}>Latitude {result.latitude.toFixed(7)}</Text>
        <Text style={styles.summaryValue}>Longitude {result.longitude.toFixed(7)}</Text>
        <Text style={styles.summarySub}>{result.count} accepted readings · average accuracy {result.averageAccuracy.toFixed(1)} m</Text>
        <Text style={styles.selectLabel}>Optional calibration reference</Text>
        <View style={styles.referenceChoices}>
          {(["", "ref1", "ref2", "ref3"] as CalibrationRef[]).map((slot) => <TouchableOpacity key={slot || "none"} accessibilityRole="button" disabled={!!slot && !calibration} onPress={() => setReferenceSlot(slot)} style={[styles.referenceChoice, referenceSlot === slot && styles.referenceChoiceActive, !!slot && !calibration && styles.disabledChoice]}>
            <Text style={[styles.referenceChoiceText, referenceSlot === slot && styles.referenceChoiceTextActive]}>{slot ? slot.toUpperCase() : "Building only"}</Text>
          </TouchableOpacity>)}
        </View>
        <TouchableOpacity accessibilityRole="button" style={styles.saveButton} onPress={() => setConfirmOpen(true)}><Ionicons name="save-outline" size={17} color={theme.colors.white} /><Text style={styles.primaryButtonText}>Review and save</Text></TouchableOpacity>
      </View>}
      {!!saveMessage && <Text style={styles.success}>{saveMessage}</Text>}
      {!!captureError && <ErrorBanner message={captureError} onRetry={captureError.includes("permission") || captureError.includes("GPS") ? () => void startCapture() : () => setCaptureError("")} />}
    </>}

    <Modal visible={pickerOpen} transparent animationType="slide" onRequestClose={() => setPickerOpen(false)}>
      <View style={styles.modalBackdrop}><View style={styles.pickerPanel}><View style={styles.modalHeading}><Text style={styles.modalTitle}>Choose a building</Text><TouchableOpacity onPress={() => setPickerOpen(false)}><Ionicons name="close" size={23} color={theme.colors.secondaryText} /></TouchableOpacity></View>
        <TextInput value={pickerQuery} onChangeText={setPickerQuery} placeholder="Search buildings" placeholderTextColor={theme.colors.secondaryText} style={styles.search} />
        <FlatList data={filteredBuildings} keyExtractor={(item) => String(item.id)} keyboardShouldPersistTaps="handled" ListEmptyComponent={<Text style={styles.empty}>No buildings match this search.</Text>} renderItem={({ item }) => <TouchableOpacity style={styles.buildingChoice} onPress={() => { setBuildingId(item.id); setResult(null); setReferenceSlot(""); setPickerOpen(false); }}><Text style={styles.buildingChoiceName}>{item.name}</Text><Text style={styles.buildingChoiceSub}>{item.category || "Building"}</Text></TouchableOpacity>} />
      </View></View>
    </Modal>

    <Modal visible={confirmOpen} transparent animationType="fade" onRequestClose={() => setConfirmOpen(false)}>
      <View style={styles.modalBackdrop}><View style={styles.confirmPanel}>
        <View style={styles.confirmIcon}><Ionicons name="checkmark-circle-outline" size={25} color={theme.colors.primary} /></View>
        <Text style={styles.modalTitle}>Confirm coordinate save</Text>
        <Text style={styles.confirmText}>Save {result?.latitude.toFixed(7)}, {result?.longitude.toFixed(7)} for {building?.name}?{referenceSlot ? ` This also replaces ${referenceSlot.toUpperCase()} and keeps the other two reference slots.` : ""}</Text>
        <View style={styles.confirmActions}><TouchableOpacity style={styles.cancelButton} disabled={saving} onPress={() => setConfirmOpen(false)}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity><TouchableOpacity style={styles.primaryButton} disabled={saving} onPress={() => void saveCapture()}>{saving ? <ActivityIndicator color={theme.colors.white} /> : <Ionicons name="save-outline" size={16} color={theme.colors.white} />}<Text style={styles.primaryButtonText}>{saving ? "Saving..." : "Confirm save"}</Text></TouchableOpacity></View>
      </View></View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  card: { marginTop: 18, padding: 15, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.white },
  cardHeading: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 },
  headingIcon: { width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 11, backgroundColor: theme.colors.light },
  headingCopy: { flex: 1 },
  title: { color: theme.colors.text, fontSize: 15, fontWeight: "800" },
  subtitle: { color: theme.colors.secondaryText, fontSize: 10, lineHeight: 15, marginTop: 3 },
  selectBuilding: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 10 },
  selectLabel: { color: theme.colors.secondaryText, fontSize: 10, fontWeight: "700" },
  selectValue: { color: theme.colors.text, fontSize: 12, fontWeight: "700", marginTop: 3 },
  notice: { marginTop: 9, padding: 10, color: "#92400E", borderRadius: 9, backgroundColor: "#FFFBEB", fontSize: 10, lineHeight: 15 },
  instructions: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: 12, padding: 10, borderRadius: 9, backgroundColor: theme.colors.light },
  instructionsText: { flex: 1, color: theme.colors.dark, fontSize: 10, lineHeight: 15 },
  captureRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  primaryButton: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 13, borderRadius: 10, backgroundColor: theme.colors.primary },
  primaryButtonText: { color: theme.colors.white, fontSize: 11, fontWeight: "800" },
  disabledButton: { opacity: 0.55 },
  cancelButton: { minHeight: 42, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.white },
  cancelText: { color: theme.colors.secondaryText, fontSize: 11, fontWeight: "700" },
  progress: { marginTop: 12 },
  progressTrack: { height: 7, overflow: "hidden", borderRadius: 6, backgroundColor: theme.colors.border },
  progressFill: { height: 7, borderRadius: 6, backgroundColor: theme.colors.primary },
  progressText: { marginTop: 6, color: theme.colors.secondaryText, fontSize: 10 },
  weakGps: { marginTop: 5, color: "#92400E", fontSize: 10, fontWeight: "700" },
  summary: { marginTop: 13, padding: 12, borderRadius: 11, backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: theme.colors.border },
  summaryTitle: { marginBottom: 7, color: theme.colors.text, fontSize: 12, fontWeight: "800" },
  summaryValue: { color: theme.colors.text, fontSize: 11, lineHeight: 17, fontVariant: ["tabular-nums"] },
  summarySub: { marginTop: 5, marginBottom: 13, color: theme.colors.secondaryText, fontSize: 10 },
  referenceChoices: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 7 },
  referenceChoice: { minHeight: 34, justifyContent: "center", paddingHorizontal: 9, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.white },
  referenceChoiceActive: { borderColor: theme.colors.primary, backgroundColor: theme.colors.light },
  disabledChoice: { opacity: 0.45 },
  referenceChoiceText: { color: theme.colors.secondaryText, fontSize: 9, fontWeight: "800" },
  referenceChoiceTextActive: { color: theme.colors.dark },
  saveButton: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, marginTop: 12, borderRadius: 10, backgroundColor: theme.colors.primary },
  success: { marginTop: 10, color: theme.colors.success, fontSize: 11, lineHeight: 16, fontWeight: "700" },
  modalBackdrop: { flex: 1, justifyContent: "center", padding: 18, backgroundColor: "rgba(15, 23, 42, 0.5)" },
  pickerPanel: { maxHeight: "80%", padding: 16, borderRadius: 17, backgroundColor: theme.colors.white },
  modalHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  modalTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "800" },
  search: { minHeight: 42, paddingHorizontal: 11, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 9, color: theme.colors.text, marginBottom: 8, fontSize: 12 },
  buildingChoice: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  buildingChoiceName: { color: theme.colors.text, fontSize: 12, fontWeight: "700" },
  buildingChoiceSub: { marginTop: 3, color: theme.colors.secondaryText, fontSize: 10 },
  empty: { padding: 20, color: theme.colors.secondaryText, fontSize: 11, textAlign: "center" },
  confirmPanel: { padding: 18, borderRadius: 17, backgroundColor: theme.colors.white },
  confirmIcon: { width: 43, height: 43, alignItems: "center", justifyContent: "center", borderRadius: 13, backgroundColor: theme.colors.light, marginBottom: 12 },
  confirmText: { marginTop: 9, color: theme.colors.secondaryText, fontSize: 12, lineHeight: 18 },
  confirmActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 18 },
});
