import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { theme } from "../theme";

type Props = { children: ReactNode; style: StyleProp<ViewStyle> };

export function SafeBottomBar({ children, style }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.safeArea, { paddingBottom: insets.bottom }]}>
      <View style={style}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { width: "100%", flexShrink: 0, marginTop: "auto", backgroundColor: theme.colors.white },
});
