import { theme } from "../theme";
import { SafeBottomBar } from "../components/SafeBottomBar";
import { ErrorBanner } from "../components/ErrorBanner";
import { LoadingState } from "../components/LoadingState";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Building, getBuilding, getBuildings } from "../api/buildings";
import { Facility, getFacility } from "../api/facilities";
import { addFavorite, Favorite, getFavorites, removeFavorite } from "../api/studentFeatures";
import { getPathways, Pathway, Waypoint, getWaypoints } from "../api/pathways";
import { getToken } from "../utils/authStorage";
import { formatDistance, haversineMeters, Coordinate } from "../utils/geo";
import { findCampusPath } from "../utils/pathwayRoute";
import { useCampusLocation } from "../utils/useCampusLocation";
import { useAccessibilityPreferences } from "../utils/useAccessibilityPreferences";

type Place = Building | Facility;

export default function FacilityDetailsScreen() {
  const router = useRouter();
  const { preferences } = useAccessibilityPreferences();
  const accessibilityOn = preferences.preferAccessiblePathways || preferences.preferRamps || preferences.accessibleEntrances;
  const warnForAccess = preferences.accessibleEntrances;
  const { id, type } = useLocalSearchParams<{ id: string; type?: string }>();
  const targetId = Number(id);
  const targetType = type === "facility" ? "facility" : "building";
  const { coordinate, startTracking, error: locationError } = useCampusLocation();
  const [place, setPlace] = useState<Place | null>(null);
  const [building, setBuilding] = useState<Building | null>(null);
  const [favorite, setFavorite] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [routeLoading, setRouteLoading] = useState(false);
  const [routePending, setRoutePending] = useState(false);
  const [routeError, setRouteError] = useState("");
  const [routeMessage, setRouteMessage] = useState("");
  const [routeSegments, setRouteSegments] = useState<Pathway[]>([]);
  const [nearestWaypoint, setNearestWaypoint] = useState<Waypoint | null>(null);
  const [nearestWaypointDistance, setNearestWaypointDistance] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setMessage("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in to view this location.");
      if (!Number.isFinite(targetId) || targetId <= 0) throw new Error("Invalid campus location.");
      const [item, saved] = await Promise.all([
        targetType === "facility" ? getFacility(token, targetId) : getBuilding(token, targetId),
        getFavorites(token),
      ]);
      setPlace(item);
      setFavorite(saved.some((entry: Favorite) => entry.targetType === targetType && entry.targetId === targetId));
      if (targetType === "facility" && (item as Facility).buildingId) {
        try { setBuilding(await getBuilding(token, (item as Facility).buildingId!)); }
        catch { setBuilding(null); }
      } else setBuilding(null);
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Could not load this location.");
    } finally { setLoading(false); }
  }, [targetId, targetType]);

  useEffect(() => { void load(); }, [load]);

  const lookupDirections = useCallback(async (from: Coordinate) => {
    setRouteLoading(true); setRouteError(""); setRouteMessage(""); setRouteSegments([]); setNearestWaypoint(null); setNearestWaypointDistance(null);
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in again to get directions.");
      const [campusBuildings, waypoints, pathways] = await Promise.all([
        getBuildings(token),
        getWaypoints(token),
        getPathways(token),
      ]);
      const routeBuildingId = targetType === "facility"
        ? (place as Facility | null)?.buildingId ?? building?.id
        : targetId;
      const destination = campusBuildings.find((candidate) => candidate.id === routeBuildingId)
        ?? (targetType === "building" ? place as Building | null : building);
      if (!destination) {
        setRouteMessage("This facility is not linked to a campus building, so campus pathway directions are unavailable.");
        return;
      }
      const available = waypoints.filter((waypoint) => Number.isFinite(Number(waypoint.latitude)) && Number.isFinite(Number(waypoint.longitude))
        && Number(waypoint.latitude) >= -90 && Number(waypoint.latitude) <= 90
        && Number(waypoint.longitude) >= -180 && Number(waypoint.longitude) <= 180);
      if (!available.length) {
        setRouteMessage("No GPS-tagged waypoints are available yet. An admin needs to add waypoint coordinates before directions can be shown.");
        return;
      }
      const nearest = available.map((waypoint) => ({ waypoint, distance: haversineMeters(from, { latitude: Number(waypoint.latitude), longitude: Number(waypoint.longitude) }) }))
        .sort((a, b) => a.distance - b.distance)[0];
      setNearestWaypoint(nearest.waypoint);
      setNearestWaypointDistance(nearest.distance);
      const nearestBuildingDistance = campusBuildings
        .filter((candidate) => candidate.latitude != null && candidate.longitude != null
          && Number.isFinite(Number(candidate.latitude)) && Number.isFinite(Number(candidate.longitude))
          && Number(candidate.latitude) >= -90 && Number(candidate.latitude) <= 90
          && Number(candidate.longitude) >= -180 && Number(candidate.longitude) <= 180)
        .map((candidate) => haversineMeters(from, { latitude: Number(candidate.latitude), longitude: Number(candidate.longitude) }))
        .sort((a, b) => a - b)[0] ?? null;
      const outsideNotice = nearestBuildingDistance != null && nearestBuildingDistance > 300
        ? `You are ${formatDistance(nearestBuildingDistance)} from campus. Campus walking guidance starts at a mapped waypoint; the trip to campus is outside this route. `
        : "";
      if (destination.latitude != null && destination.longitude != null
        && haversineMeters(from, { latitude: Number(destination.latitude), longitude: Number(destination.longitude) }) <= 15) {
        setNearestWaypoint(null); setNearestWaypointDistance(null);
        setRouteMessage("You are already at or very close to this building.");
        return;
      }
      const route = findCampusPath(from, destination, campusBuildings, waypoints, pathways, preferences.preferAccessiblePathways);
      if (!route) {
        setNearestWaypoint(null); setNearestWaypointDistance(null);
        setRouteMessage(`${outsideNotice}No connected pathway route reaches ${destination.name} yet. An admin needs to connect the walkway waypoints to each other and to the building.`);
        return;
      }
      setNearestWaypoint(route.startWaypoint);
      setNearestWaypointDistance(route.startDistanceMeters);
      setRouteSegments(route.segments);
      const routeNote = route.includesRestricted
        ? "The campus route includes a restricted segment; follow campus staff guidance."
        : "The campus route follows connected saved pathways.";
      const accessibilityNote = preferences.preferAccessiblePathways && route.includesNonAccessible
        ? " No fully accessible connected route is recorded, so some segments are not marked accessible."
        : "";
      setRouteMessage(`${outsideNotice}${routeNote}${accessibilityNote}`);
    } catch (reason) {
      setRouteError(reason instanceof Error ? reason.message : "Could not load route guidance.");
    } finally { setRouteLoading(false); }
  }, [building, place, preferences.preferAccessiblePathways, targetId, targetType]);

  const requestDirections = () => {
    setRouteError(""); setRouteMessage(""); setRouteSegments([]);
    if (coordinate) { void lookupDirections(coordinate); return; }
    if (locationError) setRouteError(locationError.message);
    setRoutePending(true);
    void startTracking();
  };

  useEffect(() => {
    if (!routePending) return;
    if (coordinate) {
      setRoutePending(false);
      void lookupDirections(coordinate);
    } else if (locationError) {
      setRoutePending(false);
      setRouteError(locationError.message);
    }
  }, [coordinate, locationError, lookupDirections, routePending]);

  const toggleFavorite = async () => {
    if (!place) return;
    setBusy(true); setMessage("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Please sign in again.");
      if (favorite) await removeFavorite(token, targetType, targetId);
      else await addFavorite(token, targetType, targetId);
      setFavorite(!favorite);
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Could not update your favorites."); }
    finally { setBusy(false); }
  };

  const item = place as Facility | Building | null;
  const isFacility = targetType === "facility";
  const title = item?.name || "Campus location";
  const description = item?.description || "More information about this location has not been added yet.";
  const location = isFacility
    ? [building?.name || "Campus facility", (item as Facility | null)?.locationNote].filter(Boolean).join(" · ")
    : (item as Building | null)?.category || "Campus building";
  const mapBuildingId = isFacility ? building?.id ?? (item as Facility | null)?.buildingId ?? null : targetId;

  return <View style={styles.screen}>
    <View style={styles.hero}>
      <View style={styles.top}>
        <TouchableOpacity onPress={() => router.back()} style={styles.icon}><Ionicons name="chevron-back" size={24} color={theme.colors.text} /></TouchableOpacity>
        <Text style={styles.eyebrow}>CAMPUS DIRECTORY</Text>
        <TouchableOpacity onPress={() => void toggleFavorite()} style={styles.icon} disabled={busy || loading}>
          {busy ? <ActivityIndicator color={theme.colors.primary} /> : <Ionicons name={favorite ? "star" : "star-outline"} size={21} color={favorite ? theme.colors.warning : theme.colors.primary} />}
        </TouchableOpacity>
      </View>
      {loading ? <LoadingState message="Loading location..." style={{ height: 150 }} /> : item?.imageUrl ? <Image source={{ uri: item.imageUrl }} style={styles.image} resizeMode="cover" /> : <View style={styles.imagePlaceholder}><Ionicons name={isFacility ? "grid-outline" : "business-outline"} size={42} color={theme.colors.primary} /><Text style={styles.placeholderText}>Campus location</Text></View>}
    </View>
    {loading ? <LoadingState message="Loading details..." style={{ flex: 1, marginTop: 20 }} /> : message && !item ? <ErrorBanner message={message} onRetry={() => void load()} /> : <ScrollView style={styles.detailsScroll} contentContainerStyle={styles.content}>
      <Text style={styles.type}>{isFacility ? ((item as Facility).category || "FACILITY").toUpperCase() : "BUILDING"}</Text>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.locRow}><Ionicons name="location-outline" size={16} color={theme.colors.primary} /><Text style={styles.location}>{location}</Text></View>
      {accessibilityOn && item && <View style={styles.badge}><Ionicons name="accessibility-outline" size={15} color={item.accessible ? theme.colors.success : theme.colors.warning} /><Text style={[styles.badgeText, { color: item.accessible ? theme.colors.success : theme.colors.warning }]}>{item.accessible ? "Accessible" : "Not marked accessible"}</Text></View>}
      {warnForAccess && item && !item.accessible && <View style={styles.accessWarning}><Ionicons name="warning-outline" size={17} color={theme.colors.warning} /><Text style={styles.accessWarningText}>This place is not marked accessible by the admin. Confirm access details with campus staff.</Text></View>}
      {preferences.preferAccessiblePathways && <View style={styles.pathwayPreference}><Text style={styles.pathwayPreferenceText}>UCUNav prefers connected pathways marked accessible. If none are connected to this place, the route may include segments that are not marked accessible.</Text></View>}
      <Text style={styles.section}>About</Text><Text style={styles.body}>{description}</Text>
      {item && (item.accessibilityNotes?.trim() || accessibilityOn) && <><Text style={styles.section}>Accessibility notes</Text><Text style={styles.body}>{item.accessibilityNotes?.trim() || "No accessibility notes have been recorded for this location."}</Text></>}

      <View style={styles.routeCard}>
        <View style={styles.routeIcon}><Ionicons name="navigate-outline" size={21} color={theme.colors.primary} /></View>
        <View style={styles.routeCopy}><Text style={styles.routeTitle}>Campus walking directions</Text><Text style={styles.routeSub}>Follows connected pathways saved by the campus admin.</Text></View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Find directions from my location" disabled={routeLoading || routePending} onPress={requestDirections} style={styles.routeAction}>
          {routeLoading || routePending ? <ActivityIndicator color={theme.colors.white} /> : <Ionicons name="arrow-forward" size={18} color={theme.colors.white} />}
        </TouchableOpacity>
      </View>
      {!!nearestWaypoint && !!routeSegments.length && <Text style={styles.routeSubLine}>Campus route starts at {nearestWaypoint.name}{nearestWaypointDistance != null && nearestWaypointDistance <= 300 ? ` · ${formatDistance(nearestWaypointDistance)} from your location` : ""}</Text>}
      {!!routeSegments.length && <View style={styles.routeResult}><Text style={styles.routeResultHeading}>Route guidance · {routeSegments.length} pathway segments</Text>{routeSegments.map((segment, index) => <Text key={segment.id} style={styles.routeResultText}>{index + 1}. {segment.description} · {segment.status}{segment.accessible ? " · accessible" : preferences.preferAccessiblePathways ? " · not marked accessible" : ""}</Text>)}</View>}
      {!!routeMessage && <Text style={styles.routeMessage}>{routeMessage}</Text>}
      {!!routeError && <ErrorBanner message={routeError} onRetry={requestDirections} />}

      <View style={styles.routeCard}><View style={styles.routeIcon}><Ionicons name="map-outline" size={22} color={theme.colors.primary} /></View><View style={styles.routeCopy}><Text style={styles.routeTitle}>Find this place on the map</Text><Text style={styles.routeSub}>View this location on the campus map.</Text></View><TouchableOpacity accessibilityRole="button" onPress={() => router.push({ pathname: "/map", params: mapBuildingId ? { buildingId: String(mapBuildingId) } : {} } as never)}><Ionicons name="chevron-forward" size={18} color={theme.colors.secondaryText} /></TouchableOpacity></View>
      {!!message && <ErrorBanner message={message} onRetry={() => void load()} />}
    </ScrollView>}
    <SafeBottomBar style={styles.bottom}>
      <TouchableOpacity onPress={() => router.replace("/home" as never)}><Ionicons name="home-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.nav}>Home</Text></TouchableOpacity>
      <TouchableOpacity onPress={() => router.push("/map" as never)}><Ionicons name="map-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.nav}>Map</Text></TouchableOpacity>
      <TouchableOpacity onPress={() => router.push("/search" as never)}><Ionicons name="search" size={21} color={theme.colors.primary} /><Text style={[styles.nav, { color: theme.colors.primary }]}>Search</Text></TouchableOpacity>
      <TouchableOpacity onPress={() => router.push("/favorites" as never)}><Ionicons name="star-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.nav}>Saved</Text></TouchableOpacity>
      <TouchableOpacity onPress={() => router.push("/profile" as never)}><Ionicons name="person-outline" size={21} color={theme.colors.secondaryText} /><Text style={styles.nav}>Profile</Text></TouchableOpacity>
    </SafeBottomBar>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background, paddingTop: 46 },
  hero: { backgroundColor: theme.colors.light, paddingBottom: 17 },
  detailsScroll: { flex: 1 },
  top: { height: 42, paddingHorizontal: 17, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  eyebrow: { fontSize: 10, fontWeight: "800", letterSpacing: 1.3, color: theme.colors.secondaryText },
  image: { height: 170, marginHorizontal: 19, borderRadius: 18 },
  imagePlaceholder: { height: 150, marginHorizontal: 19, borderRadius: 18, backgroundColor: theme.colors.white, alignItems: "center", justifyContent: "center" },
  placeholderText: { fontSize: 12, color: theme.colors.secondaryText, fontWeight: "700", marginTop: 8 },
  content: { padding: 21, paddingBottom: 30 },
  type: { fontSize: 10, fontWeight: "800", letterSpacing: 1.2, color: theme.colors.primary },
  title: { fontSize: 27, fontWeight: "800", color: theme.colors.text, marginTop: 4 },
  locRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8, marginBottom: 14 },
  location: { fontSize: 13, color: theme.colors.secondaryText },
  badge: { alignSelf: "flex-start", borderRadius: 20, backgroundColor: theme.colors.light, paddingHorizontal: 11, paddingVertical: 7, flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 14 },
  badgeText: { fontSize: 11, fontWeight: "700" },
  accessWarning: { backgroundColor: "#FEF3C7", borderRadius: 12, padding: 12, marginBottom: 12, flexDirection: "row", alignItems: "flex-start", gap: 8 },
  accessWarningText: { flex: 1, color: "#92400E", fontSize: 12, lineHeight: 17 },
  pathwayPreference: { backgroundColor: theme.colors.light, borderRadius: 12, padding: 12, marginBottom: 12 },
  pathwayPreferenceText: { color: theme.colors.dark, fontSize: 12, lineHeight: 17 },
  section: { fontSize: 16, fontWeight: "800", color: theme.colors.text, marginTop: 10, marginBottom: 6 },
  body: { fontSize: 14, lineHeight: 21, color: theme.colors.secondaryText, marginBottom: 13 },
  routeCard: { backgroundColor: theme.colors.white, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, padding: 13, flexDirection: "row", alignItems: "center", gap: 11, marginTop: 10 },
  routeIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: theme.colors.light, alignItems: "center", justifyContent: "center" },
  routeCopy: { flex: 1 },
  routeTitle: { fontSize: 13, fontWeight: "800", color: theme.colors.text },
  routeSub: { fontSize: 11, color: theme.colors.secondaryText, marginTop: 4 },
  routeAction: { width: 40, height: 40, borderRadius: 12, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" },
  routeSubLine: { marginHorizontal: 15, marginTop: 6, color: theme.colors.secondaryText, fontSize: 10 },
  routeResult: { marginTop: 9, padding: 13, borderRadius: 12, backgroundColor: theme.colors.light },
  routeResultHeading: { color: theme.colors.dark, fontSize: 11, fontWeight: "800", textTransform: "capitalize" },
  routeResultText: { marginTop: 6, color: theme.colors.text, fontSize: 12, lineHeight: 18 },
  routeAccessible: { marginTop: 7, color: theme.colors.success, fontSize: 10, fontWeight: "700" },
  routeMessage: { marginTop: 8, padding: 11, borderRadius: 10, color: theme.colors.secondaryText, backgroundColor: theme.colors.light, fontSize: 11, lineHeight: 16 },
  bottom: { height: 68, backgroundColor: theme.colors.white, borderTopWidth: 1, borderColor: theme.colors.border, flexDirection: "row", alignItems: "center", justifyContent: "space-around" },
  nav: { fontSize: 10, color: theme.colors.secondaryText, marginTop: 3, textAlign: "center" },
});
