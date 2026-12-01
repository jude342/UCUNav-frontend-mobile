import { theme } from "../theme";
import { SafeBottomBar } from "../components/SafeBottomBar";
import { ErrorBanner } from "../components/ErrorBanner";
import { LoadingState } from "../components/LoadingState";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { AccessibilityPreferences } from "../api/studentFeatures";
import { useAccessibilityPreferences } from "../utils/useAccessibilityPreferences";

const options: { key: keyof AccessibilityPreferences; title: string; description: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "preferAccessiblePathways", title: "Prefer places and routes marked accessible", description: "Sorts places marked accessible first and prefers connected pathways marked accessible when routing.", icon: "accessibility-outline" },

  { key: "preferRamps", title: "Show admin accessibility notes", description: "Displays notes entered by the admin beneath Search results. Place details show saved notes when available.", icon: "document-text-outline" },
  { key: "accessibleEntrances", title: "Warn about unmarked places", description: "Shows a caution when a place is not marked accessible by the admin.", icon: "warning-outline" },
];

export default function AccessibilitySettingsScreen() {
  const router = useRouter();
  const { preferences, loading, saving, error, refresh, save } = useAccessibilityPreferences();
  const toggle = async (key: keyof AccessibilityPreferences, value: boolean) => {
    try { await save({ ...preferences, [key]: value }); } catch { /* Shared hook retains the backend error. */ }
  };
  return <View style={styles.screen}>
    <View style={styles.header}><TouchableOpacity onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={24} color={theme.colors.text} /></TouchableOpacity><View><Text style={styles.eyebrow}>PERSONALIZE YOUR ROUTES</Text><Text style={styles.title}>Accessibility</Text></View></View>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.banner}><View style={styles.bannerIcon}><Ionicons name="accessibility" size={24} color={theme.colors.primary} /></View><View style={{flex:1}}><Text style={styles.bannerTitle}>A campus that works for you</Text><Text style={styles.bannerText}>Any enabled preference prioritizes places admins marked accessible. Notes and route guidance use saved campus data.</Text></View></View>
      {loading ? <LoadingState message="Loading accessibility preferences..." style={{marginTop:20}} /> : options.map((item) => <View key={item.key} style={styles.row}><View style={styles.optionIcon}><Ionicons name={item.icon} size={21} color={theme.colors.primary} /></View><View style={styles.text}><Text style={styles.optionTitle}>{item.title}</Text><Text style={styles.description}>{item.description}</Text></View><Switch value={preferences[item.key]} onValueChange={(value) => void toggle(item.key, value)} disabled={saving} trackColor={{false:theme.colors.border,true:theme.colors.light}} thumbColor={preferences[item.key]?theme.colors.primary:theme.colors.background} /></View>)}
      {!!error && <ErrorBanner message={error} onRetry={() => void refresh()} />}{saving && <Text style={styles.saving}>Saving preference...</Text>}
      <View style={styles.note}><Ionicons name="information-circle-outline" size={18} color={theme.colors.secondaryText} /><Text style={styles.noteText}>Route options depend on accessibility details recorded for campus locations and pathways.</Text></View>
    </ScrollView>
    <SafeBottomBar style={styles.bottom}><TouchableOpacity onPress={() => router.replace("/home" as never)}><Ionicons name="home-outline" size={21} color={theme.colors.secondaryText}/><Text style={styles.nav}>Home</Text></TouchableOpacity><TouchableOpacity onPress={() => router.push("/map" as never)}><Ionicons name="map-outline" size={21} color={theme.colors.secondaryText}/><Text style={styles.nav}>Map</Text></TouchableOpacity><TouchableOpacity onPress={() => router.push("/search" as never)}><Ionicons name="search-outline" size={21} color={theme.colors.secondaryText}/><Text style={styles.nav}>Search</Text></TouchableOpacity><View><Ionicons name="accessibility" size={21} color={theme.colors.primary}/><Text style={[styles.nav,{color:theme.colors.primary}]}>Access</Text></View><TouchableOpacity onPress={() => router.push("/profile" as never)}><Ionicons name="person-outline" size={21} color={theme.colors.secondaryText}/><Text style={styles.nav}>Profile</Text></TouchableOpacity></SafeBottomBar>
  </View>;
}

const styles=StyleSheet.create({screen:{flex:1,backgroundColor:theme.colors.background,paddingTop:54},header:{paddingHorizontal:18,flexDirection:"row",alignItems:"center",gap:10,marginBottom:14},back:{width:44,height:44,alignItems:"center",justifyContent:"center"},eyebrow:{fontSize:10,fontWeight:"800",letterSpacing:1,color:theme.colors.secondaryText},title:{fontSize:25,fontWeight:"800",color:theme.colors.text,marginTop:2},content:{paddingHorizontal:18,paddingBottom:26},banner:{backgroundColor:theme.colors.light,borderRadius:17,padding:15,flexDirection:"row",gap:12,alignItems:"center",marginBottom:14},bannerIcon:{width:44,height:44,borderRadius:14,backgroundColor:theme.colors.white,alignItems:"center",justifyContent:"center"},bannerTitle:{fontSize:14,fontWeight:"800",color:theme.colors.text,marginBottom:4},bannerText:{fontSize:12,color:theme.colors.secondaryText,lineHeight:17},row:{backgroundColor:theme.colors.white,borderRadius:15,borderWidth:1,borderColor:theme.colors.border,paddingHorizontal:13,paddingVertical:13,marginBottom:9,flexDirection:"row",alignItems:"center",gap:11},optionIcon:{width:40,height:40,borderRadius:13,backgroundColor:theme.colors.light,alignItems:"center",justifyContent:"center"},text:{flex:1},optionTitle:{fontSize:14,fontWeight:"800",color:theme.colors.text},description:{fontSize:11,color:theme.colors.secondaryText,lineHeight:16,marginTop:3},saving:{color:theme.colors.secondaryText,fontSize:11,paddingHorizontal:8},note:{flexDirection:"row",gap:8,alignItems:"flex-start",padding:12,marginTop:7},noteText:{flex:1,fontSize:11,color:theme.colors.secondaryText,lineHeight:16},bottom:{height:68,backgroundColor:theme.colors.white,borderTopWidth:1,borderColor:theme.colors.border,flexDirection:"row",alignItems:"center",justifyContent:"space-around"},nav:{fontSize:10,color:theme.colors.secondaryText,marginTop:3,textAlign:"center"}});

