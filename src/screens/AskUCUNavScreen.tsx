import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { askUCUNav } from "../api/askUCUNav";
import { EmptyState } from "../components/EmptyState";
import { ErrorBanner } from "../components/ErrorBanner";
import { LoadingState } from "../components/LoadingState";
import { SafeBottomBar } from "../components/SafeBottomBar";
import { theme } from "../theme";
import { getToken } from "../utils/authStorage";

type Exchange = { id: string; question: string; answer: string };
type AskFailure = { question: string; message: string; rateLimited: boolean };

export default function AskUCUNavScreen() {
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [failure, setFailure] = useState<AskFailure | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const listRef = useRef<FlatList<Exchange>>(null);
  const nextId = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 40);
    return () => clearTimeout(timer);
  }, [exchanges, pendingQuestion, failure, isSubmitting]);

  const sendQuestion = async (value = question) => {
    const cleanQuestion = value.trim();
    if (!cleanQuestion || cleanQuestion.length > 400 || isSubmitting) return;

    setPendingQuestion(cleanQuestion);
    setFailure(null);
    setIsSubmitting(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Your session has expired. Please sign in again.");
      const response = await askUCUNav(cleanQuestion, token);
      setExchanges((current) => [...current, {
        id: String(++nextId.current),
        question: cleanQuestion,
        answer: response.answer,
      }]);
      setPendingQuestion(null);
      setQuestion("");
    } catch (error) {
      const requestError = error as Error & { status?: number };
      setFailure({
        question: cleanQuestion,
        message: requestError.message || "Could not get an answer. Please try again.",
        rateLimited: requestError.status === 429,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderExchange = ({ item }: { item: Exchange }) => (
    <View style={styles.exchange}>
      <View style={styles.questionRow}>
        <View style={styles.questionBubble}><Text style={styles.questionText}>{item.question}</Text></View>
      </View>
      <View style={styles.answerRow}>
        <View style={styles.answerIcon}><Ionicons name="sparkles-outline" size={16} color={theme.colors.primary} /></View>
        <View style={styles.answerBubble}><Text style={styles.answerText}>{item.answer}</Text></View>
      </View>
    </View>
  );

  const listFooter = (
    <View style={styles.listFooter}>
      {pendingQuestion ? (
        <View style={styles.questionRow}>
          <View style={styles.questionBubble}><Text style={styles.questionText}>{pendingQuestion}</Text></View>
        </View>
      ) : null}
      {isSubmitting ? <LoadingState message="Ask UCUNav is thinking..." style={styles.loading} /> : null}
      {failure?.rateLimited ? (
        <View style={styles.rateBanner} accessibilityRole="alert">
          <View style={styles.rateCopy}>
            <Text style={styles.rateMessage}>{failure.message}</Text>
            <Text style={styles.rateHint}>You can retry after a short wait.</Text>
          </View>
          <TouchableOpacity style={styles.rateRetry} onPress={() => void sendQuestion(failure.question)} accessibilityRole="button">
            <Text style={styles.rateRetryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : failure ? (
        <ErrorBanner message={failure.message} onRetry={() => void sendQuestion(failure.question)} />
      ) : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Go back">
            <Ionicons name="chevron-back" size={23} color={theme.colors.text} />
          </TouchableOpacity>
          <View style={styles.headerCopy}>
            <Text style={styles.title}>Ask UCUNav</Text>
            <Text style={styles.subtitle}>Answers from campus information</Text>
          </View>
          <View style={styles.headerIcon}><Ionicons name="sparkles-outline" size={20} color={theme.colors.primary} /></View>
        </View>

        <FlatList
          ref={listRef}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          data={exchanges}
          keyExtractor={(item) => item.id}
          renderItem={renderExchange}
          ListEmptyComponent={pendingQuestion ? null : <EmptyState icon="chatbubbles-outline" title="Ask about UCUNav" message="Ask about campus buildings, facilities, or help topics. Answers use information in the campus directory." />}
          ListFooterComponent={listFooter}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          showsVerticalScrollIndicator={false}
        />

        <View style={styles.composer}>
          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={question}
              onChangeText={setQuestion}
              placeholder="Ask a campus question..."
              placeholderTextColor={theme.colors.secondaryText}
              multiline
              maxLength={400}
              editable={!isSubmitting}
              returnKeyType="send"
              onSubmitEditing={() => void sendQuestion()}
              accessibilityLabel="Ask UCUNav question"
            />
            <TouchableOpacity
              style={[styles.sendButton, (!question.trim() || isSubmitting) && styles.sendDisabled]}
              onPress={() => void sendQuestion()}
              disabled={!question.trim() || isSubmitting}
              accessibilityRole="button"
              accessibilityLabel="Send question"
            >
              <Ionicons name="send" size={18} color={theme.colors.white} />
            </TouchableOpacity>
          </View>
          <Text style={styles.counter}>{question.length}/400 characters</Text>
        </View>

        <SafeBottomBar style={styles.bottomBar}>
          <TouchableOpacity style={styles.navItem} onPress={() => router.replace("/home" as never)}>
            <Ionicons name="home-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.navLabel}>Home</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem} onPress={() => router.push("/map" as never)}>
            <Ionicons name="map-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.navLabel}>Map</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem} onPress={() => router.push("/map?locate=true" as never)}>
            <Ionicons name="locate-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.navLabel}>Locate</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem} onPress={() => router.push("/search" as never)}>
            <Ionicons name="search-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.navLabel}>Search</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem} onPress={() => router.push("/profile" as never)}>
            <Ionicons name="person-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.navLabel}>Profile</Text>
          </TouchableOpacity>
        </SafeBottomBar>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  safeArea: { flex: 1, backgroundColor: theme.colors.background },
  header: { minHeight: 68, paddingHorizontal: 16, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: theme.colors.white, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  backButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headerCopy: { flex: 1, minWidth: 0 },
  title: { color: theme.colors.text, fontSize: 19, fontWeight: "800" },
  subtitle: { color: theme.colors.secondaryText, fontSize: 11, marginTop: 3 },
  headerIcon: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: theme.colors.light },
  list: { flex: 1, minHeight: 0 },
  listContent: { flexGrow: 1, paddingHorizontal: 16, paddingVertical: 16 },
  exchange: { gap: 10, marginBottom: 16 },
  questionRow: { alignItems: "flex-end" },
  questionBubble: { maxWidth: "86%", paddingHorizontal: 14, paddingVertical: 11, borderRadius: 17, borderBottomRightRadius: 5, backgroundColor: theme.colors.primary },
  questionText: { color: theme.colors.white, fontSize: 14, lineHeight: 20 },
  answerRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  answerIcon: { width: 30, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: theme.colors.light },
  answerBubble: { maxWidth: "88%", flexShrink: 1, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 17, borderBottomLeftRadius: 5, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.white },
  answerText: { color: theme.colors.text, fontSize: 14, lineHeight: 21 },
  listFooter: { gap: 10, marginTop: 4 },
  loading: { alignItems: "flex-start", paddingHorizontal: 4, paddingVertical: 8 },
  rateBanner: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: "#FDE68A", backgroundColor: "#FFFBEB" },
  rateCopy: { flex: 1, minWidth: 0 },
  rateMessage: { color: "#92400E", fontSize: 12, fontWeight: "700", lineHeight: 17 },
  rateHint: { color: "#A16207", fontSize: 11, marginTop: 3 },
  rateRetry: { minHeight: 44, justifyContent: "center", paddingHorizontal: 11 },
  rateRetryText: { color: "#92400E", fontSize: 12, fontWeight: "800" },
  composer: { marginHorizontal: 12, marginBottom: 10, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.white },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  input: { flex: 1, minHeight: 44, maxHeight: 104, paddingHorizontal: 12, paddingTop: 11, paddingBottom: 9, borderRadius: 12, backgroundColor: theme.colors.background, color: theme.colors.text, fontSize: 14, lineHeight: 19 },
  sendButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 13, backgroundColor: theme.colors.primary },
  sendDisabled: { opacity: 0.5 },
  counter: { marginTop: 5, marginRight: 3, color: theme.colors.secondaryText, fontSize: 10, textAlign: "right" },
  bottomBar: { height: 68, flexDirection: "row", alignItems: "center", justifyContent: "space-around", backgroundColor: theme.colors.white, borderTopWidth: 1, borderColor: theme.colors.border },
  navItem: { flex: 1, minHeight: 54, alignItems: "center", justifyContent: "center", gap: 2 },
  navLabel: { color: theme.colors.secondaryText, fontSize: 9, textAlign: "center" },
});