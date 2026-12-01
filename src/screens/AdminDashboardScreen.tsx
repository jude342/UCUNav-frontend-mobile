import { useCallback, useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { getBuildings } from "../api/buildings";
import { getMapCalibration } from "../api/mapCalibration";
import { ErrorBanner } from "../components/ErrorBanner";
import { AdminPage } from "../admin/AdminPage";
import { useAdminAccess } from "../admin/useAdminAccess";
import { theme } from "../theme";

type Summary = { buildings: number; gps: number; map: number; calibration: boolean };

export default function AdminDashboardScreen() {
  const router = useRouter();
  const access = useAdminAccess();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!access.token) return;
    setLoading(true); setError("");
    try {
      const [buildings, calibration] = await Promise.all([
        getBuildings(access.token),
        getMapCalibration(access.token).catch(() => null),
      ]);
      setSummary({ buildings: buildings.length, gps: buildings.filter((b) => b.latitude != null && b.longitude != null).length, map: buildings.filter((b) => b.mapX != null && b.mapY != null).length, calibration: !!calibration });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load the campus summary."); }
    finally { setLoading(false); }
  }, [access.token]);
  useEffect(() => { void load(); }, [load]);

  return <AdminPage title={`Welcome${access.profile?.fullName ? `, ${access.profile.fullName.split(" ")[0]}` : ""}`} subtitle="Manage campus location data and map setup." backTo="/profile">
    {loading ? <ActivityIndicator style={{ marginVertical: 30 }} color={theme.colors.primary} /> : error ? <ErrorBanner message={error} onRetry={() => void load()} /> : <View style={styles.stats}>
      <Stat label="Buildings" value={summary?.buildings ?? 0} icon="business-outline" />
      <Stat label="GPS tagged" value={`${summary?.gps ?? 0}/${summary?.buildings ?? 0}`} icon="locate-outline" />
      <Stat label="Map positions" value={`${summary?.map ?? 0}/${summary?.buildings ?? 0}`} icon="map-outline" />
    </View>}
    <Text style={styles.section}>Administration</Text>
    <Action title="Buildings" detail="Edit names, descriptions, access details and coordinates" icon="business-outline" onPress={() => router.push("/admin/buildings")} />
    <Action title="Map calibration" detail={summary?.calibration ? "Review reference points and capture GPS coordinates" : "Set up the three map reference points"} icon="navigate-outline" onPress={() => router.push("/admin/calibration")} />
    <View style={styles.note}><Ionicons name="information-circle-outline" size={18} color={theme.colors.primary} /><Text style={styles.noteText}>Changes save to the campus API immediately. Your account must have the administrator role.</Text></View>
  </AdminPage>;
}

function Stat({ label, value, icon }: { label: string; value: string | number; icon: React.ComponentProps<typeof Ionicons>["name"] }) {
  return <View style={styles.stat}><Ionicons name={icon} size={18} color={theme.colors.primary} /><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}
function Action({ title, detail, icon, onPress }: { title: string; detail: string; icon: React.ComponentProps<typeof Ionicons>["name"]; onPress: () => void }) {
  return <TouchableOpacity accessibilityRole="button" onPress={onPress} style={styles.action}><View style={styles.actionIcon}><Ionicons name={icon} size={21} color={theme.colors.primary} /></View><View style={{ flex: 1 }}><Text style={styles.actionTitle}>{title}</Text><Text style={styles.actionDetail}>{detail}</Text></View><Ionicons name="chevron-forward" size={19} color={theme.colors.secondaryText} /></TouchableOpacity>;
}

const styles = StyleSheet.create({
  stats: { flexDirection: "row", gap: 10 }, stat: { flex: 1, minHeight: 92, padding: 12, justifyContent: "center", borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.white },
  statValue: { color: theme.colors.text, fontSize: 19, fontWeight: "800", marginTop: 6 }, statLabel: { color: theme.colors.secondaryText, fontSize: 10, marginTop: 2 },
  section: { color: theme.colors.text, fontSize: 16, fontWeight: "800", marginTop: 26, marginBottom: 10 },
  action: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.white, marginBottom: 10 },
  actionIcon: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.light }, actionTitle: { color: theme.colors.text, fontSize: 14, fontWeight: "800" }, actionDetail: { color: theme.colors.secondaryText, fontSize: 11, lineHeight: 16, marginTop: 3 },
  note: { flexDirection: "row", gap: 8, padding: 12, borderRadius: 12, backgroundColor: theme.colors.light, marginTop: 8 }, noteText: { flex: 1, color: theme.colors.dark, fontSize: 11, lineHeight: 16 },
});
