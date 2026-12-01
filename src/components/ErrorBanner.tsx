import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { theme } from "../theme";

type ErrorBannerProps = { message: string; onRetry: () => void; actionLabel?: string; onAction?: () => void };

export function ErrorBanner({ message, onRetry, actionLabel = "Retry", onAction }: ErrorBannerProps) {
  return (
    <View style={styles.container} accessibilityRole="alert">
      <Text style={styles.message}>{message}</Text>
      <TouchableOpacity accessibilityRole="button" onPress={onAction ?? onRetry} style={styles.retryButton}>
        <Text style={styles.retryText}>{actionLabel}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { borderWidth: 1, borderColor: theme.colors.error, borderRadius: theme.radius.medium, backgroundColor: theme.colors.white, padding: theme.spacing.medium, gap: theme.spacing.small },
  message: { color: theme.colors.error, fontSize: 13 },
  retryButton: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingVertical: theme.spacing.small / 2, paddingHorizontal: theme.spacing.small, borderRadius: theme.radius.small, backgroundColor: theme.colors.error },
  retryText: { color: theme.colors.white, fontWeight: "700" },
});
