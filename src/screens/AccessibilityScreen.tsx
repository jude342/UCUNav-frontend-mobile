import { theme } from "../theme";
import { SafeBottomBar } from "../components/SafeBottomBar";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type PreferenceKey =
  | "accessiblePathways"
  | "preferRamps"
  | "accessibleEntrances";

const PREFS: Array<{
  key: PreferenceKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  description: string;
}> = [
  {
    key: "accessiblePathways",
    label: "Prefer accessible pathways",
    icon: "add-circle-outline",
    description: "Locate barrier-free routes",
  },
  {
    key: "preferRamps",
    label: "Prefer ramps",
    icon: "trending-up-outline",
    description: "Favor smoother campus access",
  },
  {
    key: "accessibleEntrances",
    label: "Accessible entrances",
    icon: "business-outline",
    description: "Prioritize step-free entry points",
  },
];

export default function AccessibilityScreen() {
  const router = useRouter();
  const [preferences, setPreferences] = useState<
    Record<PreferenceKey, boolean>
  >({
    accessiblePathways: true,
    preferRamps: true,
    accessibleEntrances: true,
  });

  const activeCount = useMemo(
    () => Object.values(preferences).filter(Boolean).length,
    [preferences],
  );

  const togglePreference = (key: PreferenceKey) => {
    setPreferences((current) => ({
      ...current,
      [key]: !current[key],
    }));
  };

  return (
    <View style={styles.screen}>
      <View style={styles.headerBackground} />

      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => router.push("/home")}
          style={styles.backButton}
        >
          <Ionicons name="chevron-back" size={28} color={theme.colors.text} />
        </TouchableOpacity>
        <Text style={styles.brand}>uc</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.caption}>
          These preferences personalize {"\n"}and route descriptions. They do
          not calculate routes.
        </Text>

        <View style={styles.preferenceCardList}>
          {PREFS.map((pref) => (
            <View key={pref.key} style={styles.preferenceRow}>
              <View style={styles.preferenceLeft}>
                <View style={styles.iconWrap}>
                  <Ionicons
                    name={pref.icon}
                    size={20}
                    color={preferences[pref.key] ? theme.colors.primary : theme.colors.secondaryText}
                  />
                </View>
                <Text style={styles.preferenceLabel}>{pref.label}</Text>
              </View>

              <Switch
                value={preferences[pref.key]}
                onValueChange={() => togglePreference(pref.key)}
                trackColor={{ false: theme.colors.border, true: theme.colors.light }}
                thumbColor={preferences[pref.key] ? theme.colors.white : theme.colors.background}
                ios_backgroundColor={theme.colors.border}
              />
            </View>
          ))}
        </View>

        <TouchableOpacity style={styles.saveButton} activeOpacity={0.9}>
          <Text style={styles.saveButtonText}>Save Preferences</Text>
        </TouchableOpacity>

        <Text style={styles.preferenceSummary}>
          {activeCount} preferences enabled
        </Text>
      </ScrollView>

      <View style={styles.buildingScene} pointerEvents="none">
        <View style={[styles.building, styles.buildingLeft]} />
        <View style={[styles.building, styles.buildingCenter]} />
        <View style={[styles.building, styles.buildingRight]} />
        <View style={[styles.building, styles.buildingFar]} />
        <View style={styles.groundLine} />
      </View>

      <SafeBottomBar style={styles.bottomNav}>
        <TouchableOpacity
          style={styles.navItem}
          onPress={() => router.push("/home")}
        >
          <Ionicons name="home" size={22} color={theme.colors.dark} />
          <Text style={[styles.navLabel, styles.navLabelActive]}>Home</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => router.push("/map" as any)}
        >
          <Ionicons name="map-outline" size={22} color={theme.colors.secondaryText} />
          <Text style={styles.navLabel}>Map</Text>
        </TouchableOpacity>

        <View style={styles.centerNavItemWrap}>
          <TouchableOpacity
            style={styles.centerNavButton}
            onPress={() => router.push("/map?locate=true" as any)}
          >
            <Ionicons name="locate" size={22} color={theme.colors.white} />
          </TouchableOpacity>
          <Text style={styles.navLabel}>Locate me</Text>
        </View>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => router.push("/search" as any)}
        >
          <Ionicons name="search-outline" size={22} color={theme.colors.secondaryText} />
          <Text style={styles.navLabel}>Search</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => router.push("/profile" as any)}
        >
          <Ionicons name="person-outline" size={22} color={theme.colors.secondaryText} />
          <Text style={styles.navLabel}>Profile</Text>
        </TouchableOpacity>
      </SafeBottomBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.light,
  },
  headerBackground: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 320,
    backgroundColor: theme.colors.light,
  },
  topBar: {
    position: "relative",
    zIndex: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 52,
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  backButton: {
    width:  44,
    height:  44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 18,
    backgroundColor: theme.colors.white,
  },
  brand: {
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -1.2,
    color: theme.colors.text,
    textTransform: "lowercase",
  },
  scroll: {
    flex: 1,
    zIndex: 2,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 24,
    width: "100%",
    maxWidth: 700,
    alignSelf: "center",
  },
  caption: {
    fontSize: 12.5,
    lineHeight: 18,
    color: theme.colors.secondaryText,
    textAlign: "left",
    marginTop: 8,
    marginBottom: 16,
    maxWidth: 280,
    marginLeft: 4,
  },
  preferenceCardList: {
    backgroundColor: theme.colors.white,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  preferenceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: theme.colors.white,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  preferenceLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    paddingRight: 12,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: theme.colors.light,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  preferenceLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: theme.colors.text,
    flexShrink: 1,
  },
  saveButton: {
    marginTop: 26,
    borderRadius: 16,
    backgroundColor: theme.colors.primary,
    paddingVertical: 18,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: theme.colors.text,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 4,
  },
  saveButtonText: {
    fontSize: 18,
    fontWeight: "700",
    color: theme.colors.white,
  },
  preferenceSummary: {
    marginTop: 12,
    fontSize: 12,
    color: theme.colors.secondaryText,
    textAlign: "center",
  },
  buildingScene: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 78,
    height: 180,
    backgroundColor: theme.colors.light,
    overflow: "hidden",
    zIndex: 0,
  },
  building: {
    position: "absolute",
    bottom: 0,
    backgroundColor: theme.colors.primary,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
  },
  buildingLeft: {
    left: "3%",
    width: "14%",
    height: 80,
    opacity: 0.7,
  },
  buildingCenter: {
    left: "23%",
    width: "27%",
    height: 120,
    opacity: 0.9,
  },
  buildingRight: {
    right: "23%",
    width: "25%",
    height: 118,
    opacity: 0.82,
  },
  buildingFar: {
    right: "3%",
    width: "14%",
    height: 84,
    opacity: 0.7,
  },
  groundLine: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 22,
    backgroundColor: theme.colors.light,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  bottomNav: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: theme.colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    shadowColor: theme.colors.text,
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 12,
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
  },
  centerNavItemWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  centerNavButton: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 5,
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 14,
    elevation: 8,
  },
  navLabel: {
    fontSize: 11,
    color: theme.colors.secondaryText,
    fontWeight: "600",
  },
  navLabelActive: {
    color: theme.colors.dark,
  },
});



