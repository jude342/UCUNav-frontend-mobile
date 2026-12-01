import { theme } from "../theme";
import { ErrorBanner } from "../components/ErrorBanner";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  Image,
  ImageBackground,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { getUserProfile, UserProfile } from "../api/studentFeatures";
import { clearSession, getToken } from "../utils/authStorage";

const menuItems = [
  { label: "Admin Dashboard", sublabel: "Manage campus data and map setup", icon: "shield-checkmark-outline", route: "/admin", adminOnly: true },
  { label: "My Favorites", sublabel: "Saved places and routes", icon: "heart-outline", route: "/favorites" },
  { label: "Recent Searches", sublabel: "Places you searched for", icon: "search-outline", route: "/recent-searches" },
  { label: "Accessibility Settings", sublabel: "Manage your preferences", icon: "accessibility-outline", route: "/accessibility-settings" },
  { label: "Announcements", sublabel: "Campus updates and service alerts", icon: "notifications-outline", route: "/announcements" },
  { label: "Ask UCUNav AI", sublabel: "Answers about campus information", icon: "sparkles-outline", route: "/ask-ucunav" },
  { label: "Help & Support", sublabel: "FAQs and contact support", icon: "help-circle-outline", route: "/help-support" },
  { label: "About UCUNav", sublabel: "Version 1.0.0", icon: "information-circle-outline", route: "/about" },
];

export default function ProfileScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const compact = height < 700;
  const horizontalInset = Math.max(16, Math.min(24, width * 0.055));
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState("");
  const visibleMenuItems = menuItems.filter((item) => !item.adminOnly || profile?.role === "admin");

  const loadProfile = useCallback(async () => {
    setProfileLoading(true);
    setProfileError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Sign in to view your profile.");
      setProfile(await getUserProfile(token));
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : "Could not load your profile.");
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => { void loadProfile(); }, [loadProfile]);

  const logOut = async () => {
    await clearSession();
    router.dismissAll();
    router.replace("/login" as never);
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <ImageBackground
          source={require("../../assets/images/homepage_header_bg.svg")}
          style={[styles.header, { paddingTop: compact ? 32 : 48, paddingHorizontal: horizontalInset }]}
          resizeMode="cover"
        >
          <View style={styles.headerRow}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go to home" onPress={() => router.push("/home" as never)} style={styles.headerButton}>
              <Ionicons name="chevron-back" size={24} color={theme.colors.white} />
            </TouchableOpacity>
            <View style={styles.brandRow}>
              <Image style={styles.logo} source={require("../../assets/images/ucu_logo.webp")} />
              <View><Text style={styles.brand}>UCU<Text style={styles.brandAccent}>Nav</Text></Text><Text style={styles.headerTitle}>Profile</Text></View>
            </View>
            <View style={styles.headerButton} />
          </View>
          <View style={styles.profileCard}>
            {profileLoading ? (
              <View style={styles.profileLoading}><View style={styles.profileSkeletonAvatar} /><View style={styles.profileSkeletonText}><View style={styles.profileSkeletonName} /><View style={styles.profileSkeletonEmail} /></View></View>
            ) : profileError ? (
              <ErrorBanner message={profileError} onRetry={() => void loadProfile()} />
            ) : (
              <>
                <View style={styles.avatar}><Text style={styles.avatarInitial}>{profile?.fullName?.trim().charAt(0).toUpperCase() || "U"}</Text></View>
                <View style={styles.profileInfo}>
                  <Text style={styles.name} numberOfLines={2}>{profile?.fullName || "Your account"}</Text>
                  <Text style={styles.email} numberOfLines={2}>{profile?.email || profile?.identifier || ""}</Text>
                  <Text style={styles.role} numberOfLines={2}>{profile ? (profile.role === "student" ? "Student" : profile.role === "visitor" ? "Visitor" : "Admin") + (profile.course ? " · " + profile.course : "") : ""}</Text>
                </View>
              </>
            )}
          </View>
        </ImageBackground>

        <View style={[styles.menuSection, { paddingHorizontal: horizontalInset }]}>
          <Text style={styles.sectionTitle}>Account</Text>
          <View style={styles.menuCard}>
            {visibleMenuItems.map((item, index) => (
              <TouchableOpacity
                key={item.label}
                accessibilityRole="button"
                style={[styles.menuRow, index < visibleMenuItems.length - 1 && styles.menuRowBorder]}
                activeOpacity={0.75}
                onPress={() => router.push(item.route as never)}
              >
                <View style={styles.iconWrap}><Ionicons name={item.icon as any} size={20} color={theme.colors.primary} /></View>
                <View style={styles.textWrap}><Text style={styles.rowLabel} numberOfLines={1}>{item.label}</Text><Text style={styles.rowSubLabel} numberOfLines={1}>{item.sublabel}</Text></View>
                <Ionicons name="chevron-forward" size={18} color={theme.colors.secondaryText} />
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity accessibilityRole="button" style={styles.logoutButton} activeOpacity={0.85} onPress={() => void logOut()}>
            <Ionicons name="log-out-outline" size={20} color={theme.colors.white} />
            <Text style={styles.logoutText}>Log out</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  scrollContent: { flexGrow: 1, paddingBottom: 24 },
  header: { width: "100%", alignSelf: "center", paddingBottom: 24, backgroundColor: theme.colors.primary },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 20 },
  headerButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  brandRow: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  logo: { width: 48, height: 48 },
  brand: { color: theme.colors.white, fontSize: 20, fontWeight: "800" },
  brandAccent: { color: theme.colors.warning },
  headerTitle: { color: theme.colors.white, fontSize: 14, fontWeight: "700", marginTop: 1 },
  profileCard: { minHeight: 96, padding: 14, borderRadius: 16, backgroundColor: theme.colors.white, borderWidth: 1, borderColor: theme.colors.border, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 },
  profileLoading: { width: "100%", flexDirection: "row", alignItems: "center", gap: 12 },
  profileSkeletonAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: theme.colors.border },
  profileSkeletonText: { flex: 1, gap: 8 },
  profileSkeletonName: { width: "55%", height: 12, borderRadius: 6, backgroundColor: theme.colors.border },
  profileSkeletonEmail: { width: "75%", height: 9, borderRadius: 5, backgroundColor: theme.colors.background },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.light },
  avatarInitial: { color: theme.colors.primary, fontSize: 21, fontWeight: "800" },
  profileInfo: { flex: 1, minWidth: 0 },
  name: { color: theme.colors.text, fontSize: 17, fontWeight: "800" },
  email: { color: theme.colors.secondaryText, fontSize: 12, marginTop: 2 },
  role: { color: theme.colors.primary, fontSize: 11, fontWeight: "700", marginTop: 3 },
  menuSection: { width: "100%", maxWidth: 820, alignSelf: "center", paddingTop: 20 },
  sectionTitle: { color: theme.colors.text, fontSize: 17, fontWeight: "800", marginBottom: 10 },
  menuCard: { backgroundColor: theme.colors.white, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 16, paddingHorizontal: 12 },
  menuRow: { minHeight: 62, flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 8 },
  menuRowBorder: { borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  iconWrap: { width: 38, height: 38, borderRadius: 11, backgroundColor: theme.colors.light, alignItems: "center", justifyContent: "center" },
  textWrap: { flex: 1, minWidth: 0 },
  rowLabel: { color: theme.colors.text, fontSize: 14, fontWeight: "700" },
  rowSubLabel: { color: theme.colors.secondaryText, fontSize: 11, marginTop: 2 },
  logoutButton: { minHeight: 48, marginTop: 14, marginBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: theme.colors.primary, borderRadius: 13 },
  logoutText: { color: theme.colors.white, fontSize: 15, fontWeight: "700" },
});
