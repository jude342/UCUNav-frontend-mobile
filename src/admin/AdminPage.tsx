import type { PropsWithChildren } from "react";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { theme } from "../theme";
import { AdminGate } from "./AdminGate";

type Props = PropsWithChildren<{ title: string; subtitle: string; backTo?: "/admin" | "/profile" }>;

export function AdminPage({ title, subtitle, backTo = "/admin", children }: Props) {
  const router = useRouter();
  return <AdminGate><ScrollView style={styles.screen} contentContainerStyle={styles.content}>
    <TouchableOpacity accessibilityRole="button" style={styles.back} onPress={() => router.replace(backTo as never)}><Ionicons name="chevron-back" size={19} color={theme.colors.primary} /><Text style={styles.backText}>Admin</Text></TouchableOpacity>
    <View style={styles.heading}><Text style={styles.eyebrow}>UCU NAV · ADMIN</Text><Text style={styles.title}>{title}</Text><Text style={styles.subtitle}>{subtitle}</Text></View>
    {children}
  </ScrollView></AdminGate>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { width: "100%", maxWidth: 900, alignSelf: "center", padding: 20, paddingBottom: 40 },
  back: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", paddingVertical: 8, paddingRight: 12 },
  backText: { color: theme.colors.primary, fontWeight: "700" },
  heading: { marginTop: 12, marginBottom: 20 },
  eyebrow: { color: theme.colors.primary, fontWeight: "800", fontSize: 10, letterSpacing: 1.2 },
  title: { color: theme.colors.text, fontWeight: "800", fontSize: 28, marginTop: 5 },
  subtitle: { color: theme.colors.secondaryText, fontSize: 13, lineHeight: 19, marginTop: 5 },
});
