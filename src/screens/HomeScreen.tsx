import { Image as ExpoImage } from "expo-image";
import { theme } from "../theme";
import { SafeBottomBar } from "../components/SafeBottomBar";
import { EmptyState } from "../components/EmptyState";
import { ErrorBanner } from "../components/ErrorBanner";
import { LoadingState } from "../components/LoadingState";

import { PlaceSuggestions, PlaceSuggestion } from "../components/PlaceSuggestions";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { Building, getBuildings } from "../api/buildings";
import { addRecentSearch, Announcement, Favorite, Facility, getAnnouncements, getFacilities, getFavorites, getRecentSearches, RecentSearch } from "../api/studentFeatures";
import { getStoredUser, getToken } from "../utils/authStorage";
import { formatDistance, haversineMeters } from "../utils/geo";
import { useCampusLocation } from "../utils/useCampusLocation";
import { useAccessibilityPreferences } from "../utils/useAccessibilityPreferences";

// Announcements are loaded from the announcements table through the API.

type QuickAccessItem = {
  key: string;
  label: string;
  sublabel: string;
  icon: string;
  route: string;
  highlighted?: boolean;
};

const QUICK_ACCESS: QuickAccessItem[] = [
  {
    key: "map",
    label: "Campus Map",
    sublabel: "View 2D Map",
    icon: "map-outline",
    route: "/map",
  },
  {
    key: "search",
    label: "Search",
    sublabel: "Find Facilities",
    icon: "search-outline",
    route: "/search",
  },
  {
    key: "accessibility",
    label: "Accessibility",
    sublabel: "Preferences",
    icon: "accessibility-outline",
    route: "/accessibility",
  },
  {
    key: "favorites",
    label: "Favorites",
    sublabel: "Saved places",
    icon: "star-outline",
    route: "/favorites",
    highlighted: true,
  },
];

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}


function PreviewSkeleton({ count = 2 }: { count?: number }) {
  return (
    <View style={styles.previewSkeletonList}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.previewSkeletonRow}>
          <View style={styles.previewSkeletonIcon} />
          <View style={styles.previewSkeletonText}>
            <View style={styles.previewSkeletonTitle} />
            <View style={styles.previewSkeletonSubtitle} />
          </View>
        </View>
      ))}
    </View>
  );
}

function NearbyBuildingImage({ imageUrl }: { imageUrl: string | null }) {
  const [failed, setFailed] = useState(false);
  const uri = imageUrl?.trim();
  return (
    <View style={styles.nearbyImagePlaceholder}>
      {uri && !failed ? (
        <ExpoImage
          source={{ uri }}
          style={styles.nearbyImage}
          contentFit="cover"
          transition={150}
          onError={() => setFailed(true)}
        />
      ) : (
        <Ionicons name="image-outline" size={28} color={theme.colors.border} />
      )}
    </View>
  );
}
export default function HomeScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const compact = height < 700;
  const horizontalInset = Math.max(16, Math.min(24, width * 0.055));
  const nearbyCardWidth = Math.min(width * 0.42, 168);
  const { coordinate, startTracking, error: locationError, openSettings } = useCampusLocation();
  const { preferences: accessibilityPreferences } = useAccessibilityPreferences();
  const prioritizeAccessible = accessibilityPreferences.preferAccessiblePathways
    || accessibilityPreferences.preferRamps
    || accessibilityPreferences.accessibleEntrances;

  const [firstName, setFirstName] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchHint, setSearchHint] = useState("");
  const [suggestionBusy, setSuggestionBusy] = useState("");
  const [suggestionError, setSuggestionError] = useState("");
  const [nearbyBuildings, setNearbyBuildings] = useState<Building[]>([]);
  const [isLoadingBuildings, setIsLoadingBuildings] = useState(true);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [recentSearches, setRecentSearches] = useState<RecentSearch[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [homeError, setHomeError] = useState("");
  const [homeRetry, setHomeRetry] = useState(0);

  useEffect(() => { void startTracking(); }, [startTracking]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const user = await getStoredUser().catch(() => null);
      if (active && user?.fullName) setFirstName(user.fullName.split(" ")[0]);
      const token = await getToken();
      if (!active) return;
      if (!token) {
        setIsLoadingBuildings(false);
        return;
      }
      setIsLoadingBuildings(true);
      setHomeError("");
      try {
        const [items, updates, savedPlaces, searches, places] = await Promise.all([
          getBuildings(token),
          getAnnouncements(token),
          getFavorites(token),
          getRecentSearches(token),
          getFacilities(token),
        ]);
        if (!active) return;
        setNearbyBuildings(items);
        setAnnouncements(updates.slice(0, 2));
        setFavorites(savedPlaces);
        setRecentSearches(searches.slice(0, 5));
        setFacilities(places);
      } catch (error) {
        setHomeError(error instanceof Error ? error.message : "Could not load campus information.");
      } finally {
        if (active) setIsLoadingBuildings(false);
      }
    })();
    return () => { active = false; };
  }, [homeRetry]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const suggestionItems: PlaceSuggestion[] = [
    ...nearbyBuildings.map((item) => ({ id: item.id, type: "building" as const, name: item.name, category: item.category })),
    ...facilities.map((item) => ({ id: item.id, type: "facility" as const, name: item.name, category: item.category, buildingId: item.buildingId, buildingName: nearbyBuildings.find((building) => building.id === item.buildingId)?.name ?? null })),
  ];

  const nearestBuildings = useMemo(() => {
    if (!coordinate) return [...nearbyBuildings].sort((a, b) => prioritizeAccessible ? Number(b.accessible) - Number(a.accessible) : 0).slice(0, 4);
    const withDistance = nearbyBuildings
      .filter((building) => building.latitude != null && building.longitude != null)
      .map((building) => ({
        building,
        distance: haversineMeters(coordinate, {
          latitude: Number(building.latitude),
          longitude: Number(building.longitude),
        }),
      }))
      .sort((a, b) => (prioritizeAccessible ? Number(b.building.accessible) - Number(a.building.accessible) : 0) || a.distance - b.distance);
    return withDistance.length ? withDistance.slice(0, 4).map((item) => item.building) : nearbyBuildings.slice(0, 4);
  }, [coordinate, nearbyBuildings, prioritizeAccessible]);

  const distanceFor = (building: Building) => {
    if (building.latitude == null || building.longitude == null) return "Distance unavailable";
    if (!coordinate) return locationError ? "Location unavailable" : "Getting distance…";
    return formatDistance(haversineMeters(coordinate, {
      latitude: Number(building.latitude), longitude: Number(building.longitude),
    }));
  };

  const favoriteName = (favorite: Favorite) => {
    if (favorite.targetType === "building") return nearbyBuildings.find((item) => item.id === favorite.targetId)?.name || "Saved building";
    if (favorite.targetType === "facility") return facilities.find((item) => item.id === favorite.targetId)?.name || "Saved facility";
    return "Saved route";
  };

  const openFavorite = (favorite: Favorite) => {
    if (favorite.targetType === "building" || favorite.targetType === "facility") {
      router.push({ pathname: "/facility/[id]", params: { id: String(favorite.targetId), type: favorite.targetType } } as never);
    } else router.push("/favorites" as never);
  };

  const openRecentSearch = (item: RecentSearch) => {
    setSearchFocused(false);
    if (item.targetId && item.targetType) router.push({ pathname: "/facility/[id]", params: { id: String(item.targetId), type: item.targetType } } as never);
    else router.push({ pathname: "/search", params: { q: item.queryText } } as never);
  };

  const openPlaceSuggestion = async (item: PlaceSuggestion) => {
    const key = `${item.type}-${item.id}`;
    setSuggestionBusy(key); setSuggestionError("");
    try {
      const token = await getToken();
      if (token) { const saved = await addRecentSearch(token, item.name, item.type, item.id); setRecentSearches((items) => [saved, ...items.filter((entry) => entry.id !== saved.id)].slice(0, 5)); }
    } catch (error) {
      setSuggestionError(error instanceof Error ? error.message : "Could not save this place.");
    } finally {
      setSuggestionBusy(""); setSearchFocused(false);
    }
    router.push({ pathname: "/facility/[id]", params: { id: String(item.id), type: item.type } } as never);
  };
  const handleSearchSubmit = () => {
    if (searchQuery.trim()) {
      setSearchFocused(false); setSearchHint("");
      router.push({
        pathname: "/search" as any,
        params: { q: searchQuery.trim() },
      } as any);
    } else {
      setSearchHint("Type a building or facility to search.");
      setSearchFocused(true);
    }
  };

  return (
    <View style={styles.flex}>
      <ScrollView
        style={styles.homeScroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={[styles.header, { paddingTop: compact ? 34 : 48, paddingHorizontal: horizontalInset }]}>
          <ExpoImage source={require("../../assets/images/homepage_header_bg.svg")} style={StyleSheet.absoluteFill} contentFit="cover" pointerEvents="none" />
          <View style={styles.headerTopRow}>
            <View style={styles.flex2}>
              <Image
                style={styles.logo}
                source={require("../../assets/images/ucu_logo.webp")}
              />
              <View>
                <Text style={styles.brand}>
                  UCU<Text style={styles.brandAccent}>Nav</Text>
                </Text>
                <Text style={styles.brandTagline}>
                  Navigate UCU with confidence
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.bellButton}
              onPress={() => router.push("/notifications" as any)}
            >
              <Ionicons
                name="megaphone-outline"
                size={22}
                color={theme.colors.primary}
              />
            </TouchableOpacity>
          </View>

          <Text style={styles.greeting}>
            {getGreeting()}
            {firstName ? `, ${firstName}` : ""}!
          </Text>
          <Text style={styles.greetingSubtitle}>
            Where do you want to go today?
          </Text>

          <View style={styles.searchWrapper}>
            <Ionicons name="search" size={18} color={theme.colors.secondaryText} style={styles.searchIcon} />
            <TextInput style={styles.searchInput} placeholder="Search buildings, offices, facilities..." placeholderTextColor={theme.colors.secondaryText} value={searchQuery} onChangeText={(value) => { setSearchQuery(value); setSearchHint(""); }} onFocus={() => setSearchFocused(true)} onSubmitEditing={handleSearchSubmit} returnKeyType="search" />
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Search" activeOpacity={0.7} onPress={handleSearchSubmit} style={styles.homeSearchButton}><Ionicons name="arrow-forward" size={19} color={theme.colors.primary} /></TouchableOpacity>
          </View>
          {!!searchHint && <Text style={styles.homeSearchHint}>{searchHint}</Text>}
          <PlaceSuggestions items={suggestionItems} recent={recentSearches} query={debouncedSearch} focused={searchFocused} busyKey={suggestionBusy} loading={isLoadingBuildings} recentLoading={isLoadingBuildings} onSelectPlace={(item) => void openPlaceSuggestion(item)} onSelectRecent={openRecentSearch} />
          {!!suggestionError && <ErrorBanner message={suggestionError} onRetry={() => setSuggestionError("")} />}
        </View>

        {/* Quick Access */}
        <View style={[styles.section, { paddingHorizontal: horizontalInset }]}>
          <Text style={styles.sectionTitle}>Quick Access</Text>
          <View style={styles.quickAccessRow}>
            {QUICK_ACCESS.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={styles.quickAccessCard}
                onPress={() => router.push(item.route as any)}
              >
                <View
                  style={[
                    styles.quickAccessIconWrap,
                    item.highlighted && styles.quickAccessIconWrapActive,
                  ]}
                >
                  <Ionicons
                    name={item.icon as any}
                    size={20}
                    color={item.highlighted ? theme.colors.white : theme.colors.primary}
                  />
                </View>
                <Text style={styles.quickAccessLabel}>{item.label}</Text>
                <Text style={styles.quickAccessSublabel}>{item.sublabel}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity
            style={styles.askAssistantCard}
            onPress={() => router.push("/ask-ucunav" as never)}
            accessibilityRole="button"
          >
            <View style={styles.askAssistantIcon}>
              <Ionicons name="sparkles-outline" size={20} color={theme.colors.primary} />
            </View>
            <View style={styles.askAssistantCopy}>
              <Text style={styles.askAssistantTitle}>Ask UCUNav</Text>
              <Text style={styles.askAssistantSubtitle}>Get answers about campus buildings, facilities, and help topics</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.secondaryText} />
          </TouchableOpacity>
        </View>
        {/* Nearby distances use device GPS and buildings' latitude/longitude fields. */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Nearby You</Text>
            <TouchableOpacity onPress={() => void startTracking()} style={styles.locationAction}>
              <Ionicons name="locate-outline" size={15} color={theme.colors.primary} />
              <Text style={styles.viewAllText}>Use location</Text>
            </TouchableOpacity>
          </View>

          {!!homeError && <ErrorBanner message={homeError} onRetry={() => setHomeRetry((value) => value + 1)} />}
          {!!locationError && <ErrorBanner message={locationError.message} onRetry={() => void startTracking()} actionLabel={locationError.action === "settings" ? "Open Settings" : undefined} onAction={locationError.action === "settings" ? () => void openSettings() : undefined} />}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.nearbyScroll}
            contentContainerStyle={[styles.nearbyContent, { paddingHorizontal: horizontalInset }]}
          >
            {isLoadingBuildings ? (
              <View style={styles.nearbySkeletonRow}>{[0, 1].map((item) => <View key={item} style={[styles.nearbySkeletonCard, { width: nearbyCardWidth }]} />)}</View>
            ) : nearestBuildings.length === 0 ? (
              <EmptyState title="No buildings yet" message="Campus building information will appear here." />
            ) : (
              nearestBuildings.map((building) => (
                <TouchableOpacity
                  key={building.id}
                  style={[styles.nearbyCard, { width: nearbyCardWidth }]}
                  onPress={() =>
                    router.push({
                      pathname: "/facility/[id]",
                      params: { id: String(building.id), type: "building" },
                    } as any)
                  }
                >
                  <NearbyBuildingImage key={String(building.id) + ":" + (building.imageUrl || "")} imageUrl={building.imageUrl} />

                  <View style={styles.nearbyLabelBar}>
                    <Text style={styles.nearbyName} numberOfLines={1}>
                      {building.name}
                    </Text>
                    <Text style={styles.nearbyCategory} numberOfLines={1}>
                      {building.category || "Building"}
                    </Text>
                    {prioritizeAccessible && <Text style={[styles.accessibilityBadge, { color: building.accessible ? theme.colors.success : theme.colors.warning }]}>{building.accessible ? "Accessible" : "Not marked accessible"}</Text>}
                  </View>
                  <View style={styles.nearbyDistanceRow}>
                    <Ionicons
                      name="navigate"
                      size={15}
                      color={theme.colors.primary}
                    />
                    <Text style={styles.nearbyDistanceText}>{distanceFor(building)}</Text>
                  </View>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </View>

        {/* Announcements */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Announcements</Text>
            <TouchableOpacity
              style={styles.previewAction}
              onPress={() => router.push("/announcements" as any)}
            >
              <Text style={styles.viewAllText}>View all </Text>
            </TouchableOpacity>
          </View>

          {isLoadingBuildings ? <PreviewSkeleton count={2} /> : announcements.map((announcement) => (
            <View key={announcement.id} style={styles.announcementCard}>
              <View style={styles.announcementIconWrap}>
                <Ionicons
                  name={announcement.important ? "alert" : "information"}
                  size={16}
                  color={theme.colors.white}
                />
              </View>
              <View style={styles.announcementTextWrap}>
                <Text style={styles.announcementTitle}>
                  {announcement.title}
                </Text>
                <Text style={styles.announcementDescription}>
                  {announcement.description}
                </Text>
              </View>
              <View style={styles.announcementDateBadge}>
                <Ionicons name="calendar-outline" size={14} color={theme.colors.primary} />
                <Text style={styles.announcementDateText}>
                  {announcement.eventDate
                    ? new Date(`${announcement.eventDate}T00:00:00`).getDate()
                    : "-"}
                </Text>
              </View>
            </View>
          ))}
          {!isLoadingBuildings && announcements.length === 0 && (
            <EmptyState icon="megaphone-outline" title="No announcements" message="Campus updates will appear here." />
          )}
        </View>

        <View style={[styles.section, { paddingHorizontal: horizontalInset }]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Favorites</Text>
            <TouchableOpacity style={styles.previewAction} onPress={() => router.push("/favorites" as never)}><Text style={styles.viewAllText}>View all</Text></TouchableOpacity>
          </View>
          {isLoadingBuildings ? <PreviewSkeleton count={2} /> : favorites.length ? (
            <View style={styles.previewList}>
              {favorites.slice(0, 3).map((favorite) => (
                <TouchableOpacity key={favorite.id} style={styles.previewRow} onPress={() => openFavorite(favorite)}>
                  <View style={styles.previewIcon}><Ionicons name={favorite.targetType === "pathway" ? "navigate-outline" : "heart-outline"} size={18} color={theme.colors.primary} /></View>
                  <View style={styles.previewText}><Text style={styles.previewTitle} numberOfLines={1}>{favoriteName(favorite)}</Text><Text style={styles.previewSubtitle} numberOfLines={1}>{favorite.targetType === "building" ? "Building" : favorite.targetType === "facility" ? "Facility" : "Saved route"}</Text></View>
                  <Ionicons name="chevron-forward" size={17} color={theme.colors.secondaryText} />
                </TouchableOpacity>
              ))}
            </View>
          ) : <EmptyState icon="heart-outline" title="No favorites yet" message="Save places to find them quickly here." actionLabel="Explore places" onAction={() => router.push("/search" as never)} />}
        </View>

        <View style={[styles.section, { paddingHorizontal: horizontalInset }]}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Recent Searches</Text>
            <TouchableOpacity style={styles.previewAction} onPress={() => router.push("/recent-searches" as never)}><Text style={styles.viewAllText}>View all</Text></TouchableOpacity>
          </View>
          {isLoadingBuildings ? <PreviewSkeleton count={2} /> : recentSearches.length ? (
            <View style={styles.previewList}>
              {recentSearches.map((item) => (
                <TouchableOpacity key={item.id} style={styles.previewRow} onPress={() => openRecentSearch(item)}>
                  <View style={styles.previewIcon}><Ionicons name="time-outline" size={18} color={theme.colors.primary} /></View>
                  <View style={styles.previewText}><Text style={styles.previewTitle} numberOfLines={1}>{item.queryText}</Text><Text style={styles.previewSubtitle} numberOfLines={1}>{item.targetType ? "Previous " + item.targetType : "Search again"}</Text></View>
                  <Ionicons name="search-outline" size={17} color={theme.colors.secondaryText} />
                </TouchableOpacity>
              ))}
            </View>
          ) : <EmptyState icon="time-outline" title="No recent searches" message="Places you search for will show up here." actionLabel="Search places" onAction={() => router.push("/search" as never)} />}
        </View>
      </ScrollView>

      {/* Bottom navigation */}
      <SafeBottomBar style={styles.bottomNav}>
        <TouchableOpacity
          style={styles.navItem}
          onPress={() => router.push("/home")}
        >
          <Ionicons name="home" size={22} color={theme.colors.primary} />
          <Text style={[styles.navLabel, styles.navLabelActive]}>Home</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => router.push("/map" as any)}
        >
          <Ionicons name="map-outline" size={22} color={theme.colors.secondaryText} />
          <Text style={styles.navLabel}>Map</Text>
        </TouchableOpacity>

        <View style={styles.navItem}>
          <TouchableOpacity
            style={styles.locateButton}
            onPress={() => router.push("/map?locate=true" as any)}
          >
            <Ionicons name="locate" size={22} color={theme.colors.white} />
          </TouchableOpacity>
          <Text style={styles.navLabel}>Locate me</Text>
        </View>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => router.push("/search" as any)}
        >
          <Ionicons name="search-outline" size={22} color={theme.colors.secondaryText} />
          <Text style={styles.navLabel}>Search</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          onPress={() => router.push("/profile" as any)}
        >
          <Ionicons name="person-outline" size={22} color={theme.colors.secondaryText} />
          <Text style={styles.navLabel}>Profile</Text>
        </TouchableOpacity>
      </SafeBottomBar>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 24,
  },
  homeScroll: { flex: 1 },

  header: {
    width: "100%",
    paddingBottom: 24,
    maxWidth: 900,
    alignSelf: "center",
    paddingTop: 56,
    paddingHorizontal: 20,
    backgroundColor: theme.colors.dark,
    overflow: "hidden",
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 14,
  },
  flex2: {
    flex: 1,
    flexDirection: "row",
  },
  logo: {
    width: 58,
    height: 58,
  },
  brand: {
    fontSize: 25,
    fontWeight: "800",
    color: theme.colors.white,
    marginLeft: 10,
  },
  brandAccent: {
    color: theme.colors.warning,
  },
  brandTagline: {
    fontSize: 13,
    color: theme.colors.white,
    marginTop: 2,
    marginLeft: 10,
  },
  bellButton: {
    width: 44,
    height: 44,
    borderRadius: 19,
    backgroundColor: theme.colors.light,
    alignItems: "center",
    justifyContent: "center",
  },
  greeting: {
    fontSize: 17,
    marginTop: 10,
    fontWeight: "700",
    color: theme.colors.white,
  },
  greetingSubtitle: {
    fontSize: 13,
    color: theme.colors.white,
    marginTop: 4,
    marginBottom: 18,
  },
  searchWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.white,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 46,
  },
  searchIcon: {
    marginRight: 8,
  },
  homeSearchButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  homeSearchHint: { color: theme.colors.white, fontSize: 11, marginTop: 6 },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: theme.colors.text,
  },

  section: {
    width: "100%",
    maxWidth: 820,
    alignSelf: "center",
    paddingHorizontal: 20,
  },

  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.colors.text,
    marginBottom: 12,
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: "600",
    color: theme.colors.primary,
  },

  quickAccessRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  quickAccessCard: {
    width: "23.5%",
    backgroundColor: theme.colors.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  askAssistantCard: {
    minHeight: 68,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.white,
  },
  askAssistantIcon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: theme.colors.light,
  },
  askAssistantCopy: { flex: 1, minWidth: 0 },
  askAssistantTitle: { color: theme.colors.text, fontSize: 13, fontWeight: "800" },
  askAssistantSubtitle: { color: theme.colors.secondaryText, fontSize: 11, lineHeight: 15, marginTop: 3 },  quickAccessIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: theme.colors.light,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  quickAccessIconWrapActive: {
    borderRadius: 18,
    backgroundColor: theme.colors.primary,
  },
  quickAccessLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: theme.colors.text,
    textAlign: "center",
  },
  quickAccessSublabel: {
    fontSize: 9,
    color: theme.colors.secondaryText,
    textAlign: "center",
    marginTop: 2,
  },

  locationAction: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 4 },
  previewAction: { minHeight: 44, justifyContent: "center", paddingHorizontal: 6 },
  nearbyScroll: { marginHorizontal: -20 },
  nearbyContent: { alignItems: "stretch" },
  nearbySkeletonRow: { flexDirection: "row", paddingHorizontal: 20, gap: 12 },
  nearbySkeletonCard: { height: 152, borderRadius: 12, backgroundColor: theme.colors.border },
  previewList: { gap: 8, marginBottom: 16 },
  previewRow: { minHeight: 56, flexDirection: "row", alignItems: "center", padding: 10, gap: 10, backgroundColor: theme.colors.white, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12 },
  previewIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.light },
  previewText: { flex: 1, minWidth: 0 },
  previewTitle: { color: theme.colors.text, fontSize: 13, fontWeight: "700" },
  previewSubtitle: { color: theme.colors.secondaryText, fontSize: 11, marginTop: 2 },
  previewSkeletonList: { gap: 8, marginBottom: 16 },
  previewSkeletonRow: { minHeight: 56, flexDirection: "row", alignItems: "center", padding: 10, gap: 10, borderRadius: 12, backgroundColor: theme.colors.white },
  previewSkeletonIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: theme.colors.border },
  previewSkeletonText: { flex: 1, gap: 7 },
  previewSkeletonTitle: { width: "55%", height: 10, borderRadius: 5, backgroundColor: theme.colors.border },
  previewSkeletonSubtitle: { width: "35%", height: 8, borderRadius: 4, backgroundColor: theme.colors.background },
  emptyText: {
    fontSize: 13,
    color: theme.colors.secondaryText,
  },
  nearbyCard: {
    marginRight: 12,
    backgroundColor: theme.colors.white,
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  nearbyImagePlaceholder: {
    height: 80,
    backgroundColor: theme.colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  nearbyImage: { width: "100%", height: 80 },

  nearbyLabelBar: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  nearbyName: {
    fontSize: 12,
    fontWeight: "700",
    color: theme.colors.white,
  },
  nearbyCategory: {
    fontSize: 10,
    color: theme.colors.white,
    marginTop: 1,
  },
  nearbyDistanceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginHorizontal: 8,
    marginVertical: 7,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: theme.colors.light,
  },
  accessibilityBadge: { fontSize: 9, fontWeight: "700", marginTop: 3 },
  nearbyDistanceText: {
    fontSize: 13,
    fontWeight: "800",
    color: theme.colors.dark,
  },

  announcementCard: {
    flexDirection: "row",
    backgroundColor: theme.colors.background,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    alignItems: "flex-start",
  },
  announcementIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    marginTop: 2,
  },
  announcementTextWrap: {
    flex: 1,
    marginRight: 8,
  },
  announcementTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.colors.text,
    marginBottom: 4,
  },
  announcementDescription: {
    fontSize: 12,
    color: theme.colors.secondaryText,
    lineHeight: 17,
  },
  announcementDateBadge: {
    alignItems: "center",
    backgroundColor: theme.colors.white,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  announcementDateText: {
    fontSize: 11,
    fontWeight: "700",
    color: theme.colors.primary,
    marginTop: 2,
  },

  bottomNav: {
    minHeight: 62,
    flexDirection: "row",
    backgroundColor: theme.colors.white,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingTop: 8,
    paddingBottom: 8,
    justifyContent: "space-around",
  },
  navItem: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  navLabel: {
    fontSize: 10,
    color: theme.colors.secondaryText,
    marginTop: 4,
  },
  navLabelActive: {
    color: theme.colors.primary,
    fontWeight: "700",
  },
  locateButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -24,
    shadowColor: theme.colors.primary,
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 4,
  },
});
























