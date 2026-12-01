import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AdminPage } from "../admin/AdminPage";
import { useAdminAccess } from "../admin/useAdminAccess";
import { getBuildings, type Building } from "../api/buildings";
import { updateAdminBuilding, type BuildingUpdate } from "../api/admin";
import { clearApiMemoryCache } from "../api/memoryCache";
import { ErrorBanner } from "../components/ErrorBanner";
import { theme } from "../theme";

type Draft = { name: string; category: string; description: string; latitude: string; longitude: string; mapX: string; mapY: string; accessible: boolean; accessibilityNotes: string; imageUrl: string };
const toDraft = (b: Building): Draft => ({ name: b.name, category: b.category ?? "", description: b.description ?? "", latitude: b.latitude?.toString() ?? "", longitude: b.longitude?.toString() ?? "", mapX: b.mapX?.toString() ?? "", mapY: b.mapY?.toString() ?? "", accessible: b.accessible, accessibilityNotes: b.accessibilityNotes ?? "", imageUrl: b.imageUrl ?? "" });
const optionalNumber = (raw: string, label: string, min: number, max: number): number | null => {
  if (!raw.trim()) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) throw new Error(`${label} must be between ${min} and ${max}.`);
  return value;
};

export default function AdminBuildingsScreen() {
  const access = useAdminAccess();
  const [items, setItems] = useState<Building[]>([]);
  const [selected, setSelected] = useState<Building | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    if (!access.token) return;
    setLoading(true); setError("");
    try { setItems(await getBuildings(access.token)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load buildings."); }
    finally { setLoading(false); }
  }, [access.token]);
  useEffect(() => { void load(); }, [load]);
  const filtered = useMemo(() => items.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase())), [items, query]);
  const setField = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((old) => old ? { ...old, [key]: value } : old);

  const save = async () => {
    if (!selected || !draft || !access.token) return;
    setSaving(true); setError(""); setNotice("");
    try {
      if (!draft.name.trim()) throw new Error("Building name is required.");
      const payload: BuildingUpdate = {
        name: draft.name.trim(), category: draft.category.trim() || null, description: draft.description.trim() || null,
        latitude: optionalNumber(draft.latitude, "Latitude", -90, 90), longitude: optionalNumber(draft.longitude, "Longitude", -180, 180),
        mapX: optionalNumber(draft.mapX, "Map X", 0, 100), mapY: optionalNumber(draft.mapY, "Map Y", 0, 100),
        accessible: draft.accessible, accessibilityNotes: draft.accessibilityNotes.trim() || null, imageUrl: draft.imageUrl.trim() || null,
      };
      const updated = await updateAdminBuilding(access.token, selected.id, payload);
      setItems((current) => current.map((item) => item.id === updated.id ? updated : item));
      clearApiMemoryCache(); setSelected(updated); setDraft(toDraft(updated)); setNotice(`${updated.name} saved.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save this building."); }
    finally { setSaving(false); }
  };

  return <AdminPage title="Buildings" subtitle="Update campus building details, accessible access notes, and map coordinates.">
    {selected && draft ? <View style={styles.formCard}>
      <TouchableOpacity style={styles.backList} onPress={() => { setSelected(null); setDraft(null); setError(""); setNotice(""); }}><Ionicons name="chevron-back" size={18} color={theme.colors.primary} /><Text style={styles.backText}>All buildings</Text></TouchableOpacity>
      <Text style={styles.formTitle}>{selected.name}</Text>
      <Field label="Building name" value={draft.name} onChangeText={(v) => setField("name", v)} />
      <Field label="Category" value={draft.category} onChangeText={(v) => setField("category", v)} placeholder="Academic, office…" />
      <Field label="Description" value={draft.description} onChangeText={(v) => setField("description", v)} multiline />
      <Text style={styles.groupTitle}>Coordinates</Text>
      <View style={styles.row}><Field label="Latitude" value={draft.latitude} onChangeText={(v) => setField("latitude", v)} keyboardType="decimal-pad" /><Field label="Longitude" value={draft.longitude} onChangeText={(v) => setField("longitude", v)} keyboardType="decimal-pad" /></View>
      <Text style={styles.helper}>GPS uses latitude −90…90 and longitude −180…180.</Text>
      <View style={styles.row}><Field label="Map X (%)" value={draft.mapX} onChangeText={(v) => setField("mapX", v)} keyboardType="decimal-pad" /><Field label="Map Y (%)" value={draft.mapY} onChangeText={(v) => setField("mapY", v)} keyboardType="decimal-pad" /></View>
      <Text style={styles.helper}>Map positions use 0…100 percent of the campus map.</Text>
      <View style={styles.switchRow}><View style={{ flex: 1 }}><Text style={styles.label}>Accessible location</Text><Text style={styles.helper}>Show as accessible in search and directions.</Text></View><Switch value={draft.accessible} onValueChange={(v) => setField("accessible", v)} trackColor={{ true: theme.colors.primary }} /></View>
      <Field label="Accessibility notes" value={draft.accessibilityNotes} onChangeText={(v) => setField("accessibilityNotes", v)} multiline />
      <Field label="Image URL" value={draft.imageUrl} onChangeText={(v) => setField("imageUrl", v)} autoCapitalize="none" />
      {!!error && <ErrorBanner message={error} onRetry={() => setError("")} />}{!!notice && <Text style={styles.success}>{notice}</Text>}
      <TouchableOpacity disabled={saving} style={[styles.save, saving && { opacity: 0.65 }]} onPress={() => void save()}>{saving ? <ActivityIndicator color={theme.colors.white} /> : <Ionicons name="save-outline" size={18} color={theme.colors.white} />}<Text style={styles.saveText}>{saving ? "Saving…" : "Save changes"}</Text></TouchableOpacity>
    </View> : <>
      <TextInput value={query} onChangeText={setQuery} placeholder="Search buildings" placeholderTextColor={theme.colors.secondaryText} style={styles.search} />
      {loading ? <ActivityIndicator style={{ margin: 28 }} color={theme.colors.primary} /> : error ? <ErrorBanner message={error} onRetry={() => void load()} /> : <View style={styles.listCard}>
        {filtered.map((building, index) => <TouchableOpacity key={building.id} style={[styles.buildingRow, index < filtered.length - 1 && styles.rowBorder]} onPress={() => { setSelected(building); setDraft(toDraft(building)); setError(""); setNotice(""); }}>
          <View style={styles.buildingIcon}><Ionicons name="business-outline" size={19} color={theme.colors.primary} /></View><View style={{ flex: 1 }}><Text style={styles.buildingName}>{building.name}</Text><Text style={styles.buildingDetail}>{building.latitude != null && building.longitude != null ? "GPS set" : "GPS missing"} · {building.mapX != null && building.mapY != null ? "map position set" : "map position missing"}</Text></View><Ionicons name="chevron-forward" size={18} color={theme.colors.secondaryText} />
        </TouchableOpacity>)}
        {filtered.length === 0 && <Text style={styles.empty}>No buildings match your search.</Text>}
      </View>}
    </>}
  </AdminPage>;
}

function Field(props: { label: string; value: string; onChangeText: (value: string) => void; multiline?: boolean; keyboardType?: "default" | "decimal-pad"; placeholder?: string; autoCapitalize?: "none" | "sentences" }) {
  return <View style={styles.field}><Text style={styles.label}>{props.label}</Text><TextInput value={props.value} onChangeText={props.onChangeText} multiline={props.multiline} keyboardType={props.keyboardType} placeholder={props.placeholder} placeholderTextColor={theme.colors.secondaryText} autoCapitalize={props.autoCapitalize} style={[styles.input, props.multiline && styles.multiline]} /></View>;
}

const styles = StyleSheet.create({
  search: { height: 46, borderRadius: 11, paddingHorizontal: 13, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.white, color: theme.colors.text, marginBottom: 12 },
  listCard: { borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.white, paddingHorizontal: 13 }, buildingRow: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 10 }, rowBorder: { borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  buildingIcon: { width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.light }, buildingName: { color: theme.colors.text, fontSize: 13, fontWeight: "800" }, buildingDetail: { color: theme.colors.secondaryText, fontSize: 10, marginTop: 4 }, empty: { textAlign: "center", padding: 24, color: theme.colors.secondaryText },
  formCard: { padding: 15, borderRadius: 14, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.white }, backList: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", paddingVertical: 4 }, backText: { color: theme.colors.primary, fontWeight: "700", fontSize: 12 }, formTitle: { color: theme.colors.text, fontSize: 18, fontWeight: "800", marginTop: 10, marginBottom: 8 }, groupTitle: { color: theme.colors.text, fontSize: 13, fontWeight: "800", marginTop: 8 },
  row: { flexDirection: "row", gap: 10 }, field: { flex: 1, marginTop: 10 }, label: { color: theme.colors.text, fontSize: 11, fontWeight: "700", marginBottom: 5 }, input: { minHeight: 42, borderRadius: 9, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 10, color: theme.colors.text, backgroundColor: theme.colors.white, fontSize: 12 }, multiline: { minHeight: 76, textAlignVertical: "top", paddingTop: 10 }, helper: { color: theme.colors.secondaryText, fontSize: 10, marginTop: 5 }, switchRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, marginTop: 7, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  save: { minHeight: 46, borderRadius: 10, marginTop: 15, backgroundColor: theme.colors.primary, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }, saveText: { color: theme.colors.white, fontWeight: "800" }, success: { marginTop: 10, color: theme.colors.success, fontWeight: "700", fontSize: 12 },
});
