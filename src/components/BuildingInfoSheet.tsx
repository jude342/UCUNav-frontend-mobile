import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, Image, Modal, PanResponder, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { getBuilding, type Building } from "../api/buildings";
import { Facility, getBuildingFacilities } from "../api/facilities";
import { Favorite, addFavorite, getFavorites, removeFavorite } from "../api/studentFeatures";
import { getPathways, getWaypoints, type Pathway, type Waypoint } from "../api/pathways";
import { getToken } from "../utils/authStorage";
import { formatDistance, haversineMeters, type Coordinate } from "../utils/geo";
import type { LocationIssue } from "../utils/useCampusLocation";
import { findCampusPath } from "../utils/pathwayRoute";
import type { MapPoint } from "../utils/geo";
import { useAccessibilityPreferences } from "../utils/useAccessibilityPreferences";
import { EmptyState } from "./EmptyState";
import { ErrorBanner } from "./ErrorBanner";
import { LoadingState } from "./LoadingState";
import { theme } from "../theme";

type RouteGraph = { waypoints: Waypoint[]; pathways: Pathway[] };
type Props = { buildingId: number | null; visible: boolean; onClose: () => void; campusBuildings: Building[]; userCoordinate: Coordinate | null; locationError: LocationIssue | null; onRequestLocation: () => Promise<void>; onRoutePreview: (buildingId: number, points: MapPoint[] | null, message: string, graph?: RouteGraph | null) => void };

const categoryIcon = (category: Facility["category"]) => {
  if (category === "office") return "briefcase-outline";
  if (category === "laboratory") return "flask-outline";
  if (category === "facility") return "grid-outline";
  return "location-outline";
};

export function BuildingInfoSheet({ buildingId, visible, onClose, campusBuildings, userCoordinate, locationError, onRequestLocation, onRoutePreview }: Props) {
  const router = useRouter();
  const { preferences } = useAccessibilityPreferences();
  const { height, width } = useWindowDimensions();
  const contentInset = Math.max(20, Math.min(28, width * 0.06));
  const buildingTitleSize = Math.max(20, Math.min(22, width * 0.058));
  const [building, setBuilding] = useState<Building | null>(null);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [favorite, setFavorite] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [directionsLoading, setDirectionsLoading] = useState(false);
  const [directionsPending, setDirectionsPending] = useState(false);
  const [directionsError, setDirectionsError] = useState("");
  const [directionsMessage, setDirectionsMessage] = useState("");
  const [routeSegments, setRouteSegments] = useState<Pathway[]>([]);
  const [routeGraph, setRouteGraph] = useState<{ waypoints: Waypoint[]; pathways: Pathway[] } | null>(null);
  const [routePreviewRequested, setRoutePreviewRequested] = useState(false);
  const [nearestWaypoint, setNearestWaypoint] = useState<Waypoint | null>(null);
  const [waypointDistance, setWaypointDistance] = useState<number | null>(null);
  const translateY = useRef(new Animated.Value(0)).current;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const load = useCallback(async () => {
    if (!buildingId) return;
    setLoading(true); setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in to view building details.");
      const [item, rooms, saved] = await Promise.all([
        getBuilding(token, buildingId),
        getBuildingFacilities(token, buildingId),
        getFavorites(token),
      ]);
      setBuilding(item);
      setFacilities([...rooms].sort((a, b) => (a.locationNote || "").localeCompare(b.locationNote || "") || a.name.localeCompare(b.name)));
      setFavorite(saved.some((entry: Favorite) => entry.targetType === "building" && entry.targetId === buildingId));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load this building.");
    } finally { setLoading(false); }
  }, [buildingId]);

  useEffect(() => {
    if (!visible || !buildingId) return;
    translateY.setValue(0);
    setRoutePreviewRequested(false);
    setRouteSegments([]);
    setRouteGraph(null);
    void load();
  }, [buildingId, load, translateY, visible]);

  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_event, gesture) => gesture.dy > 5 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderMove: (_event, gesture) => { if (gesture.dy > 0) translateY.setValue(gesture.dy); },
    onPanResponderRelease: (_event, gesture) => {
      if (gesture.dy > 90 || gesture.vy > 0.8) closeRef.current();
      else Animated.spring(translateY, { toValue: 0, useNativeDriver: true, bounciness: 3 }).start();
    },
    onPanResponderTerminate: () => Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start(),
  }), [translateY]);

  const lookupDirections = useCallback(async () => {
    if (!buildingId) return;
    setDirectionsLoading(true); setDirectionsError(""); setDirectionsMessage(""); setRouteSegments([]); setNearestWaypoint(null); setWaypointDistance(null); setRouteGraph(null);
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in again to get directions.");
      const [waypoints, pathways] = await Promise.all([getWaypoints(token), getPathways(token)]);
      const destination = building ?? campusBuildings.find((item) => item.id === buildingId);
      if (!destination) throw new Error("Building map data is unavailable. Reload the map and try again.");
      setRouteGraph({ waypoints, pathways });
      setRoutePreviewRequested(true);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Could not load route guidance.";
      setDirectionsError(message);
      onRoutePreview(buildingId, null, message, null);
    } finally { setDirectionsLoading(false); }
  }, [building, buildingId, campusBuildings, onRoutePreview]);

  useEffect(() => {
    if (!routePreviewRequested || !buildingId || !routeGraph || !userCoordinate) return;
    const destination = building ?? campusBuildings.find((item) => item.id === buildingId);
    if (!destination) return;
    if (destination.latitude != null && destination.longitude != null
      && haversineMeters(userCoordinate, { latitude: Number(destination.latitude), longitude: Number(destination.longitude) }) <= 15) {
      const message = "You are near this building. Pathway directions are hidden.";
      setNearestWaypoint(null); setWaypointDistance(null); setRouteSegments([]); setDirectionsMessage(message);
      onRoutePreview(buildingId, null, message, routeGraph);
      return;
    }

    const route = findCampusPath(userCoordinate, destination, campusBuildings, routeGraph.waypoints, routeGraph.pathways, preferences.preferAccessiblePathways);
    if (!route) {
      const hasMappedWaypoint = routeGraph.waypoints.some((point) => point.mapX != null && point.mapY != null
        && Number.isFinite(Number(point.latitude)) && Number.isFinite(Number(point.longitude))
        && Number(point.latitude) >= -90 && Number(point.latitude) <= 90
        && Number(point.longitude) >= -180 && Number(point.longitude) <= 180
        && Number.isFinite(Number(point.mapX)) && Number.isFinite(Number(point.mapY)));
      const message = hasMappedWaypoint
        ? "No connected pathway route reaches this building yet. Add waypoints along the walkway and connect each segment in Admin."
        : "No GPS-tagged map waypoints are available yet. Add waypoints on the walkways, then connect them with pathways in Admin.";
      setNearestWaypoint(null); setWaypointDistance(null); setRouteSegments([]); setDirectionsMessage(message);
      onRoutePreview(buildingId, null, message);
      return;
    }

    setNearestWaypoint(route.startWaypoint); setWaypointDistance(route.startDistanceMeters); setRouteSegments(route.segments);
    const accessibilityNotice = preferences.preferAccessiblePathways && route.includesNonAccessible
      ? " No fully accessible connected route is recorded; some segments are not marked accessible."
      : "";
    const message = route.includesRestricted
      ? `Route follows saved pathways, including a restricted segment. Follow campus staff guidance.${accessibilityNotice}`
      : `Route follows the nearest connected saved pathways.${accessibilityNotice}`;
    setDirectionsMessage(message);
    onRoutePreview(buildingId, route.points, message, routeGraph);
  }, [building, buildingId, campusBuildings, onRoutePreview, preferences.preferAccessiblePathways, routeGraph, routePreviewRequested, userCoordinate]);

  const getDirections = () => {
    setDirectionsError(""); setDirectionsMessage(""); setRouteSegments([]);
    setRouteGraph(null);
    if (buildingId != null) {
      onRoutePreview(buildingId, null, "Finding a connected campus pathway...", null);
      setRoutePreviewRequested(true);
    }
    if (userCoordinate) { void lookupDirections(); return; }
    setDirectionsPending(true);
    void onRequestLocation();
  };

  useEffect(() => {
    if (!directionsPending) return;
    if (userCoordinate) { setDirectionsPending(false); void lookupDirections(); }
    else if (locationError) { setDirectionsPending(false); setDirectionsError(locationError.message); }
  }, [directionsPending, locationError, lookupDirections, userCoordinate]);

  const toggleFavorite = async () => {
    if (!buildingId) return;
    setFavoriteBusy(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in again.");
      if (favorite) await removeFavorite(token, "building", buildingId);
      else await addFavorite(token, "building", buildingId);
      setFavorite((value) => !value);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update favorites."); }
    finally { setFavoriteBusy(false); }
  };

  const sortedFacilities = useMemo(() => facilities, [facilities]);
  const maxSheetHeight = height * 0.8;

  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <View style={styles.backdrop}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close building details" style={styles.dismissArea} activeOpacity={1} onPress={onClose} />
      <Animated.View style={[styles.sheet, { maxHeight: maxSheetHeight, transform: [{ translateY }] }]}>
        <View style={styles.dragHandleZone} {...panResponder.panHandlers}>
          <View style={styles.dragHandle} />
        </View>
        {loading ? <LoadingState message="Loading building information..." style={styles.loading} /> : error && !building ? <View style={styles.errorWrap}><ErrorBanner message={error} onRetry={() => void load()} /></View> : building ? <ScrollView contentContainerStyle={[styles.content, { paddingHorizontal: contentInset }]} showsVerticalScrollIndicator>
          {!!error && <ErrorBanner message={error} onRetry={() => void load()} />}
          <View style={styles.titleRow}>
            <View style={styles.headingCopy}>
              <Text style={[styles.buildingName, { fontSize: buildingTitleSize, lineHeight: buildingTitleSize + 6 }]}>{building.name}</Text>
              <View style={styles.badges}>
                <Text style={styles.categoryBadge}>{building.category || "Building"}</Text>
                <Text style={[styles.accessBadge, building.accessible ? styles.accessYes : styles.accessNo]}>{building.accessible ? "Accessible" : "Not marked accessible"}</Text>
              </View>
            </View>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={favorite ? "Remove building from favorites" : "Add building to favorites"} disabled={favoriteBusy} onPress={() => void toggleFavorite()} style={styles.favoriteButton}>
              {favoriteBusy ? <ActivityIndicator color={theme.colors.primary} /> : <Ionicons name={favorite ? "star" : "star-outline"} size={22} color={favorite ? theme.colors.warning : theme.colors.primary} />}
            </TouchableOpacity>
          </View>

          {building.imageUrl ? <Image source={{ uri: building.imageUrl }} style={styles.buildingImage} resizeMode="cover" /> : <View style={styles.imagePlaceholder}><Ionicons name="image-outline" size={28} color="#94A3B8" /><Text style={styles.imagePlaceholderText}>Building image not added yet</Text></View>}

          <View style={styles.section}><Text style={styles.sectionTitle}>Information</Text><Text style={styles.body}>{building.description?.trim() || "No information yet. The admin will add details here."}</Text></View>
          <View style={styles.section}><Text style={styles.sectionTitle}>Accessibility</Text><Text style={styles.body}>{building.accessibilityNotes?.trim() || "No accessibility notes have been added yet."}</Text></View>
          {preferences.accessibleEntrances && !building.accessible && <View style={styles.accessWarning}><Ionicons name="warning-outline" size={17} color={theme.colors.warning} /><Text style={styles.accessWarningText}>This building is not marked accessible by the admin. Confirm access details with campus staff.</Text></View>}

          <View style={styles.section}>
            <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Rooms and Facilities</Text><Text style={styles.count}>{sortedFacilities.length}</Text></View>
            {sortedFacilities.length ? sortedFacilities.map((facility) => <TouchableOpacity key={facility.id} accessibilityRole="button" style={styles.facilityRow} onPress={() => { onClose(); router.push({ pathname: "/facility/[id]", params: { id: String(facility.id), type: "facility" } } as never); }}>
              <View style={styles.facilityIcon}><Ionicons name={categoryIcon(facility.category) as never} size={19} color={theme.colors.primary} /></View>
              <View style={styles.facilityCopy}><Text style={styles.facilityName}>{facility.name}</Text><Text style={styles.facilityNote}>{facility.locationNote?.trim() || facility.category}</Text></View>
              <Text style={[styles.facilityAccessible, facility.accessible ? styles.accessTextYes : styles.accessTextNo]}>{facility.accessible ? "Accessible" : "Not marked"}</Text>
              <Ionicons name="chevron-forward" size={16} color={theme.colors.secondaryText} />
            </TouchableOpacity>) : <EmptyState title="No rooms or facilities added yet." message="The admin can add rooms and services for this building." />}
          </View>

          <TouchableOpacity accessibilityRole="button" disabled={directionsLoading || directionsPending} style={styles.directionsButton} onPress={getDirections}>
            {directionsLoading || directionsPending ? <ActivityIndicator color={theme.colors.white} /> : <Ionicons name="navigate-outline" size={18} color={theme.colors.white} />}
            <Text style={styles.directionsText}>Get directions</Text>
          </TouchableOpacity>
          {routePreviewRequested && !directionsLoading && !directionsPending && <TouchableOpacity accessibilityRole="button" style={styles.mapPreviewButton} onPress={onClose}><Ionicons name="map-outline" size={17} color={theme.colors.primary} /><Text style={styles.mapPreviewText}>View pathway route on map</Text></TouchableOpacity>}
          {!!nearestWaypoint && <Text style={styles.routeStart}>Nearest start: {nearestWaypoint.name}{waypointDistance != null ? ` · ${formatDistance(waypointDistance)}` : ""}</Text>}
          {!!routeSegments.length && <View style={styles.routeResult}><Text style={styles.routeResultTitle}>Route guidance · {routeSegments.length} pathway segments</Text>{routeSegments.map((segment, index) => <Text key={segment.id} style={styles.body}>{index + 1}. {segment.description} · {segment.status}{preferences.preferAccessiblePathways ? ` · ${segment.accessible ? "accessible" : "not marked accessible"}` : ""}</Text>)}</View>}
          {!!directionsMessage && <Text style={styles.routeMessage}>{directionsMessage}</Text>}
          {!!directionsError && <ErrorBanner message={directionsError} onRetry={getDirections} />}
        </ScrollView> : null}
      </Animated.View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15, 23, 42, 0.45)" },
  dismissArea: { flex: 1 },
  sheet: { width: "100%", maxWidth: 720, alignSelf: "center", backgroundColor: theme.colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: "hidden", paddingBottom: 18 },
  dragHandleZone: { height: 30, alignItems: "center", justifyContent: "center" },
  dragHandle: { width: 42, height: 5, borderRadius: 4, backgroundColor: "#CBD5E1" },
  loading: { minHeight: 230 },
  errorWrap: { paddingHorizontal: 16, paddingBottom: 24 },
  content: { paddingHorizontal: 18, paddingBottom: 25 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 13 },
  headingCopy: { flex: 1, minWidth: 0 },
  buildingName: { color: theme.colors.text, fontSize: 22, lineHeight: 28, fontWeight: "800" },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  categoryBadge: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12, color: theme.colors.dark, backgroundColor: theme.colors.light, fontSize: 10, fontWeight: "800", textTransform: "capitalize" },
  accessBadge: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12, fontSize: 10, fontWeight: "800" },
  accessYes: { color: "#166534", backgroundColor: "#DCFCE7" },
  accessNo: { color: "#92400E", backgroundColor: "#FEF3C7" },
  accessWarning: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginTop: -7, marginBottom: 10, padding: 11, borderRadius: 11, backgroundColor: "#FEF3C7" },
  accessWarningText: { flex: 1, color: "#92400E", fontSize: 11, lineHeight: 16 },
  favoriteButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 13, backgroundColor: theme.colors.light },
  buildingImage: { width: "100%", height: 170, borderRadius: 15, marginBottom: 16 },
  imagePlaceholder: { height: 130, marginBottom: 16, alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 15, backgroundColor: "#F1F5F9" },
  imagePlaceholderText: { color: theme.colors.secondaryText, fontSize: 11, fontWeight: "600" },
  section: { marginBottom: 17 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 5 },
  sectionTitle: { marginBottom: 5, color: theme.colors.text, fontSize: 15, fontWeight: "800" },
  body: { maxWidth: "100%", flexShrink: 1, color: theme.colors.secondaryText, fontSize: 12, lineHeight: 18 },
  count: { minWidth: 24, textAlign: "center", paddingHorizontal: 7, paddingVertical: 3, borderRadius: 9, overflow: "hidden", color: theme.colors.primary, backgroundColor: theme.colors.light, fontSize: 10, fontWeight: "800" },
  facilityRow: { minHeight: 62, flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  facilityIcon: { width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 11, backgroundColor: theme.colors.light },
  facilityCopy: { flex: 1, minWidth: 0 },
  facilityName: { color: theme.colors.text, fontSize: 12, fontWeight: "700" },
  facilityNote: { marginTop: 3, color: theme.colors.secondaryText, fontSize: 10 },
  facilityAccessible: { maxWidth: 90, fontSize: 9, fontWeight: "700", textAlign: "right" },
  accessTextYes: { color: theme.colors.success },
  accessTextNo: { color: "#92400E" },
  directionsButton: { minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 3, borderRadius: 13, backgroundColor: theme.colors.primary },
  directionsText: { color: theme.colors.white, fontSize: 13, fontWeight: "800" },
  mapPreviewButton: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 8, borderRadius: 12, backgroundColor: theme.colors.light },
  mapPreviewText: { color: theme.colors.primary, fontSize: 12, fontWeight: "800" },
  routeStart: { marginTop: 8, color: theme.colors.secondaryText, fontSize: 10, textAlign: "center" },
  routeResult: { marginTop: 10, padding: 12, borderRadius: 11, backgroundColor: theme.colors.light },
  routeResultTitle: { marginBottom: 5, color: theme.colors.dark, fontSize: 11, fontWeight: "800", textTransform: "capitalize" },
  routeMessage: { marginTop: 10, padding: 11, borderRadius: 10, color: theme.colors.secondaryText, backgroundColor: theme.colors.light, fontSize: 11, lineHeight: 16 },
});
