import { theme } from "../theme";
import { LoadingState } from "../components/LoadingState";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import {
  Image,
  ImageBackground,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Defs, Path, Text as SvgText, TextPath } from "react-native-svg";

export default function SplashScreen() {
  const router = useRouter();

  useEffect(() => {
    const timer = setTimeout(() => {
      router.replace("/login");
    }, 4000);
    return () => clearTimeout(timer);
  }, [router]);

  return (
    <ImageBackground
      source={require("../../assets/images/splash_bg.webp")}
      style={styles.background}
      resizeMode="cover"
    >
      <View style={styles.container}>
        <Image
          style={styles.logo}
          source={require("../../assets/images/ucu_logo.webp")}
        />
        <Text style={styles.title}>
          UCU<Text style={styles.titleAccent}>NAV</Text>
        </Text>

        <Svg width={280} height={60} viewBox="280 60 0 0">
          <Defs>
            <Path id="taglineCurve" d="M 10 15 Q 140 75 270 15" fill="none" />
          </Defs>
          <SvgText
            fill={theme.colors.white}
            fontSize={12}
            fontWeight="700"
            letterSpacing={2}
          >
            <TextPath
              href="#taglineCurve"
              startOffset="50%"
              textAnchor="middle"
            >
              NAVIGATE â€” ACCESS â€” SUCCEED
            </TextPath>
          </SvgText>
        </Svg>
      </View>

      {/* Loading indicator */}
      <LoadingState message="LOADING..." style={styles.loaderWrapper} />
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: {
    flex: 1,
    backgroundColor: theme.colors.dark,
    width: "100%",
    height: "100%",
  },
  container: {
    flex: 1,
    padding: 20,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: theme.colors.dark,
  },
  logo: {
    width: 120,
    height: 120,
    borderRadius: 20,
  },
  title: {
    fontSize: 32,
    fontWeight: "900",
    marginTop: 16,
    color: theme.colors.white,
    letterSpacing: 1,
  },
  titleAccent: {
    color: theme.colors.warning,
  },
  loaderWrapper: {
    position: "absolute",
    bottom: 48,
    alignSelf: "center",
    alignItems: "center",
  },
  loaderLabel: {
    marginTop: 8,
    fontSize: 10,
    fontWeight: "600",
    color: theme.colors.white,
    letterSpacing: 1,
  },
});






