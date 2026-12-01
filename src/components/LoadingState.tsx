import { ActivityIndicator, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { useEffect, useState } from "react";
import { theme } from "../theme";
import { getNetworkLoadingMessage, hasInitialRequestCompleted } from "../api/client";

type LoadingStateProps = { message?: string; style?: StyleProp<ViewStyle> };

export function LoadingState({ message = "Loading...", style }: LoadingStateProps) {
  const [displayMessage, setDisplayMessage] = useState(() => getNetworkLoadingMessage(message));
  useEffect(() => {
    const timer = setInterval(() => {
      setDisplayMessage(getNetworkLoadingMessage(message));
      if (hasInitialRequestCompleted()) clearInterval(timer);
    }, 300);
    return () => clearInterval(timer);
  }, [message]);

  return (
    <View style={[styles.container, style]} accessibilityRole="progressbar">
      <ActivityIndicator color={theme.colors.primary} />
      <Text style={styles.message}>{displayMessage}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: "center", justifyContent: "center", gap: theme.spacing.small, padding: theme.spacing.medium },
  message: { color: theme.colors.secondaryText, fontSize: 13 },
});

