import { theme } from "../theme";
import { SafeBottomBar } from "../components/SafeBottomBar";
import { EmptyState } from "../components/EmptyState";
import { ErrorBanner } from "../components/ErrorBanner";
import { LoadingState } from "../components/LoadingState";

import { BuildingInfoSheet } from "../components/BuildingInfoSheet";
import { InteractiveCampusMap } from "../components/InteractiveCampusMap";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Building, getBuildings } from "../api/buildings";
import { getToken } from "../utils/authStorage";
import { getMapCalibration } from "../api/mapCalibration";
import type { MapCalibration } from "../api/mapCalibration";
import { accuracyRadiusPixels as gpsAccuracyRadiusPixels, affineFromBuildings, affineFromCalibration, calibrationIssue, countGpsMapReferences, formatDistance, gpsToMap, gpsToMapFromBuildings, haversineMeters, mapNorthCorrectionDegrees, outsideMappedBounds } from "../utils/geo";
import type { MapPoint } from "../utils/geo";
import { useCampusLocation } from "../utils/useCampusLocation";
import { useAccessibilityPreferences } from "../utils/useAccessibilityPreferences";
import { findCampusPath } from "../utils/pathwayRoute";
import type { Pathway, Waypoint } from "../api/pathways";

export default function MapScreen() {
  const router = useRouter();
  const { preferences } = useAccessibilityPreferences();
  const { buildingId, locate } = useLocalSearchParams<{ buildingId?: string; locate?: string }>();
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [selected, setSelected] = useState<Building | null>(null);
  const [buildingPanelId, setBuildingPanelId] = useState<number | null>(null);
  const [routePreview, setRoutePreview] = useState<{ buildingId: number; points: MapPoint[] | null; message: string; graph?: { waypoints: Waypoint[]; pathways: Pathway[] } } | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [calibration, setCalibration] = useState<MapCalibration | null>(null);
  const [calibrationError, setCalibrationError] = useState("");
  const { coordinate, tracking, accuracyMeters, accuracyThresholdMeters, error: locationError, startTracking, openSettings } = useCampusLocation();

  const load = useCallback(async (refreshCalibration = false) => {
    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Sign in to view campus locations.");
      const [items, mapCalibration] = await Promise.all([
        getBuildings(token),
        getMapCalibration(token, refreshCalibration).then((value) => ({ value, error: null as unknown }))
          .catch((reason: unknown) => ({ value: null, error: reason })),
      ]);
      setCalibration(mapCalibration.value);
      const calibrationFailure = mapCalibration.error as (Error & { status?: number }) | null;
      setCalibrationError(calibrationFailure
        ? calibrationFailure.status === 404
          ? "Map calibration is not set up. The dot will use saved building coordinates as an approximate fallback."
          : `Could not load map calibration: ${calibrationFailure.message}`
        : "");
      const ordered = [...items].sort((a, b) => a.id - b.id);
      setBuildings(ordered);
      setSelected(ordered[0] ?? null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load campus locations.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load(true);
  }, [load]));

  useEffect(() => {
    if (locate !== "true") return;
    router.setParams({ locate: undefined } as never);
    void startTracking();
  }, [locate, router, startTracking]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return buildings.filter((building) =>
      !normalized || building.name.toLowerCase().includes(normalized),
    );
  }, [buildings, query]);

  const gpsBuildings = buildings.filter((building) => building.latitude != null && building.longitude != null
    && Number.isFinite(Number(building.latitude)) && Number.isFinite(Number(building.longitude))
    && Number(building.latitude) >= -90 && Number(building.latitude) <= 90
    && Number(building.longitude) >= -180 && Number(building.longitude) <= 180);
  const nearestBuilding = coordinate
    ? gpsBuildings
        .map((building) => ({
          building,
          distance: haversineMeters(coordinate, {
            latitude: Number(building.latitude),
            longitude: Number(building.longitude),
          }),
        }))
        .sort((a, b) => a.distance - b.distance)[0] ?? null
    : null;
  const gpsMapReferenceCount = countGpsMapReferences(buildings);
  const calibratedMapPosition = coordinate && calibration ? gpsToMap(coordinate, calibration) : null;
  const buildingMapPosition = coordinate
    ? gpsToMapFromBuildings(coordinate, buildings)
    : null;
  const calculatedMapPosition = calibratedMapPosition ?? buildingMapPosition;
  const usingBuildingFallback = calibratedMapPosition == null && buildingMapPosition != null;
  const outsideMapExtent = !!calculatedMapPosition && outsideMappedBounds(calculatedMapPosition, 5);
  const farFromCampusBuildings = !!nearestBuilding && nearestBuilding.distance > 300;
  const outsideCampus = !!coordinate && (outsideMapExtent || farFromCampusBuildings);
  const positionWithinMargin = !!calculatedMapPosition && !outsideMapExtent;
  const livePositionOnMap = !!coordinate && positionWithinMargin && !farFromCampusBuildings;
  const liveMapPosition: MapPoint | null = livePositionOnMap && calculatedMapPosition ? {
    x: Math.max(0, Math.min(100, calculatedMapPosition.x)),
    y: Math.max(0, Math.min(100, calculatedMapPosition.y)),
  } : null;
  const affine = (calibration ? affineFromCalibration(calibration) : null) ?? affineFromBuildings(buildings);
  const northCorrection = affine ? mapNorthCorrectionDegrees(affine.transform) ?? 0 : 0;
  const accuracyRadius = accuracyMeters != null && affine ? gpsAccuracyRadiusPixels(accuracyMeters, affine.transform) : null;

  useEffect(() => {
    if (query.trim() && filtered.length > 0) setSelected(filtered[0]);
  }, [filtered, query]);

  useEffect(() => {
    if (!buildingId) return;
    const id = Number(buildingId);
    const match = buildings.find((building) => building.id === id);
    if (match) {
      setQuery("");
      setSelected(match);
    }
  }, [buildingId, buildings]);
  const nameFor = (building: Building) => building.name;


  const openDetails = (building: Building) => {
    router.push({
      pathname: "/facility/[id]",
      params: { id: String(building.id), type: "building" },
    } as never);
  };
  const openBuildingPanel = useCallback((building: Building) => {
    setRoutePreview(null);
    setSelected(building);
    setBuildingPanelId(building.id);
  }, []);
  const showRoutePreview = useCallback((buildingId: number, points: MapPoint[] | null, message: string, graph?: { waypoints: Waypoint[]; pathways: Pathway[] } | null) => {
    setRoutePreview((current) => ({ buildingId, points, message, graph: graph === undefined ? (current?.buildingId === buildingId ? current.graph : undefined) : graph ?? undefined }));
  }, []);
  const clearRoutePreview = useCallback(() => setRoutePreview(null), []);
  const routeTarget = routePreview ? buildings.find((building) => building.id === routePreview.buildingId) ?? null : null;

  useEffect(() => {
    const preview = routePreview;
    const target = preview ? buildings.find((building) => building.id === preview.buildingId) : null;
    if (!preview?.graph || !target || !coordinate) return;
    let points: MapPoint[] | null = null;
    let message: string;
    if (target.latitude != null && target.longitude != null
      && haversineMeters(coordinate, { latitude: Number(target.latitude), longitude: Number(target.longitude) }) <= 15) {
      message = "You are near this building. Pathway directions are hidden.";
    } else {
      const route = findCampusPath(coordinate, target, buildings, preview.graph.waypoints, preview.graph.pathways, preferences.preferAccessiblePathways);
      if (!route) {
        message = "No connected pathway route reaches this building yet. Add waypoints along the walkway and connect each segment in Admin.";
      } else {
        points = route.points;
        const accessibilityNotice = preferences.preferAccessiblePathways && route.includesNonAccessible
          ? " No fully accessible connected route is recorded; some segments are not marked accessible."
          : "";
        message = route.includesRestricted
          ? `Route follows saved pathways, including a restricted segment. Follow campus staff guidance.${accessibilityNotice}`
          : `Route follows the nearest connected saved pathways.${accessibilityNotice}`;
      }
    }
    setRoutePreview((current) => current?.buildingId === preview.buildingId
      ? { ...current, points, message }
      : current);
  }, [buildings, coordinate?.latitude, coordinate?.longitude, preferences.preferAccessiblePathways, routePreview?.buildingId, routePreview?.graph]);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>URDANETA CITY UNIVERSITY</Text>
          <Text style={styles.title}>Campus map</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchableOpacity
            style={[styles.iconButton, tracking && coordinate && styles.locationButtonActive, !!locationError && styles.locationButtonError]}
            onPress={() => void startTracking()}
            accessibilityRole="button"
            accessibilityLabel={locationError ? "Retry location" : tracking && coordinate ? "Location tracking active" : tracking ? "Getting your location" : "Start location tracking"}
            accessibilityState={{ busy: tracking && !coordinate && !locationError }}
          >
            {tracking && !coordinate && !locationError
              ? <ActivityIndicator size="small" color={theme.colors.primary} />
              : <Ionicons name={locationError ? "alert-circle-outline" : tracking ? "navigate" : "locate-outline"} size={21} color={locationError ? theme.colors.error : tracking && coordinate ? theme.colors.white : theme.colors.primary} />}
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconButton} onPress={() => router.push("/search" as never)} accessibilityLabel="Search campus places">
            <Ionicons name="search-outline" size={21} color={theme.colors.primary} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.searchBar}>
        <Ionicons name="search-outline" size={18} color={theme.colors.secondaryText} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Find a building"
          placeholderTextColor={theme.colors.secondaryText}
          style={styles.searchInput}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>

      <InteractiveCampusMap
        buildings={filtered}
        selected={selected}
        onSelect={openBuildingPanel}
        livePosition={liveMapPosition}
        loading={loading}
        error={error}
        onRetry={() => void load(true)}
        onStartTracking={startTracking}

        northCorrectionDegrees={northCorrection}
        accuracyRadiusPixels={accuracyRadius}
        routeTarget={routeTarget}
        routePoints={routePreview?.points ?? null}
        routeMessage={routePreview?.message ?? ""}
        onClearRoute={clearRoutePreview}
      />

      {outsideCampus ? (
        <View style={styles.outsideMapBanner}>
          <Ionicons name="alert-circle" size={22} color={theme.colors.error} />
          <View style={styles.mapStatusCopy}>
            <Text style={styles.outsideMapTitle}>You are outside campus</Text>
            <Text style={styles.outsideMapDescription}>Your location is beyond the campus map area, so it is not shown on the map.</Text>
          </View>
        </View>
      ) : (tracking || coordinate != null) ? (
        <View style={styles.gpsMapNotice}>
          <Ionicons name="information-circle-outline" size={18} color={theme.colors.warning} />
          <Text style={styles.gpsMapNoticeText}>GPS can be less accurate indoors or under dense trees. Move to an open area if the dot drifts.</Text>
        </View>
      ) : null}

      <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent} showsVerticalScrollIndicator={false}>
        <View style={styles.sheetHandle} />
        <View style={styles.sheetHeader}>
          <View style={styles.sheetHeading}>
            <Text style={styles.sheetEyebrow}>CAMPUS DIRECTORY</Text>
            <Text style={styles.sheetTitle}>{selected ? nameFor(selected) : "Buildings"}</Text>
          </View>
          {selected && (
            <TouchableOpacity style={styles.detailsButton} onPress={() => openDetails(selected)}>
              <Text style={styles.detailsText}>Details</Text>
              <Ionicons name="arrow-forward" size={15} color={theme.colors.white} />
            </TouchableOpacity>
          )}
        </View>
        {selected && <Text style={styles.selectedSubtitle} numberOfLines={1}>{selected.name}{selected.category ? ` - ${selected.category}` : ""}</Text>}
        {selected && (
          <View style={styles.accessibilityNotesCard}>
            <View style={styles.accessibilityNotesHeader}>
              <Ionicons name="accessibility-outline" size={17} color={theme.colors.primary} />
              <Text style={styles.accessibilityNotesTitle}>Accessibility: {selected.accessible ? "Marked accessible" : "Not marked accessible"}</Text>
            </View>
            <Text style={styles.accessibilityNotesText}>{selected.accessibilityNotes?.trim() || "No accessibility notes have been added by the admin."}</Text>
          </View>
        )}
        {nearestBuilding && <Text style={styles.locationHint}>Nearest: {nearestBuilding.building.name} - {formatDistance(nearestBuilding.distance)}</Text>}{accuracyMeters != null && <Text style={styles.locationHint}>GPS accuracy: {Math.round(accuracyMeters)} m{accuracyMeters > 50 ? " (wait for a clearer fix before judging the dot)" : ""}</Text>}
        {accuracyMeters != null && accuracyMeters > accuracyThresholdMeters && <View style={styles.weakGps}><Ionicons name="warning-outline" size={15} color="#92400E" /><Text style={styles.weakGpsText}>Weak GPS signal (estimated accuracy {Math.round(accuracyMeters)} m). Buildings and dense trees can interfere; move to an open area for a steadier fix.</Text></View>}
        {coordinate && !outsideCampus && !livePositionOnMap && <Text style={styles.positionIssueMessage}>{calibration ? calibrationIssue(calibration) ? "Saved calibration is unusable: " + calibrationIssue(calibration) + ". Choose three spread-out campus locations, then save accurate GPS readings and matching map pins." : "GPS is available, but its map position could not be calculated. Check the saved calibration and map reference points." : gpsMapReferenceCount >= 3 ? "GPS is available, but " + gpsMapReferenceCount + " building GPS/map points do not form a reliable transform. Save three accurate calibration points to locate the dot." : "GPS is available, but at least three spread-out GPS/map reference points are needed to locate the dot."}</Text>}{usingBuildingFallback && <Text style={styles.locationHint}>Approximate position from building coordinates. Save accurate calibration points for better alignment.</Text>}
        {!!locationError && <ErrorBanner message={locationError.message} onRetry={() => void startTracking()} actionLabel={locationError.action === "settings" ? "Open Settings" : undefined} onAction={locationError.action === "settings" ? () => void openSettings() : undefined} />}
        {!!calibrationError && <ErrorBanner message={calibrationError} onRetry={() => void load(true)} />}

        {loading ? <LoadingState message="Loading buildings..." style={{ marginVertical: 8 }} /> : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.placeList}>
            {filtered.map((building) => {
              const active = selected?.id === building.id;
              const hasPosition = building.mapX != null && building.mapY != null;
              return (
                <TouchableOpacity key={building.id} style={[styles.placeCard, active && styles.placeCardActive]} onPress={() => setSelected(building)}>
                  <View style={[styles.placeIcon, active && styles.placeIconActive]}>
                    <Ionicons name="business-outline" size={19} color={active ? theme.colors.white : theme.colors.primary} />
                  </View>
                  <View style={styles.placeText}>
                    <Text numberOfLines={1} style={[styles.placeName, active && styles.placeNameActive]}>{nameFor(building)}</Text>
                    <Text numberOfLines={1} style={[styles.placeDetail, active && styles.placeDetailActive]}>{hasPosition ? "Pinned on map" : "Position not set"}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
            {!filtered.length && !loading && <EmptyState title="No matching buildings" message="Try a different building name." />}
          </ScrollView>
        )}
      </ScrollView>

      <SafeBottomBar style={styles.bottomNav}>
        <TouchableOpacity style={styles.navItem} onPress={() => router.replace("/home" as never)}><Ionicons name="home-outline" size={20} color={theme.colors.secondaryText} /><Text style={styles.navText}>Home</Text></TouchableOpacity>
        <View style={styles.navItem}><Ionicons name="map" size={20} color={theme.colors.primary} /><Text style={styles.navActive}>Map</Text></View>
        <TouchableOpacity style={styles.navItem} onPress={() => router.push("/search" as never)}><Ionicons name="search-outline" size={20} color={theme.colors.secondaryText} /><Text style={styles.navText}>Search</Text></TouchableOpacity>
        <TouchableOpacity style={styles.navItem} onPress={() => router.push("/profile" as never)}><Ionicons name="person-outline" size={20} color={theme.colors.secondaryText} /><Text style={styles.navText}>Profile</Text></TouchableOpacity>
      </SafeBottomBar>
      {buildingPanelId != null && <BuildingInfoSheet buildingId={buildingPanelId} visible campusBuildings={buildings} userCoordinate={coordinate} locationError={locationError} onRequestLocation={startTracking} onClose={() => setBuildingPanelId(null)} onRoutePreview={showRoutePreview} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background, paddingTop: 48 },
  header: { paddingHorizontal: 20, paddingBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headerText: { flex: 1 },
  eyebrow: { color: theme.colors.secondaryText, fontSize: 9, fontWeight: "800", letterSpacing: 1.1 },
  title: { color: theme.colors.text, fontSize: 25, fontWeight: "800", marginTop: 3 },
  iconButton: { width: 44, height: 44, borderRadius: 14, backgroundColor: theme.colors.light, alignItems: "center", justifyContent: "center" },
  locationButtonActive: { backgroundColor: theme.colors.success },
  locationButtonError: { backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FECACA" },
  searchBar: { minHeight: 45, marginHorizontal: 18, marginBottom: 10, borderRadius: 14, backgroundColor: theme.colors.white, borderWidth: 1, borderColor: theme.colors.border, paddingHorizontal: 13, flexDirection: "row", alignItems: "center", gap: 9 },
  searchInput: { flex: 1, paddingVertical: 9, color: theme.colors.text, fontSize: 13 },
  locationHint: { color: theme.colors.secondaryText, fontSize: 10, paddingHorizontal: 18, paddingTop: 4 },
  weakGps: { marginHorizontal: 14, marginTop: 7, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 9, borderWidth: 1, borderColor: "#FDE68A", backgroundColor: "#FFFBEB", flexDirection: "row", alignItems: "center", gap: 7 },
  weakGpsText: { flex: 1, color: "#92400E", fontSize: 10, fontWeight: "700" },
  gpsMapNotice: { minHeight: 40, marginHorizontal: 12, marginTop: 5, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10, borderWidth: 1, borderColor: "#FDE68A", backgroundColor: "#FFFBEB", flexDirection: "row", alignItems: "center", gap: 8 },
  gpsMapNoticeText: { flex: 1, color: "#92400E", fontSize: 11, fontWeight: "700", lineHeight: 15 },
  outsideMapBanner: { minHeight: 54, marginHorizontal: 12, marginTop: 5, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 11, borderWidth: 1, borderColor: "#FECACA", backgroundColor: "#FEF2F2", flexDirection: "row", alignItems: "center", gap: 9 },
  mapStatusCopy: { flex: 1 },
  outsideMapTitle: { color: theme.colors.error, fontSize: 14, fontWeight: "800" },
  outsideMapDescription: { color: "#7F1D1D", fontSize: 11, lineHeight: 15, marginTop: 2 },
  positionIssueMessage: { color: theme.colors.error, fontSize: 12, lineHeight: 17, fontWeight: "700", paddingHorizontal: 18, paddingTop: 6 },
  sheet: { width: "100%", backgroundColor: theme.colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, marginTop: 9, minHeight: 156, maxHeight: "31%", borderTopWidth: 1, borderColor: theme.colors.border },
  sheetContent: { paddingTop: 8, paddingBottom: 9 },
  accessibilityNotesCard: { marginHorizontal: 14, marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: theme.colors.light },
  accessibilityNotesHeader: { flexDirection: "row", alignItems: "center", gap: 7 },
  accessibilityNotesTitle: { flex: 1, color: theme.colors.text, fontSize: 11, fontWeight: "800" },
  accessibilityNotesText: { color: theme.colors.secondaryText, fontSize: 11, lineHeight: 16, marginTop: 5 },
  sheetHandle: { width: 34, height: 4, borderRadius: 2, backgroundColor: theme.colors.border, alignSelf: "center", marginBottom: 9 },
  sheetHeader: { paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sheetHeading: { flex: 1 },
  sheetEyebrow: { color: theme.colors.secondaryText, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  sheetTitle: { color: theme.colors.text, fontSize: 17, fontWeight: "800", marginTop: 2 },
  selectedSubtitle: { color: theme.colors.secondaryText, fontSize: 10, paddingHorizontal: 18, paddingTop: 3 },
  detailsButton: { backgroundColor: theme.colors.primary, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 6 },
  detailsText: { color: theme.colors.white, fontSize: 11, fontWeight: "800" },
  placeList: { paddingHorizontal: 15, paddingTop: 9, gap: 8, alignItems: "stretch" },
  placeCard: { width: 190, minHeight: 57, flexDirection: "row", alignItems: "center", gap: 9, padding: 8, borderRadius: 13, backgroundColor: theme.colors.background, borderWidth: 1, borderColor: theme.colors.border },
  placeCardActive: { backgroundColor: theme.colors.light, borderColor: theme.colors.light },
  placeIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: theme.colors.light, alignItems: "center", justifyContent: "center" },
  placeIconActive: { backgroundColor: theme.colors.primary },
  placeText: { flex: 1 },
  placeName: { color: theme.colors.text, fontSize: 11, fontWeight: "800" },
  placeNameActive: { color: theme.colors.primary },
  placeDetail: { color: theme.colors.secondaryText, fontSize: 9, marginTop: 3 },
  placeDetailActive: { color: theme.colors.secondaryText },
  emptyText: { alignSelf: "center", color: theme.colors.secondaryText, fontSize: 11, padding: 16 },
  bottomNav: { height: 58, flexDirection: "row", alignItems: "center", justifyContent: "space-around", backgroundColor: theme.colors.white, borderTopWidth: 1, borderColor: theme.colors.border, paddingBottom: 4 },
  navItem: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3 },
  navText: { color: theme.colors.secondaryText, fontSize: 9, fontWeight: "600" },
  navActive: { color: theme.colors.primary, fontSize: 9, fontWeight: "800" },
});










