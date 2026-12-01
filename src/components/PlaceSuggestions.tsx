import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { RecentSearch } from "../api/studentFeatures";
import { theme } from "../theme";
import { EmptyState } from "./EmptyState";
import { LoadingState } from "./LoadingState";

export type PlaceSuggestion = {
  id: number;
  type: "building" | "facility";
  name: string;
  category?: string | null;
  buildingName?: string | null;
  buildingId?: number | null;
};

type Props = {
  items: PlaceSuggestion[];
  recent: RecentSearch[];
  query: string;
  focused: boolean;
  busyKey?: string;
  loading?: boolean;
  recentLoading?: boolean;
  onSelectPlace: (item: PlaceSuggestion) => void;
  onSelectRecent: (item: RecentSearch) => void;
};

export function PlaceSuggestions({ items, recent, query, focused, busyKey, loading = false, recentLoading = false, onSelectPlace, onSelectRecent }: Props) {
  if (!focused) return null;
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) {
    return <View style={styles.panel}>
      <Text style={styles.heading}>Recent searches</Text>
      {recentLoading ? <LoadingState message="Loading recent searches..." /> : recent.length ? recent.slice(0, 5).map((item) => <TouchableOpacity key={`recent-${item.id}`} style={styles.row} onPress={() => onSelectRecent(item)} activeOpacity={0.7}>
        <View style={styles.icon}><Ionicons name="time-outline" size={17} color={theme.colors.primary} /></View>
        <View style={styles.copy}><Text style={styles.name} numberOfLines={1}>{item.queryText}</Text><Text style={styles.meta}>{item.targetType ? `${item.targetType} - recent place` : "Recent search"}</Text></View>
        <Ionicons name="arrow-up-outline" size={16} color={theme.colors.secondaryText} />
      </TouchableOpacity>) : <EmptyState icon="time-outline" title="No recent searches" message="Your searches will appear here." />}
    </View>;
  }
  const matches = items.filter((item) => item.name.toLocaleLowerCase().startsWith(normalized)).slice(0, 6);
  return <View style={styles.panel}>
    <Text style={styles.heading}>Suggestions</Text>
    {loading ? <LoadingState message="Finding places..." /> : matches.length ? matches.map((item) => {
      const key = `${item.type}-${item.id}`;
      const subtitle = item.type === "facility"
        ? [item.category || "Facility", item.buildingName].filter(Boolean).join(" - ")
        : item.category && item.category.toLowerCase() !== "building" ? `Building - ${item.category}` : "Building";
      return <TouchableOpacity key={key} style={styles.row} onPress={() => onSelectPlace(item)} disabled={!!busyKey} activeOpacity={0.7}>
        <View style={styles.icon}><Ionicons name={item.type === "building" ? "business-outline" : "grid-outline"} size={17} color={theme.colors.primary} /></View>
        <View style={styles.copy}><Text style={styles.name} numberOfLines={1}>{item.name}</Text><Text style={styles.meta} numberOfLines={1}>{subtitle}</Text></View>
        {busyKey === key ? <ActivityIndicator color={theme.colors.primary} /> : <Ionicons name="chevron-forward" size={16} color={theme.colors.secondaryText} />}
      </TouchableOpacity>;
    }) : <EmptyState icon="search-outline" title="No matching places" message="Try another name." />}
  </View>;
}

const styles = StyleSheet.create({
  panel: { marginTop: 8, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.white, padding: 8, maxHeight: 350, overflow: "hidden" },
  heading: { color: theme.colors.secondaryText, fontSize: 11, fontWeight: "700", paddingHorizontal: 8, paddingTop: 5, paddingBottom: 3 },
  row: { minHeight: 50, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 7, borderRadius: 8 },
  icon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.light },
  copy: { flex: 1, minWidth: 0 },
  name: { color: theme.colors.text, fontSize: 13, fontWeight: "700" },
  meta: { color: theme.colors.secondaryText, fontSize: 10, marginTop: 2 },
});




