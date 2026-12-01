import { theme } from "../theme";
import { ErrorBanner } from "../components/ErrorBanner";
import { LoadingState } from "../components/LoadingState";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Image, ImageBackground, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { getBuildings } from "../api/buildings";
import { getSystemSettings } from "../api/studentFeatures";
import { getToken } from "../utils/authStorage";
import { LocationDiagnosticsPanel } from "../components/LocationDiagnosticsPanel";

type Expanded = "purpose" | "coverage" | null;

export default function AboutScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [buildingCount, setBuildingCount] = useState(0);
  const [supportEmail, setSupportEmail] = useState("");
  const [expanded, setExpanded] = useState<Expanded>(null);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const version = Constants.expoConfig?.version ?? Constants.nativeAppVersion ?? "Unknown";
  const build = String(Constants.expoConfig?.ios?.buildNumber ?? Constants.expoConfig?.android?.versionCode ?? Constants.nativeBuildVersion ?? "Not set");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in to view UCUNav information.");
      const [buildings, settings] = await Promise.all([getBuildings(token), getSystemSettings(token)]);
      setBuildingCount(buildings.length);
      const emailSetting = settings.find((item) => /support.*email|email.*support/i.test(item.settingKey));
      const email = emailSetting?.settingValue?.trim() ?? "";
      setSupportEmail(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load UCUNav information.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  const toggle = (item: Exclude<Expanded, null>) => setExpanded((current) => current === item ? null : item);

  return <View style={styles.screen}>
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <ImageBackground source={require("../../assets/images/homepage_header_bg.svg")} style={styles.header} resizeMode="cover">
        <View style={styles.headerRow}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back to profile" onPress={() => router.push("/profile" as never)} style={styles.headerButton}><Ionicons name="chevron-back" size={24} color={theme.colors.white} /></TouchableOpacity>
          <View style={styles.brandRow}><Image style={styles.logo} source={require("../../assets/images/ucu_logo.webp")} /><View><Text style={styles.brand}>UCU<Text style={styles.brandAccent}>Nav</Text></Text><Text style={styles.headerTitle}>About UCUNav</Text></View></View>
          <View style={styles.headerButton} />
        </View>
        <Text style={styles.headerSubtitle}>Campus navigation and information for UCU students and visitors.</Text>
      </ImageBackground>

      <View style={styles.content}>
        {loading ? <LoadingState message="Loading UCUNav information..." style={styles.loader} /> : <>
          {!!error && <ErrorBanner message={error} onRetry={() => void load()} />}
          <TouchableOpacity accessibilityRole="button" accessibilityHint="Long press to open location diagnostics" activeOpacity={1} delayLongPress={500} onLongPress={() => setDiagnosticsOpen(true)} style={styles.versionCard}>
            <View style={styles.iconWrap}><Ionicons name="information-circle-outline" size={22} color={theme.colors.primary} /></View>
            <View style={styles.cardCopy}><Text style={styles.cardTitle}>App version</Text><Text style={styles.cardSub}>Version {version} · Build {build}</Text><Text style={styles.diagnosticsHint}>Long press for location diagnostics</Text></View>
            <View style={styles.versionPill}><Text style={styles.versionPillText}>{version}</Text></View>
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button" activeOpacity={0.75} style={styles.expandCard} onPress={() => toggle("purpose")}>
            <View style={styles.cardTop}><View style={styles.iconWrap}><Ionicons name="compass-outline" size={21} color={theme.colors.primary} /></View><View style={styles.cardCopy}><Text style={styles.cardTitle}>Purpose</Text><Text style={styles.cardSub}>Find campus places and useful information.</Text></View><Ionicons name={expanded === "purpose" ? "chevron-up" : "chevron-down"} size={19} color={theme.colors.secondaryText} /></View>
            {expanded === "purpose" && <Text style={styles.expandedText}>UCUNav helps students and visitors locate UCU buildings and facilities, review campus information, and use recorded accessibility details when planning a visit.</Text>}
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button" activeOpacity={0.75} style={styles.expandCard} onPress={() => toggle("coverage")}>
            <View style={styles.cardTop}><View style={styles.iconWrap}><Ionicons name="business-outline" size={21} color={theme.colors.primary} /></View><View style={styles.cardCopy}><Text style={styles.cardTitle}>Campus coverage</Text><Text style={styles.cardSub}>Urdaneta City University main campus · {buildingCount} buildings</Text></View><Ionicons name={expanded === "coverage" ? "chevron-up" : "chevron-down"} size={19} color={theme.colors.secondaryText} /></View>
            {expanded === "coverage" && <><Text style={styles.expandedText}>The directory currently includes {buildingCount} buildings. Facility and accessibility details depend on the information entered for each campus location.</Text><TouchableOpacity accessibilityRole="button" activeOpacity={0.75} style={styles.mapButton} onPress={() => router.push("/map" as never)}><Ionicons name="map-outline" size={18} color={theme.colors.white} /><Text style={styles.mapButtonText}>View map</Text></TouchableOpacity></>}
          </TouchableOpacity>

          <View style={styles.supportCard}>
            <View style={styles.cardTop}><View style={styles.iconWrap}><Ionicons name="help-circle-outline" size={21} color={theme.colors.primary} /></View><View style={styles.cardCopy}><Text style={styles.cardTitle}>Support</Text><Text style={styles.cardSub}>Get help with UCUNav and campus information.</Text></View></View>
            <TouchableOpacity accessibilityRole="button" activeOpacity={0.75} style={styles.supportButton} onPress={() => router.push("/help-support" as never)}><Text style={styles.supportButtonText}>Help & Support</Text><Ionicons name="chevron-forward" size={17} color={theme.colors.primary} /></TouchableOpacity>
            {!!supportEmail && <TouchableOpacity accessibilityRole="button" activeOpacity={0.75} style={styles.emailButton} onPress={() => void Linking.openURL(`mailto:${supportEmail}`)}><Ionicons name="mail-outline" size={16} color={theme.colors.secondaryText} /><Text style={styles.emailText}>{supportEmail}</Text></TouchableOpacity>}
          </View>
        </>}
      </View>
    </ScrollView>
    {diagnosticsOpen && <LocationDiagnosticsPanel visible onClose={() => setDiagnosticsOpen(false)} />}
  </View>;
}

const styles = StyleSheet.create({
  screen:{flex:1,backgroundColor:theme.colors.background},scrollContent:{flexGrow:1,paddingBottom:24},header:{width:"100%",paddingTop:50,paddingBottom:24,paddingHorizontal:18,backgroundColor:theme.colors.primary},headerRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},headerButton:{width:44,height:44,alignItems:"center",justifyContent:"center"},brandRow:{flex:1,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:10},logo:{width:48,height:48},brand:{color:theme.colors.white,fontSize:20,fontWeight:"800"},brandAccent:{color:theme.colors.warning},headerTitle:{color:theme.colors.white,fontSize:14,fontWeight:"700",marginTop:1},headerSubtitle:{color:theme.colors.white,fontSize:13,lineHeight:18,textAlign:"center",marginTop:17},content:{width:"100%",maxWidth:820,alignSelf:"center",paddingHorizontal:20,paddingTop:20,gap:12},loader:{minHeight:180},versionCard:{minHeight:76,padding:14,borderRadius:15,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.white,flexDirection:"row",alignItems:"center",gap:11},expandCard:{padding:14,borderRadius:15,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.white},cardTop:{flexDirection:"row",alignItems:"center",gap:11},iconWrap:{width:40,height:40,borderRadius:12,alignItems:"center",justifyContent:"center",backgroundColor:theme.colors.light},cardCopy:{flex:1,minWidth:0},cardTitle:{color:theme.colors.text,fontSize:14,fontWeight:"800"},cardSub:{color:theme.colors.secondaryText,fontSize:11,lineHeight:16,marginTop:3},diagnosticsHint:{color:theme.colors.primary,fontSize:9,fontWeight:"700",marginTop:3},versionPill:{paddingHorizontal:9,paddingVertical:5,borderRadius:12,backgroundColor:theme.colors.light},versionPillText:{color:theme.colors.primary,fontSize:10,fontWeight:"800"},expandedText:{color:theme.colors.secondaryText,fontSize:12,lineHeight:18,marginTop:12,marginLeft:51},mapButton:{minHeight:44,alignSelf:"flex-start",marginTop:12,marginLeft:51,paddingHorizontal:14,borderRadius:11,backgroundColor:theme.colors.primary,flexDirection:"row",alignItems:"center",gap:8},mapButtonText:{color:theme.colors.white,fontSize:12,fontWeight:"700"},supportCard:{padding:14,borderRadius:15,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.white},supportButton:{minHeight:44,marginTop:12,paddingLeft:51,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},supportButtonText:{color:theme.colors.primary,fontSize:13,fontWeight:"700"},emailButton:{minHeight:44,marginLeft:51,flexDirection:"row",alignItems:"center",gap:8},emailText:{color:theme.colors.secondaryText,fontSize:12},
});
