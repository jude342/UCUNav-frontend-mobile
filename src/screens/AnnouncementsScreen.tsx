import { theme } from "../theme";
import { SafeBottomBar } from "../components/SafeBottomBar";
import { EmptyState } from "../components/EmptyState";
import { ErrorBanner } from "../components/ErrorBanner";
import { LoadingState } from "../components/LoadingState";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Announcement, getAnnouncements } from "../api/studentFeatures";
import { getToken } from "../utils/authStorage";

export default function AnnouncementsScreen() {
  const router = useRouter(); const [items, setItems] = useState<Announcement[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const load = useCallback(async () => { setLoading(true); setError(""); try { const token = await getToken(); if (!token) throw new Error("Please sign in to view campus announcements."); setItems(await getAnnouncements(token)); } catch (e) { setError(e instanceof Error ? e.message : "Could not load announcements."); } finally { setLoading(false); } }, []);
  useEffect(() => { void load(); }, [load]);
  return <View style={styles.screen}>
    <View style={styles.header}><TouchableOpacity onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={24} color={theme.colors.text} /></TouchableOpacity><View><Text style={styles.eyebrow}>STAY INFORMED</Text><Text style={styles.title}>Announcements</Text></View></View>
    {loading ? <LoadingState message="Loading announcements..." style={styles.loader} /> : error ? <ErrorBanner message={error} onRetry={() => void load()} /> : <FlatList
      data={items} keyExtractor={(item) => String(item.id)} contentContainerStyle={styles.list}
      ListEmptyComponent={<EmptyState icon="megaphone-outline" title="You're all caught up" message="New campus announcements will show here." />}
      renderItem={({ item }) => <View style={styles.card}><View style={[styles.icon,{backgroundColor:item.important?theme.colors.light:theme.colors.background}]}><Ionicons name={item.important?"alert-circle-outline":"megaphone-outline"} size={22} color={item.important?theme.colors.warning:theme.colors.primary} /></View><View style={{flex:1}}>{item.important&&<Text style={styles.important}>IMPORTANT</Text>}<Text style={styles.name}>{item.title}</Text><Text style={styles.description}>{item.description}</Text>{item.eventDate&&<Text style={styles.date}><Ionicons name="calendar-outline" size={13} color={theme.colors.secondaryText}/>  {new Date(`${item.eventDate}T00:00:00`).toLocaleDateString()}</Text>}</View></View>}
    />}
    <SafeBottomBar style={styles.bottom}><TouchableOpacity onPress={() => router.replace("/home" as never)}><Ionicons name="home-outline" size={21} color={theme.colors.secondaryText}/><Text style={styles.nav}>Home</Text></TouchableOpacity><TouchableOpacity onPress={() => router.push("/map" as never)}><Ionicons name="map-outline" size={21} color={theme.colors.secondaryText}/><Text style={styles.nav}>Map</Text></TouchableOpacity><TouchableOpacity onPress={() => router.push("/search" as never)}><Ionicons name="search-outline" size={21} color={theme.colors.secondaryText}/><Text style={styles.nav}>Search</Text></TouchableOpacity><View><Ionicons name="notifications" size={21} color={theme.colors.primary}/><Text style={[styles.nav,{color:theme.colors.primary}]}>Updates</Text></View><TouchableOpacity onPress={() => router.push("/profile" as never)}><Ionicons name="person-outline" size={21} color={theme.colors.secondaryText}/><Text style={styles.nav}>Profile</Text></TouchableOpacity></SafeBottomBar>
  </View>;
}
const styles=StyleSheet.create({screen:{flex:1,backgroundColor:theme.colors.background,paddingTop:54},header:{paddingHorizontal:18,flexDirection:"row",alignItems:"center",gap:10,marginBottom:18},back:{width:44,height:44,alignItems:"center",justifyContent:"center"},eyebrow:{fontSize:10,fontWeight:"800",letterSpacing:1,color:theme.colors.secondaryText},title:{fontSize:25,fontWeight:"800",color:theme.colors.text,marginTop:2},loader:{flex:1},list:{paddingHorizontal:18,paddingBottom:25,flexGrow:1},card:{backgroundColor:theme.colors.white,borderRadius:16,borderWidth:1,borderColor:theme.colors.border,padding:15,marginBottom:11,flexDirection:"row",alignItems:"flex-start",gap:12},icon:{width:44,height:44,borderRadius:14,alignItems:"center",justifyContent:"center"},important:{fontSize:9,letterSpacing:1,fontWeight:"800",color:theme.colors.warning,marginBottom:4},name:{fontSize:15,fontWeight:"800",color:theme.colors.text,marginBottom:6},description:{fontSize:13,color:theme.colors.secondaryText,lineHeight:19},date:{fontSize:11,color:theme.colors.secondaryText,marginTop:11},bottom:{height:68,backgroundColor:theme.colors.white,borderTopWidth:1,borderColor:theme.colors.border,flexDirection:"row",alignItems:"center",justifyContent:"space-around"},nav:{fontSize:10,color:theme.colors.secondaryText,marginTop:3,textAlign:"center"}});
