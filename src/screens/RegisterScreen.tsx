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
import { register } from "../api/auth";
import { saveSession } from "../utils/authStorage";

type AccountType = "student" | "visitor";

export default function RegisterScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [accountType, setAccountType] = useState<AccountType>("student");
  const [fullName, setFullName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleRegister = async () => {
    if (!fullName.trim() || !studentId.trim() || !email.trim() || !password) {
      setErrorMessage("Please fill in all fields.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Passwords don't match.");
      return;
    }

    setErrorMessage("");
    setIsSubmitting(true);
    try {
      const auth = await register({
        fullName: fullName.trim(),
        identifier: studentId.trim(),
        email: email.trim(),
        password,
        accountType,
      });
      await saveSession(auth);
      router.replace("/home");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Registration failed. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ImageBackground
      source={require("../../assets/images/register_bg.webp")}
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
              paddingTop: Math.max(16, insets.top + 8),
              paddingBottom: Math.max(32, insets.bottom + 24),
            },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <Ionicons name="arrow-back" size={22} color={theme.colors.text} />
          </TouchableOpacity>

          <View style={styles.logoWrapper}>
            <Image
              source={require("../../assets/images/ucu_logo.webp")}
              style={styles.logo}
              resizeMode="cover"
            />
          </View>

          <Text style={styles.title}>Create Account</Text>
          <Text style={styles.subtitle}>
            Fill in the details to get started
          </Text>

          <View style={styles.form}>
            <Text style={styles.label}>I am a</Text>
            <View style={styles.toggleRow}>
              <TouchableOpacity
                style={[
                  styles.toggleOption,
                  accountType === "student" && styles.toggleOptionActive,
                ]}
                onPress={() => setAccountType("student")}
                disabled={isSubmitting}
              >
                <Text
                  style={[
                    styles.toggleText,
                    accountType === "student" && styles.toggleTextActive,
                  ]}
                >
                  Student
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.toggleOption,
                  accountType === "visitor" && styles.toggleOptionActive,
                ]}
                onPress={() => setAccountType("visitor")}
                disabled={isSubmitting}
              >
                <Text
                  style={[
                    styles.toggleText,
                    accountType === "visitor" && styles.toggleTextActive,
                  ]}
                >
                  Visitor
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Full Name</Text>
            <View style={styles.inputWrapper}>
              <Ionicons
                name="person-outline"
                size={18}
                color={theme.colors.secondaryText}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="Enter your full name"
                placeholderTextColor={theme.colors.secondaryText}
                value={fullName}
                onChangeText={setFullName}
                autoCapitalize="words"
                editable={!isSubmitting}
              />
            </View>

            <Text style={styles.label}>
              {accountType === "student" ? "Student ID" : "Visitor ID"}
            </Text>
            <View style={styles.inputWrapper}>
              <Ionicons
                name="card-outline"
                size={18}
                color={theme.colors.secondaryText}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder={
                  accountType === "student"
                    ? "Enter your student ID"
                    : "Enter your visitor ID"
                }
                placeholderTextColor={theme.colors.secondaryText}
                value={studentId}
                onChangeText={setStudentId}
                autoCapitalize="characters"
                editable={!isSubmitting}
              />
            </View>

            <Text style={styles.label}>Email Address</Text>
            <View style={styles.inputWrapper}>
              <Ionicons
                name="mail-outline"
                size={18}
                color={theme.colors.secondaryText}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="Enter your email address"
                placeholderTextColor={theme.colors.secondaryText}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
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
                placeholder="Create a password"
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

            <Text style={styles.label}>Confirm Password</Text>
            <View style={styles.inputWrapper}>
              <Ionicons
                name="lock-closed-outline"
                size={18}
                color={theme.colors.secondaryText}
                style={styles.inputIcon}
              />
              <TextInput
                style={styles.input}
                placeholder="Confirm your password"
                placeholderTextColor={theme.colors.secondaryText}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showConfirmPassword}
                editable={!isSubmitting}
              />
              <TouchableOpacity
                onPress={() => setShowConfirmPassword((prev) => !prev)}
              >
                <Ionicons
                  name={showConfirmPassword ? "eye-outline" : "eye-off-outline"}
                  size={18}
                  color={theme.colors.secondaryText}
                />
              </TouchableOpacity>
            </View>

            {errorMessage ? (
              <ErrorBanner message={errorMessage} onRetry={() => void handleRegister()} />
            ) : null}

            <TouchableOpacity
              style={[
                styles.registerButton,
                isSubmitting && styles.buttonDisabled,
              ]}
              onPress={handleRegister}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <ActivityIndicator color={theme.colors.white} />
              ) : (
                <Text style={styles.registerButtonText}>Register</Text>
              )}
            </TouchableOpacity>

            <View style={styles.loginRow}>
              <Text style={styles.loginText}>Already have an account? </Text>
              <TouchableOpacity
                onPress={() => router.push("/login")}
                disabled={isSubmitting}
              >
                <Text style={styles.loginLink}>Login</Text>
              </TouchableOpacity>
            </View>
          </View>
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
    paddingTop: 16,
    paddingBottom: 32,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    backgroundColor: theme.colors.background,
  },
  backButton: {
    width:  44,
    height:  44,
    justifyContent: "center",
  },
  logoWrapper: {
    alignItems: "center",
    marginTop: 4,
    marginBottom: 12,
  },
  logo: {
    width: 64,
    height: 64,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: theme.colors.text,
  },
  subtitle: {
    fontSize: 14,
    color: theme.colors.secondaryText,
    marginTop: 4,
    marginBottom: 24,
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
  toggleRow: {
    flexDirection: "row",
    backgroundColor: theme.colors.background,
    borderRadius: 10,
    padding: 4,
    marginBottom: 18,
  },
  toggleOption: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: "center",
  },
  toggleOptionActive: {
    backgroundColor: theme.colors.primary,
  },
  toggleText: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.colors.secondaryText,
  },
  toggleTextActive: {
    color: theme.colors.white,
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
  registerButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: 10,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    marginBottom: 20,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  registerButtonText: {
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: "600",
  },
  loginRow: {
    flexDirection: "row",
    justifyContent: "center",
  },
  loginText: {
    fontSize: 13,
    color: theme.colors.secondaryText,
  },
  loginLink: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.colors.primary,
  },
});



