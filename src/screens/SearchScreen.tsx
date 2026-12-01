import { theme } from "../theme";
import { SafeBottomBar } from "../components/SafeBottomBar";
import { EmptyState } from "../components/EmptyState";
import { ErrorBanner } from "../components/ErrorBanner";
import { LoadingState } from "../components/LoadingState";
import { PlaceSuggestions, PlaceSuggestion } from "../components/PlaceSuggestions";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Building, getBuildings } from "../api/buildings";
import { addRecentSearch, getRecentSearches, RecentSearch } from "../api/studentFeatures";
import { Facility, getFacilities } from "../api/facilities";
import { getToken } from "../utils/authStorage";
import { useAccessibilityPreferences } from "../utils/useAccessibilityPreferences";

type Result = PlaceSuggestion & { description: string; meta: string; accessible: boolean; accessibilityNotes: string | null };
const categories = ["All", "Buildings", "Offices", "Laboratories", "Facilities"];
const toFacilityResult = (f: Facility): Result => ({ id: f.id, type: "facility", name: f.name, description: f.description || f.category, meta: f.locationNote || f.category, category: f.category, buildingId: f.buildingId, accessible: f.accessible, accessibilityNotes: f.accessibilityNotes });
const toBuildingResult = (b: Building): Result => ({ id: b.id, type: "building", name: b.name, description: b.description || "Campus building", meta: b.category || "Building", category: b.category || "Building", accessible: b.accessible, accessibilityNotes: b.accessibilityNotes });

export default function SearchScreen() {
  const router = useRouter();
  const { preferences } = useAccessibilityPreferences();
  const prioritizeAccessible = preferences.preferAccessiblePathways || preferences.preferRamps || preferences.accessibleEntrances;
  const showAdminNotes = preferences.preferRamps;
  const params = useLocalSearchParams<{ q?: string }>();
  const initialQuery = typeof params.q === "string" ? params.q : "";
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchHint, setSearchHint] = useState("");
  const [filter, setFilter] = useState("All");
  const [buildings, setBuildings] = useState<Result[]>([]);
  const [facilities, setFacilities] = useState<Result[]>([]);
  const [recent, setRecent] = useState<RecentSearch[]>([]);
  const [recentLoading, setRecentLoading] = useState(true);
  const [recentError, setRecentError] = useState("");
  const [recentRetry, setRecentRetry] = useState(0);
  const [buildingsLoading, setBuildingsLoading] = useState(true);
  const [facilitiesLoading, setFacilitiesLoading] = useState(true);
  const [buildingError, setBuildingError] = useState("");
  const [facilityError, setFacilityError] = useState("");
  const [buildingRetry, setBuildingRetry] = useState(0);
  const [facilityRetry, setFacilityRetry] = useState(0);
  const [openingId, setOpeningId] = useState("");
  const [savingQuery, setSavingQuery] = useState(false);
  const [actionError, setActionError] = useState("");
  const lastSavedQuery = useRef("");

  useEffect(() => {
    const controller = new AbortController(); let active = true;
    setBuildingsLoading(true); setBuildingError("");
    void (async () => {
      try {
        const token = await getToken(); if (!active) return;
        if (!token) throw new Error("Please sign in to search campus locations.");
        const items = await getBuildings(token);
        if (active) setBuildings(items.map(toBuildingResult));
      } catch (e) { if (active) setBuildingError(e instanceof Error ? e.message : "Could not load campus buildings."); }
      finally { if (active) setBuildingsLoading(false); }
    })();
    return () => { active = false; controller.abort(); };
  }, [buildingRetry]);

  useEffect(() => {
    const controller = new AbortController(); let active = true;
    setFacilitiesLoading(true); setFacilityError("");
    void (async () => {
      try {
        const token = await getToken();
        if (!active) return;
        if (!token) throw new Error("Please sign in to search campus locations.");
        const items = await getFacilities(token, controller.signal);
        if (active) setFacilities(items.map(toFacilityResult));
      } catch (e) { if (active) setFacilityError(e instanceof Error ? e.message : "Could not load campus facilities."); }
      finally { if (active) setFacilitiesLoading(false); }
    })();
    return () => { active = false; controller.abort(); };
  }, [facilityRetry]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true; setRecentLoading(true); setRecentError("");
    void (async () => { try { const token = await getToken(); if (!token) throw new Error("Please sign in to view recent searches."); const list = await getRecentSearches(token); if (active) setRecent(list); } catch (e) { if (active) setRecentError(e instanceof Error ? e.message : "Could not load recent searches."); } finally { if (active) setRecentLoading(false); } })();
    return () => { active = false; };
  }, [recentRetry]);

  const visible = useMemo(() => {
    const normalized = submittedQuery.trim().toLowerCase();
    return [...buildings, ...facilities].filter((item) => {
      const matchesText = !normalized || `${item.name} ${item.description} ${item.meta}`.toLowerCase().includes(normalized);
      const category = filter === "Offices" ? "office" : filter === "Laboratories" ? "laboratory" : filter === "Facilities" ? "facility" : "";
      const matchesFilter = filter === "All" || (filter === "Buildings" ? item.type === "building" : item.type === "facility" && item.category?.toLowerCase() === category);
      return matchesText && matchesFilter;
    }).sort((a, b) => prioritizeAccessible ? Number(b.accessible) - Number(a.accessible) : 0);
  }, [buildings, facilities, filter, submittedQuery, prioritizeAccessible]);

  const openResult = async (item: Result) => {
    const key = `${item.type}-${item.id}`; setOpeningId(key);
    try {
      const token = await getToken();
      if (token) await addRecentSearch(token, item.name, item.type, item.id);
    } catch { /* Opening a result still works if recent-search recording fails. */ }
    finally { setOpeningId(""); }
    router.push({ pathname: "/facility/[id]", params: { id: String(item.id), type: item.type } } as never);
  };
  const saveQuery = async () => {
    const text = query.trim(); if (!text || text === lastSavedQuery.current || savingQuery) return;
    setSavingQuery(true); setActionError("");
    try { const token = await getToken(); if (!token) throw new Error("Please sign in again."); await addRecentSearch(token, text); lastSavedQuery.current = text; }
    catch (e) { setActionError(e instanceof Error ? e.message : "Could not save this search."); }
    finally { setSavingQuery(false); }
  };
  const retry = () => { if (actionError) void saveQuery(); if (buildingError) setBuildingRetry((v) => v + 1); if (facilityError) setFacilityRetry((v) => v + 1); if (recentError) setRecentRetry((v) => v + 1); };
  const submitSearch = () => {
    const text = query.trim();
    if (!text) { setSearchHint("Type a building or facility to search."); setSearchFocused(true); return; }
    setSearchHint(""); setSubmittedQuery(text); setSearchFocused(false); void saveQuery();
  };
  const openRecent = (item: RecentSearch) => {
    if (item.targetId && item.targetType) router.push({ pathname: "/facility/[id]", params: { id: String(item.targetId), type: item.targetType } } as never);
    else { setQuery(item.queryText); setSubmittedQuery(item.queryText); setSearchFocused(false); }
  };
  const suggestionItems: PlaceSuggestion[] = [...buildings, ...facilities.map((item) => ({ ...item, buildingName: buildings.find((building) => building.id === item.buildingId)?.name ?? null }))];
  const loading = buildingsLoading || facilitiesLoading;
  const error = buildingError || facilityError || recentError || actionError;

  return <View style={styles.screen}>
    <View style={styles.header}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.icon}><Ionicons name="chevron-back" size={25} color={theme.colors.text} /></TouchableOpacity>
      <View><Text style={styles.eyebrow}>CAMPUS DIRECTORY</Text><Text style={styles.title}>Find a place</Text></View>
      <View style={styles.icon}><Ionicons name="navigate-outline" size={21} color={theme.colors.primary} /></View>
    </View>
    <View style={styles.searchBox}><Ionicons name="search" size={20} color={theme.colors.secondaryText} /><TextInput value={query} onChangeText={(value) => { setQuery(value); setSearchHint(""); }} onFocus={() => setSearchFocused(true)} onSubmitEditing={submitSearch} placeholder="Search buildings and facilities" placeholderTextColor={theme.colors.secondaryText} style={styles.input} returnKeyType="search" clearButtonMode="while-editing" editable={!savingQuery} /><TouchableOpacity accessibilityRole="button" accessibilityLabel="Search" activeOpacity={0.7} disabled={savingQuery} onPress={submitSearch} style={styles.searchButton}>{savingQuery ? <ActivityIndicator color={theme.colors.primary}/> : <Ionicons name="arrow-forward" size={20} color={theme.colors.primary}/>}</TouchableOpacity></View>{!!searchHint && <Text style={styles.searchHint}>{searchHint}</Text>}<PlaceSuggestions items={suggestionItems} recent={recent} query={debouncedQuery} focused={searchFocused} busyKey={openingId} loading={buildingsLoading || facilitiesLoading} recentLoading={recentLoading} onSelectPlace={(place) => { const found = [...buildings, ...facilities].find((item) => item.type === place.type && item.id === place.id); if (found) void openResult(found); }} onSelectRecent={openRecent} />
    {!searchFocused && <>
      <ScrollView horizontal style={styles.filtersScroll} contentContainerStyle={styles.filters} showsHorizontalScrollIndicator={false}>{categories.map((name) => <TouchableOpacity key={name} onPress={() => setFilter(name)} style={[styles.chip, filter === name && styles.chipOn]}><Text style={[styles.chipText, filter === name && styles.chipTextOn]}>{name}</Text></TouchableOpacity>)}</ScrollView>
      <View style={styles.resultsHeader}><Text style={styles.sectionTitle}>{submittedQuery ? "Search results" : "Campus locations"}</Text><Text style={styles.count}>{visible.length}</Text></View>
    </>}
    <View style={styles.resultsContent}>
      {searchFocused ? null : loading ? <LoadingState message="Loading campus places..." style={styles.loading} /> : error ? <ErrorBanner message={error} onRetry={retry} /> : <FlatList
        data={visible} keyExtractor={(item) => `${item.type}-${item.id}`} contentContainerStyle={styles.list}
        ListEmptyComponent={<EmptyState icon="search-outline" title="No places found" message="Try another name or category." />}
        renderItem={({ item }) => {
          const busy = openingId === `${item.type}-${item.id}`;
          return <TouchableOpacity disabled={!!openingId} style={styles.card} onPress={() => void openResult(item)}>
            <View style={styles.cardIcon}><Ionicons name={item.type === "building" ? "business-outline" : "grid-outline"} size={22} color={theme.colors.primary} /></View>
            <View style={styles.cardBody}><Text style={styles.cardTitle}>{item.name}</Text><Text style={styles.desc} numberOfLines={2}>{item.description}</Text>{prioritizeAccessible && <Text style={{fontSize:10,fontWeight:"700",color:item.accessible?theme.colors.success:theme.colors.warning}}>{item.accessible?"Accessible":"Not marked accessible"}</Text>}{showAdminNotes && <Text style={styles.accessibilityNote} numberOfLines={2}>Admin note: {item.accessibilityNotes?.trim() || "No accessibility note has been added by the admin."}</Text>}<Text style={styles.meta}><Ionicons name="location-outline" size={13} color={theme.colors.secondaryText} />  {item.meta}</Text></View>
            {busy ? <ActivityIndicator color={theme.colors.primary} /> : <Ionicons name="chevron-forward" size={18} color={theme.colors.secondaryText} />}
          </TouchableOpacity>;
        }}
      />}
    </View>
    <SafeBottomBar style={styles.bottom}><TouchableOpacity onPress={() => router.replace("/home" as never)}><Ionicons name="home-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.navLabel}>Home</Text></TouchableOpacity><TouchableOpacity onPress={() => router.push("/map" as never)}><Ionicons name="map-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.navLabel}>Map</Text></TouchableOpacity><View><Ionicons name="search" size={21} color={theme.colors.primary} /><Text style={[styles.navLabel, { color: theme.colors.primary }]}>Search</Text></View><TouchableOpacity onPress={() => router.push("/profile" as never)}><Ionicons name="person-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.navLabel}>Profile</Text></TouchableOpacity></SafeBottomBar>
  </View>;
}

const styles = StyleSheet.create({
 screen:{flex:1,backgroundColor:theme.colors.background,paddingTop:54},header:{paddingHorizontal:20,flexDirection:"row",alignItems:"center",gap:14,marginBottom:20},icon:{width:44,height:44,alignItems:"center",justifyContent:"center"},eyebrow:{fontSize:10,fontWeight:"800",letterSpacing:1.2,color:theme.colors.secondaryText},title:{fontSize:25,fontWeight:"800",color:theme.colors.text,marginTop:2},searchBox:{height:52,marginHorizontal:20,borderRadius:15,backgroundColor:theme.colors.white,borderWidth:1,borderColor:theme.colors.border,flexDirection:"row",alignItems:"center",paddingHorizontal:15,gap:10},input:{flex:1,color:theme.colors.text,fontSize:15},searchButton:{width:44,height:44,alignItems:"center",justifyContent:"center"},searchHint:{color:theme.colors.secondaryText,fontSize:11,marginHorizontal:22,marginTop:5},filtersScroll:{flexGrow:0,flexShrink:0,height:56},filters:{height:56,paddingHorizontal:20,gap:8,alignItems:"center"},chip:{height:44,paddingHorizontal:14,borderRadius:22,backgroundColor:theme.colors.light,alignItems:"center",justifyContent:"center"},chipOn:{backgroundColor:theme.colors.primary},chipText:{fontSize:12,fontWeight:"700",color:theme.colors.secondaryText},chipTextOn:{color:theme.colors.white},resultsHeader:{paddingHorizontal:22,paddingBottom:9,flexDirection:"row",alignItems:"center",gap:8},resultsContent:{flex:1,minHeight:0},resultsList:{flex:1},loading:{flex:1},sectionTitle:{fontSize:16,fontWeight:"800",color:theme.colors.text},count:{backgroundColor:theme.colors.light,color:theme.colors.secondaryText,fontSize:11,fontWeight:"700",overflow:"hidden",paddingHorizontal:7,paddingVertical:3,borderRadius:9},list:{paddingHorizontal:18,paddingBottom:20},card:{backgroundColor:theme.colors.white,borderRadius:17,borderWidth:1,borderColor:theme.colors.border,padding:14,marginBottom:10,flexDirection:"row",alignItems:"center",gap:12},cardIcon:{width:44,height:44,borderRadius:13,backgroundColor:theme.colors.light,alignItems:"center",justifyContent:"center"},cardBody:{flex:1},cardTitle:{fontSize:15,fontWeight:"800",color:theme.colors.text,marginBottom:3},desc:{fontSize:12,color:theme.colors.secondaryText,lineHeight:17},accessibilityNote:{fontSize:10,color:theme.colors.secondaryText,lineHeight:15,marginTop:5},meta:{fontSize:11,color:theme.colors.secondaryText,marginTop:7},bottom:{height:68,backgroundColor:theme.colors.white,borderTopWidth:1,borderColor:theme.colors.border,flexDirection:"row",alignItems:"center",justifyContent:"space-around"},navLabel:{fontSize:10,color:theme.colors.secondaryText,marginTop:3,textAlign:"center"}
});















