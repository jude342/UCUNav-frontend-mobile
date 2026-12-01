import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { theme } from "../theme";

type EmptyStateProps = {
  title: string;
  message: string;
  icon?: keyof typeof Ionicons.glyphMap;
  actionLabel?: string;
  onAction?: () => void;
};

export function EmptyState({ title, message, icon = "search-outline", actionLabel, onAction }: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <View style={styles.iconWrap}><Ionicons name={icon} size={28} color={theme.colors.primary} /></View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {actionLabel && onAction && (
        <TouchableOpacity accessibilityRole="button" onPress={onAction} style={styles.action}>
          <Text style={styles.actionText}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: "center", justifyContent: "center", padding: theme.spacing.large, gap: theme.spacing.small },
  iconWrap: { width: 48, height: 48, borderRadius: theme.radius.medium, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.light },
  title: { color: theme.colors.text, fontSize: 16, fontWeight: "700", textAlign: "center" },
  message: { color: theme.colors.secondaryText, fontSize: 13, lineHeight: 18, textAlign: "center" },
  action: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: theme.spacing.small, paddingHorizontal: theme.spacing.medium, paddingVertical: theme.spacing.small, borderRadius: theme.radius.medium, backgroundColor: theme.colors.primary },
  actionText: { color: theme.colors.white, fontWeight: "700" },
});
