import { useRouter } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { theme } from "../theme";
import { ErrorBanner } from "../components/ErrorBanner";
import { useAdminAccess } from "./useAdminAccess";

export function AdminGate({ children }: React.PropsWithChildren) {
  const router = useRouter();
  const access = useAdminAccess();

  if (access.loading) return <View style={styles.center}><ActivityIndicator color={theme.colors.primary} /><Text style={styles.message}>Checking administrator access…</Text></View>;
  if (access.error) return <View style={styles.center}><ErrorBanner message={access.error} onRetry={access.reload} /><TouchableOpacity onPress={() => router.replace("/login")}><Text style={styles.link}>Go to sign in</Text></TouchableOpacity></View>;
  if (access.profile?.role !== "admin") return <View style={styles.center}><Text style={styles.title}>Admin access required</Text><Text style={styles.message}>This section is available to campus administrators.</Text><TouchableOpacity onPress={() => router.replace("/profile")}><Text style={styles.link}>Return to profile</Text></TouchableOpacity></View>;
  return children;
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: theme.colors.background, gap: 12 },
  title: { color: theme.colors.text, fontSize: 20, fontWeight: "800", textAlign: "center" },
  message: { color: theme.colors.secondaryText, textAlign: "center" },
  link: { color: theme.colors.primary, textAlign: "center", fontWeight: "700", padding: 10 },
});
