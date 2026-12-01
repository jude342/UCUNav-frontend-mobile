import { theme } from "../theme";
import { ErrorBanner } from "../components/ErrorBanner";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { login } from "../api/auth";
import { saveSession } from "../utils/authStorage";

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [studentId, setStudentId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleLogin = async () => {
    if (!studentId.trim() || !password) {
      setErrorMessage("Please enter your Student ID and password.");
      return;
    }

    setErrorMessage("");
    setIsSubmitting(true);
    try {
      const auth = await login(studentId.trim(), password);
      await saveSession(auth);
      router.replace((auth.role === "admin" ? "/admin" : "/home") as never);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Login failed. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ImageBackground
      source={require("../../assets/images/login_bg.webp")}
      style={styles.background}
      resizeMode="stretch"
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: Math.max(32, insets.top + 12),
              paddingBottom: Math.max(32, insets.bottom + 24),
            },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.logoWrapper}>
            <Image
              source={require("../../assets/images/ucu_logo.webp")}
              style={styles.logo}
              resizeMode="cover"
            />
            <Text style={styles.brand}>
              UCU<Text style={styles.brandAccent}>Nav</Text>
            </Text>
            <Text style={styles.brandTagline}>Explore-Access-Succeed</Text>
          </View>

          <Text style={styles.title}>Welcome to UCUNav</Text>
          <Text style={styles.subtitle}>
            Welcome to UCUNav{"\n"}Navigate UCU with confidence
          </Text>

          <View style={styles.form}>
            <Text style={styles.label}>Student ID</Text>
            <View style={styles.inputWrapper}>
              <Ionicons
                name="card-outline"
                size={18}
                color={theme.colors.secondaryText}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="Enter your student ID..."
                placeholderTextColor={theme.colors.secondaryText}
                value={studentId}
                onChangeText={setStudentId}
                autoCapitalize="characters"
                editable={!isSubmitting}
              />
            </View>

            <Text style={styles.label}>Password</Text>
            <View style={styles.inputWrapper}>
              <Ionicons
                name="lock-closed-outline"
                size={18}
                color={theme.colors.secondaryText}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="Enter your password..."
                placeholderTextColor={theme.colors.secondaryText}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                editable={!isSubmitting}
              />
              <TouchableOpacity
                onPress={() => setShowPassword((prev) => !prev)}
              >
                <Ionicons
                  name={showPassword ? "eye-outline" : "eye-off-outline"}
                  size={18}
                  color={theme.colors.secondaryText}
                />
              </TouchableOpacity>
            </View>

            {errorMessage ? (
              <ErrorBanner message={errorMessage} onRetry={() => void handleLogin()} />
            ) : null}

            <TouchableOpacity
              style={styles.forgotWrapper}
              onPress={() => router.push("./forgot-password")}
            >
              <Text style={styles.forgotText}>Forgot password?</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.loginButton,
                isSubmitting && styles.buttonDisabled,
              ]}
              onPress={handleLogin}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <ActivityIndicator color={theme.colors.white} />
              ) : (
                <Text style={styles.loginButtonText}>Log in</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.registerButton}
              onPress={() => router.push("./register")}
              disabled={isSubmitting}
            >
              <Text style={styles.registerButtonText}>
                Register a new account
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.version}>Version 1.0.0</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: {
    flex: 1,
    backgroundColor: theme.colors.light,
    width: "100%",
    height: "100%",
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 24,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  logoWrapper: {
    alignItems: "center",
    marginBottom: 20,
  },
  logo: {
    width: 90,
    height: 90,
  },
  brand: {
    fontSize: 26,
    fontWeight: "800",
    color: theme.colors.dark,
    marginTop: 8,
  },
  brandAccent: {
    color: theme.colors.warning,
  },
  brandTagline: {
    fontSize: 11,
    fontWeight: "600",
    color: theme.colors.secondaryText,
    letterSpacing: 1,
    marginTop: 2,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: theme.colors.primary,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    color: theme.colors.secondaryText,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 28,
    lineHeight: 18,
  },
  form: {
    width: "100%",
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.colors.text,
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 10,
    backgroundColor: theme.colors.white,
    paddingHorizontal: 14,
    height: 50,
    marginBottom: 18,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: theme.colors.text,
  },
  errorText: {
    color: theme.colors.error,
    fontSize: 13,
    marginTop: -8,
    marginBottom: 16,
    textAlign: "center",
  },
  forgotWrapper: {
    alignSelf: "center",
    marginBottom: 24,
    marginTop: -4,
  },
  forgotText: {
    fontSize: 13,
    fontWeight: "600",
    color: theme.colors.primary,
  },
  loginButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: 10,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  loginButtonText: {
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: "600",
  },
  registerButton: {
    backgroundColor: theme.colors.white,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: 10,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
  },
  registerButtonText: {
    color: theme.colors.primary,
    fontSize: 15,
    fontWeight: "600",
  },
  version: {
    textAlign: "center",
    fontSize: 11,
    fontWeight: "600",
    color: theme.colors.text,
    marginTop: 24,
  },
});



