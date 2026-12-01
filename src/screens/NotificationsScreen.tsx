import { theme } from "../theme";
import { SafeBottomBar } from "../components/SafeBottomBar";
import { Ionicons } from "@expo/vector-icons";
import {
    ImageBackground,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

const updates = [
  {
    icon: "megaphone-outline",
    tone: "blue",
    label: "CAMPUS UPDATE",
    title: "Welcome to UCUNav",
    body: "Explore campus buildings, facilities and services from one place.",
    time: "Today",
    unread: true,
  },
  {
    icon: "business-outline",
    tone: "green",
    label: "CAMPUS GUIDE",
    title: "Campus directory is ready",
    body: "Browse locations across the UCU main campus and save your frequently visited places.",
    time: "Yesterday",
    unread: false,
  },
  {
    icon: "accessibility-outline",
    tone: "gold",
    label: "ACCESSIBILITY",
    title: "Personalize your route preferences",
    body: "Set accessibility preferences to make campus information easier to navigate.",
    time: "This week",
    unread: false,
  },
];

export default function NotificationsScreen() {
  return (
    <View style={styles.screen}>
      <ImageBackground
        source={require("../../assets/images/bg.webp")}
        style={styles.background}
        imageStyle={styles.backgroundImage}
        resizeMode="cover"
      >
        <View style={styles.backgroundWash} />
        <View style={styles.header}>
          <View style={styles.titleBlock}>
            <Text style={styles.eyebrow}>CAMPUS BULLETIN</Text>
            <Text style={styles.title}>Notifications</Text>
          </View>
          <View style={styles.headerIcon}>
            <Ionicons name="notifications-outline" size={20} color={theme.colors.primary} />
          </View>
        </View>

        <View style={styles.summary}>
          <View style={styles.summaryIcon}>
            <Ionicons name="notifications" size={20} color={theme.colors.white} />
          </View>
          <View style={styles.summaryCopy}>
            <Text style={styles.summaryTitle}>Campus, at a glance</Text>
            <Text style={styles.summaryBody}>
              Updates and useful information from UCU.
            </Text>
          </View>
          <View style={styles.countPill}>
            <Text style={styles.countText}>03</Text>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Latest updates</Text>
          <Text style={styles.sectionMeta}>3 items</Text>
        </View>

        <ScrollView
          contentContainerStyle={styles.feed}
          showsVerticalScrollIndicator={false}
        >
          {updates.map((update) => (
            <View
              key={update.title}
              style={[styles.card, update.unread && styles.cardUnread]}
            >
              <View
                style={[
                  styles.updateIcon,
                  update.tone === "green"
                    ? styles.iconGreen
                    : update.tone === "gold"
                      ? styles.iconGold
                      : styles.iconBlue,
                ]}
              >
                <Ionicons
                  name={update.icon as any}
                  size={20}
                  color={
                    update.tone === "green"
                      ? theme.colors.success
                      : update.tone === "gold"
                        ? theme.colors.warning
                        : theme.colors.primary
                  }
                />
              </View>
              <View style={styles.cardCopy}>
                <View style={styles.cardMetaRow}>
                  <Text style={styles.category}>{update.label}</Text>
                  <Text style={styles.time}>{update.time}</Text>
                </View>
                <Text style={styles.cardTitle}>{update.title}</Text>
                <Text style={styles.cardBody}>{update.body}</Text>
              </View>
              {update.unread && <View style={styles.unreadDot} />}
            </View>
          ))}
          <View style={styles.footerNote}>
            <Ionicons
              name="checkmark-circle-outline"
              size={17}
              color={theme.colors.secondaryText}
            />
            <Text style={styles.footerText}>
              Youâ€™re up to date with campus information.
            </Text>
          </View>
        </ScrollView>

        <SafeBottomBar style={styles.bottomNav}>
          <View style={styles.navItem}>
            <Ionicons name="home-outline" size={20} color={theme.colors.secondaryText} />
            <Text style={styles.navText}>Home</Text>
          </View>
          <View style={styles.navItem}>
            <Ionicons name="map-outline" size={20} color={theme.colors.secondaryText} />
            <Text style={styles.navText}>Map</Text>
          </View>
          <View style={styles.navItem}>
            <Ionicons name="search-outline" size={20} color={theme.colors.secondaryText} />
            <Text style={styles.navText}>Search</Text>
          </View>
          <View style={styles.navItem}>
            <Ionicons name="notifications" size={20} color={theme.colors.primary} />
            <Text style={styles.navActive}>Updates</Text>
          </View>
          <View style={styles.navItem}>
            <Ionicons name="person-outline" size={20} color={theme.colors.secondaryText} />
            <Text style={styles.navText}>Profile</Text>
          </View>
        </SafeBottomBar>
      </ImageBackground>
    </View>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  background: { flex: 1, paddingTop: 48 },
  backgroundImage: { opacity: 0.1 },
  backgroundWash: {
    ...StyleSheet.absoluteFill,
    backgroundColor: theme.colors.background,
  },
  header: {
    width: "92%",
    maxWidth: 760,
    alignSelf: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 17,
  },
  titleBlock: { flex: 1 },
  eyebrow: {
    color: theme.colors.secondaryText,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.1,
  },
  title: { color: theme.colors.text, fontSize: 25, fontWeight: "800", marginTop: 3 },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: theme.colors.light,
    alignItems: "center",
    justifyContent: "center",
  },
  summary: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    marginHorizontal: 0,
    marginBottom: 22,
    padding: 15,
    borderRadius: 18,
    backgroundColor: theme.colors.primary,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    shadowColor: theme.colors.text,
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 4,
  },
  summaryIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: theme.colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryCopy: { flex: 1 },
  summaryTitle: { color: theme.colors.white, fontSize: 14, fontWeight: "800" },
  summaryBody: { color: theme.colors.light, fontSize: 11, lineHeight: 16, marginTop: 3 },
  countPill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.warning,
  },
  countText: { color: theme.colors.warning, fontSize: 11, fontWeight: "900" },
  sectionHeader: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    paddingHorizontal: 21,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sectionTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "800" },
  sectionMeta: { color: theme.colors.secondaryText, fontSize: 11, fontWeight: "600" },
  feed: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingBottom: 18,
  },
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
    marginBottom: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: theme.colors.white,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  cardUnread: { borderColor: theme.colors.light, backgroundColor: theme.colors.white },
  updateIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBlue: { backgroundColor: theme.colors.light },
  iconGreen: { backgroundColor: theme.colors.light },
  iconGold: { backgroundColor: theme.colors.light },
  cardCopy: { flex: 1 },
  cardMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 5,
  },
  category: {
    color: theme.colors.secondaryText,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.7,
    flexShrink: 1,
  },
  time: { color: theme.colors.secondaryText, fontSize: 10 },
  cardTitle: {
    color: theme.colors.text,
    fontSize: 14,
    fontWeight: "800",
    marginBottom: 4,
  },
  cardBody: { color: theme.colors.secondaryText, fontSize: 12, lineHeight: 18 },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.warning,
    marginTop: 4,
  },
  footerNote: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 16,
  },
  footerText: { color: theme.colors.secondaryText, fontSize: 11, textAlign: "center" },
  bottomNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    backgroundColor: theme.colors.white,
    borderTopWidth: 1,
    borderColor: theme.colors.border,
    paddingTop: 8,
    paddingBottom: 12,
  },
  navItem: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3 },
  navText: { color: theme.colors.secondaryText, fontSize: 9, fontWeight: "600" },
  navActive: { color: theme.colors.primary, fontSize: 9, fontWeight: "800" },
});


