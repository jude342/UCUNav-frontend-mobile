import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AdminPage } from "../admin/AdminPage";
import { useAdminAccess } from "../admin/useAdminAccess";
import { getMapCalibration, type MapCalibration } from "../api/mapCalibration";
import { updateAdminMapCalibration } from "../api/admin";
import { clearApiMemoryCache } from "../api/memoryCache";
import { CalibrationCapture } from "../admin/components/CalibrationCapture";
import { ErrorBanner } from "../components/ErrorBanner";
import { theme } from "../theme";

type CalibrationField = "ref1Lat" | "ref1Lon" | "ref1MapX" | "ref1MapY" | "ref2Lat" | "ref2Lon" | "ref2MapX" | "ref2MapY" | "ref3Lat" | "ref3Lon" | "ref3MapX" | "ref3MapY";
type CalibrationDraft = { id: number; updatedAt: string | null } & Record<CalibrationField, string>;

const FIELDS: { key: CalibrationField; label: string; range: string }[] = [
  { key: "ref1Lat", label: "Reference 1 latitude", range: "−90 to 90" }, { key: "ref1Lon", label: "Reference 1 longitude", range: "−180 to 180" },
  { key: "ref1MapX", label: "Reference 1 map X (%)", range: "0 to 100" }, { key: "ref1MapY", label: "Reference 1 map Y (%)", range: "0 to 100" },
  { key: "ref2Lat", label: "Reference 2 latitude", range: "−90 to 90" }, { key: "ref2Lon", label: "Reference 2 longitude", range: "−180 to 180" },
  { key: "ref2MapX", label: "Reference 2 map X (%)", range: "0 to 100" }, { key: "ref2MapY", label: "Reference 2 map Y (%)", range: "0 to 100" },
  { key: "ref3Lat", label: "Reference 3 latitude", range: "−90 to 90" }, { key: "ref3Lon", label: "Reference 3 longitude", range: "−180 to 180" },
  { key: "ref3MapX", label: "Reference 3 map X (%)", range: "0 to 100" }, { key: "ref3MapY", label: "Reference 3 map Y (%)", range: "0 to 100" },
];
const toDraft = (value: MapCalibration): CalibrationDraft => ({
  id: value.id, updatedAt: value.updatedAt,
  ref1Lat: String(value.ref1Lat), ref1Lon: String(value.ref1Lon), ref1MapX: String(value.ref1MapX), ref1MapY: String(value.ref1MapY),
  ref2Lat: String(value.ref2Lat), ref2Lon: String(value.ref2Lon), ref2MapX: String(value.ref2MapX), ref2MapY: String(value.ref2MapY),
  ref3Lat: String(value.ref3Lat), ref3Lon: String(value.ref3Lon), ref3MapX: String(value.ref3MapX), ref3MapY: String(value.ref3MapY),
});
const emptyCalibration = (): CalibrationDraft => ({ id: 0, updatedAt: null, ref1Lat: "", ref1Lon: "", ref1MapX: "", ref1MapY: "", ref2Lat: "", ref2Lon: "", ref2MapX: "", ref2MapY: "", ref3Lat: "", ref3Lon: "", ref3MapX: "", ref3MapY: "" });

export default function AdminCalibrationScreen() {
  const access = useAdminAccess();
  const [value, setValue] = useState<CalibrationDraft | null>(null);
  const [initiallyMissing, setInitiallyMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    if (!access.token) return;
    setLoading(true); setError("");
    try { setValue(toDraft(await getMapCalibration(access.token))); setInitiallyMissing(false); }
    catch (reason) {
      if ((reason as { status?: number })?.status === 404) { setValue(emptyCalibration()); setInitiallyMissing(true); }
      else setError(reason instanceof Error ? reason.message : "Could not load map calibration.");
    } finally { setLoading(false); }
  }, [access.token]);
  useEffect(() => { void load(); }, [load]);

  const change = (key: CalibrationField, raw: string) => setValue((current) => current ? { ...current, [key]: raw } : current);
  const save = async () => {
    if (!access.token || !value) return;
    setError(""); setNotice(""); setSaving(true);
    try {
      const coordinates = {} as Record<CalibrationField, number>;
      for (const field of FIELDS) {
        const raw = value[field.key].trim();
        const parsed = Number(raw);
        const min = field.key.endsWith("Lat") ? -90 : field.key.endsWith("Lon") ? -180 : 0;
        const max = field.key.endsWith("Lat") ? 90 : field.key.endsWith("Lon") ? 180 : 100;
        if (!raw || !Number.isFinite(parsed) || parsed < min || parsed > max) throw new Error(`${field.label} must be between ${min} and ${max}.`);
        coordinates[field.key] = parsed;
      }
      const numeric: MapCalibration = { id: value.id, updatedAt: value.updatedAt, ...coordinates };
      const saved = await updateAdminMapCalibration(access.token, numeric);
      setValue(toDraft(saved)); setInitiallyMissing(false); clearApiMemoryCache(); setNotice("Map calibration saved.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save map calibration."); }
    finally { setSaving(false); }
  };

  return <AdminPage title="Map calibration" subtitle="Set three GPS and campus-map reference points so live locations align with the campus map.">
    <View style={styles.card}>
      <View style={styles.cardTitleRow}><View style={styles.icon}><Ionicons name="navigate-outline" size={20} color={theme.colors.primary} /></View><View style={{ flex: 1 }}><Text style={styles.cardTitle}>Reference points</Text><Text style={styles.cardSub}>Each point needs GPS latitude/longitude and map X/Y percentages.</Text></View></View>
      {loading ? <ActivityIndicator style={{ margin: 22 }} color={theme.colors.primary} /> : error && !value ? <ErrorBanner message={error} onRetry={() => void load()} /> : value && <>
        {initiallyMissing && <Text style={styles.notice}>No saved calibration was found. Enter all three reference points to initialize it.</Text>}
        {FIELDS.map((field, index) => <View key={field.key} style={[styles.field, index % 4 === 0 && styles.refStart]}><Text style={styles.label}>{field.label}</Text><TextInput value={String(value[field.key])} onChangeText={(raw) => change(field.key, raw)} keyboardType="decimal-pad" placeholder={field.range} placeholderTextColor={theme.colors.secondaryText} style={styles.input} /></View>)}
        {!!error && <ErrorBanner message={error} onRetry={() => setError("")} />}{!!notice && <Text style={styles.success}>{notice}</Text>}
        <TouchableOpacity disabled={saving} style={[styles.save, saving && { opacity: 0.6 }]} onPress={() => void save()}>{saving ? <ActivityIndicator color={theme.colors.white} /> : <Ionicons name="save-outline" size={18} color={theme.colors.white} />}<Text style={styles.saveText}>{saving ? "Saving…" : "Save calibration"}</Text></TouchableOpacity>
      </>}
    </View>
    <CalibrationCapture />
  </AdminPage>;
}

const styles = StyleSheet.create({
  card: { padding: 15, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.white }, cardTitleRow: { flexDirection: "row", gap: 10, alignItems: "center", marginBottom: 10 }, icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: theme.colors.light, alignItems: "center", justifyContent: "center" }, cardTitle: { color: theme.colors.text, fontSize: 14, fontWeight: "800" }, cardSub: { color: theme.colors.secondaryText, fontSize: 10, lineHeight: 15, marginTop: 3 },
  notice: { color: "#92400E", backgroundColor: "#FFFBEB", borderRadius: 9, padding: 10, fontSize: 11, lineHeight: 16, marginBottom: 7 }, refStart: { marginTop: 9 }, field: { marginTop: 7 }, label: { color: theme.colors.text, fontSize: 11, fontWeight: "700", marginBottom: 5 }, input: { minHeight: 42, borderRadius: 9, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 10, color: theme.colors.text, fontSize: 12 },
  save: { minHeight: 46, borderRadius: 10, marginTop: 14, backgroundColor: theme.colors.primary, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }, saveText: { color: theme.colors.white, fontWeight: "800" }, success: { marginTop: 9, color: theme.colors.success, fontSize: 12, fontWeight: "700" },
});
