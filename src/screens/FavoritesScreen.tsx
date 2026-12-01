import { theme } from "../theme";
import { SafeBottomBar } from "../components/SafeBottomBar";
import { EmptyState } from "../components/EmptyState";
import { ErrorBanner } from "../components/ErrorBanner";
import { LoadingState } from "../components/LoadingState";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Building, getBuildings } from "../api/buildings";
import { Favorite, getFavorites, removeFavorite } from "../api/studentFeatures";
import { Facility, getFacilities } from "../api/facilities";
import { getToken } from "../utils/authStorage";
import { useAccessibilityPreferences } from "../utils/useAccessibilityPreferences";

type Item = Favorite & { name: string; detail: string; accessible: boolean; accessibilityNotes?: string | null };
const tabs = ["All", "Buildings", "Facilities", "Pathways"];

export default function FavoritesScreen() {
  const router = useRouter(); const { preferences } = useAccessibilityPreferences(); const prioritizeAccessible = preferences.preferAccessiblePathways || preferences.preferRamps || preferences.accessibleEntrances; const [items, setItems] = useState<Item[]>([]); const [tab, setTab] = useState("All"); const [loading, setLoading] = useState(true); const [message, setMessage] = useState(""); const [removingId, setRemovingId] = useState<number | null>(null); const [failedRemoval, setFailedRemoval] = useState<Item | null>(null);
  const load = useCallback(async () => {
    setLoading(true); setMessage("");
    try {
      const token = await getToken(); if (!token) throw new Error("Please sign in to view your favorites.");
      const [favorites, buildings, facilities] = await Promise.all([getFavorites(token), getBuildings(token), getFacilities(token)]);
      const bMap = new Map<number, Building>(buildings.map((x) => [x.id, x])); const fMap = new Map<number, Facility>(facilities.map((x) => [x.id, x]));
      setItems(favorites.flatMap((f): Item[] => {
        if (f.targetType === "building") { const b = bMap.get(f.targetId); return b ? [{ ...f, name: b.name, detail: b.category || "Campus building", accessible: b.accessible, accessibilityNotes: b.accessibilityNotes }] : []; }
        if (f.targetType === "facility") { const x = fMap.get(f.targetId); return x ? [{ ...f, name: x.name, detail: x.locationNote || x.category, accessible: x.accessible, accessibilityNotes: x.accessibilityNotes }] : []; }
        return [{ ...f, name: "Saved pathway", detail: "Campus route", accessible: false }];
      }));
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not load favorites."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const shown = items.filter((i) => tab === "All" || i.targetType === (tab === "Buildings" ? "building" : tab === "Facilities" ? "facility" : "pathway")).sort((a, b) => prioritizeAccessible ? Number(b.accessible) - Number(a.accessible) : 0);
  const open = (item: Item) => item.targetType === "pathway" ? router.push({ pathname: "/map", params: { pathwayId: String(item.targetId) } } as never) : router.push({ pathname: "/facility/[id]", params: { id: String(item.targetId), type: item.targetType } } as never);
  const onRemove = async (item: Item) => {
    setRemovingId(item.id); setFailedRemoval(null); setMessage("");
    try { const token = await getToken(); if (!token) throw new Error("Please sign in again."); await removeFavorite(token, item.targetType, item.targetId); setItems((all) => all.filter((x) => x.id !== item.id)); }
    catch (e) { setFailedRemoval(item); setMessage(e instanceof Error ? e.message : "Could not remove favorite."); }
    finally { setRemovingId(null); }
  };
  return <View style={styles.screen}>
    <View style={styles.header}><TouchableOpacity onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={24} color={theme.colors.text} /></TouchableOpacity><View style={{ flex: 1 }}><Text style={styles.eyebrow}>YOUR CAMPUS SHORTLIST</Text><Text style={styles.title}>Favorites</Text></View><TouchableOpacity disabled={loading} onPress={() => void load()} style={styles.back}>{loading ? <ActivityIndicator color={theme.colors.primary} /> : <Ionicons name="refresh-outline" size={20} color={theme.colors.primary} />}</TouchableOpacity></View>
    <Text style={styles.intro}>Keep your frequently visited places close at hand.</Text>
    <ScrollView horizontal style={styles.tabsScroll} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>{tabs.map((t) => <TouchableOpacity key={t} onPress={() => setTab(t)} style={[styles.tab, tab === t && styles.activeTab]}><Text style={[styles.tabLabel, tab === t && styles.activeLabel]}>{t}</Text></TouchableOpacity>)}</ScrollView>
    {loading ? <LoadingState message="Loading favorites..." style={styles.loader} /> : <View style={styles.listArea}>{!!message && <ErrorBanner message={message} onRetry={() => void (failedRemoval ? onRemove(failedRemoval) : load())} />}
      <FlatList data={shown} keyExtractor={(item) => `${item.targetType}-${item.targetId}`} contentContainerStyle={styles.list} ListEmptyComponent={<View style={styles.emptyFill}><EmptyState icon="star-outline" title="No saved places yet" message="Tap the star on a place to add it here." actionLabel="Search places" onAction={() => router.push("/search" as never)} /></View>}
        renderItem={({ item }) => <View style={styles.card}><TouchableOpacity disabled={removingId !== null} onPress={() => open(item)} style={styles.mainCard}><View style={styles.icon}><Ionicons name={item.targetType === "building" ? "business-outline" : item.targetType === "facility" ? "grid-outline" : "git-branch-outline"} size={21} color={theme.colors.primary} /></View><View style={{ flex: 1 }}><Text style={styles.name}>{item.name}</Text><Text style={styles.detail}>{item.detail}</Text>{prioritizeAccessible && <Text style={{fontSize:10,fontWeight:"700",color:item.accessible?theme.colors.success:theme.colors.warning}}>{item.accessible?"Accessible":"Not marked accessible"}</Text>}</View><Ionicons name="chevron-forward" size={18} color={theme.colors.secondaryText} /></TouchableOpacity><TouchableOpacity disabled={removingId !== null} onPress={() => void onRemove(item)} accessibilityLabel="Remove favorite" style={styles.star}>{removingId === item.id ? <ActivityIndicator color={theme.colors.warning} /> : <Ionicons name="star" size={18} color={theme.colors.warning} />}</TouchableOpacity></View>} />
    </View>}
    <SafeBottomBar style={styles.bottom}><TouchableOpacity onPress={() => router.replace("/home" as never)}><Ionicons name="home-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.navLabel}>Home</Text></TouchableOpacity><TouchableOpacity onPress={() => router.push("/map" as never)}><Ionicons name="map-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.navLabel}>Map</Text></TouchableOpacity><TouchableOpacity onPress={() => router.push("/search" as never)}><Ionicons name="search-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.navLabel}>Search</Text></TouchableOpacity><View><Ionicons name="star" size={21} color={theme.colors.primary} /><Text style={[styles.navLabel,{color:theme.colors.primary}]}>Saved</Text></View><TouchableOpacity onPress={() => router.push("/profile" as never)}><Ionicons name="person-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.navLabel}>Profile</Text></TouchableOpacity></SafeBottomBar>
  </View>;
}
const styles=StyleSheet.create({screen:{flex:1,backgroundColor:theme.colors.background,paddingTop:54},header:{paddingHorizontal:20,flexDirection:"row",alignItems:"center",gap:10},back:{width:44,height:44,alignItems:"center",justifyContent:"center"},eyebrow:{fontSize:10,fontWeight:"800",letterSpacing:1,color:theme.colors.secondaryText},title:{fontSize:26,fontWeight:"800",color:theme.colors.text,marginTop:2},intro:{paddingHorizontal:22,paddingTop:9,color:theme.colors.secondaryText,fontSize:13},tabsScroll:{flexGrow:0,flexShrink:0,height:56},tabs:{height:56,paddingHorizontal:20,gap:8,alignItems:"center"},tab:{height:44,paddingHorizontal:15,borderRadius:22,backgroundColor:theme.colors.light,justifyContent:"center"},activeTab:{backgroundColor:theme.colors.primary},tabLabel:{fontSize:12,fontWeight:"700",color:theme.colors.secondaryText},activeLabel:{color:theme.colors.white},loader:{flex:1},listArea:{flex:1,minHeight:0},list:{paddingHorizontal:18,paddingBottom:24,flexGrow:1},emptyFill:{flexGrow:1,justifyContent:"center",alignItems:"center",paddingHorizontal:14},card:{backgroundColor:theme.colors.white,borderRadius:16,borderWidth:1,borderColor:theme.colors.border,marginBottom:10,paddingHorizontal:13,paddingVertical:8,flexDirection:"row",alignItems:"center"},mainCard:{flex:1,minHeight:52,flexDirection:"row",alignItems:"center",gap:12},icon:{width:43,height:43,borderRadius:13,backgroundColor:theme.colors.light,alignItems:"center",justifyContent:"center"},name:{fontSize:15,fontWeight:"800",color:theme.colors.text},detail:{fontSize:12,color:theme.colors.secondaryText,marginTop:4},star:{minWidth:44,minHeight:44,alignItems:"center",justifyContent:"center",padding:10},bottom:{height:68,backgroundColor:theme.colors.white,borderTopWidth:1,borderColor:theme.colors.border,flexDirection:"row",alignItems:"center",justifyContent:"space-around"},navLabel:{fontSize:10,color:theme.colors.secondaryText,marginTop:3,textAlign:"center"}});



