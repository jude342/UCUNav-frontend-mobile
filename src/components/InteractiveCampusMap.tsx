import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { Image as ExpoImage } from "expo-image";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import type { Building } from "../api/buildings";
import type { MapPoint } from "../utils/geo";
import { followMapRotationDegrees } from "../utils/geo";
import { ErrorBanner } from "./ErrorBanner";
import { LoadingState } from "./LoadingState";
import { theme } from "../theme";

const MAP_IMAGE_WIDTH = 1205;
const MAP_IMAGE_HEIGHT = 1200;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

type Props = {
  buildings: Building[];
  selected: Building | null;
  onSelect: (building: Building) => void;
  livePosition: MapPoint | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onStartTracking: () => Promise<void>;

  northCorrectionDegrees: number;
  accuracyRadiusPixels: number | null;
  routeTarget: Building | null;
  routePoints: MapPoint[] | null;
  routeMessage: string;
  onClearRoute: () => void;
};

function clamp(value: number, min: number, max: number) {
  'worklet';
  return Math.max(min, Math.min(max, value));
}

function shortestAngle(from: number, to: number) {
  'worklet';
  return ((to - from + 540) % 360) - 180;
}

type TransformValues = { mapSize: number; mapHeight: number; zoom: SharedValue<number>; translateX: SharedValue<number>; translateY: SharedValue<number>; rotation: SharedValue<number> };

function useMapPointStyle(x: number, y: number, values: TransformValues) {
  const { mapSize, mapHeight, zoom, translateX, translateY, rotation } = values;
  return useAnimatedStyle(() => {
    const radians = rotation.value * Math.PI / 180;
    const dx = x - mapSize / 2;
    const dy = y - mapHeight / 2;
    return {
      left: mapSize / 2 + translateX.value + zoom.value * (dx * Math.cos(radians) - dy * Math.sin(radians)),
      top: mapHeight / 2 + translateY.value + zoom.value * (dx * Math.sin(radians) + dy * Math.cos(radians)),
    };
  }, [x, y, mapSize, mapHeight]);
}
type PinProps = { building: Building; selected: boolean; onSelect: (building: Building) => void; values: TransformValues };

function MapPin({ building, selected, onSelect, values }: PinProps) {
  const point = useMapPointStyle(Number(building.mapX) / 100 * values.mapSize, Number(building.mapY) / 100 * values.mapHeight, values);
  return (
    <Animated.View style={[styles.pinAnchor, point]}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={building.name} onPress={() => onSelect(building)} style={[styles.marker, selected && styles.markerActive]}>
        <Ionicons name="business" size={15} color={theme.colors.white} />
        <Text pointerEvents="none" style={styles.markerLabel} numberOfLines={1}>{building.name}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}
type UserDotProps = { x: number; y: number; directionDegrees: number | null; values: TransformValues };

function MapUserDot({ x, y, directionDegrees, values }: UserDotProps) {
  const point = useMapPointStyle(x, y, values);
  const directionStyle = useAnimatedStyle(() => ({
    transform: [{ rotateZ: ((directionDegrees ?? 0) + values.rotation.value) + "deg" }],
  }), [directionDegrees, values.rotation]);
  return <Animated.View pointerEvents="none" style={[styles.userMarker, point]}>
    {directionDegrees != null && <Animated.View style={[styles.userDirection, directionStyle]}><View style={styles.userDirectionHalo} /><View style={styles.userDirectionTip} /></Animated.View>}
    <View style={styles.userMarkerDot} />
  </Animated.View>;
}

type AccuracyProps = { x: number; y: number; radiusPixels: number | null; values: TransformValues };
function MapAccuracyCircle({ x, y, radiusPixels, values }: AccuracyProps) {
  const point = useMapPointStyle(x, y, values);
  const circle = useAnimatedStyle(() => {
    const radius = Math.min((radiusPixels ?? 0) * values.mapSize / MAP_IMAGE_WIDTH * values.zoom.value, values.mapSize * 0.45);
    return { width: radius * 2, height: radius * 2, marginLeft: -radius, marginTop: -radius };
  }, [radiusPixels, values.mapSize]);
  if (radiusPixels == null || radiusPixels <= 0) return null;
  return <Animated.View pointerEvents="none" style={[styles.accuracyCircle, point, circle]} />;
}

type RouteLineProps = { start: MapPoint; end: MapPoint; values: TransformValues };

function MapRouteLine({ start, end, values }: RouteLineProps) {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const length = Math.hypot(deltaX, deltaY);
  const angleDegrees = Math.atan2(deltaY, deltaX) * 180 / Math.PI;
  const midpoint = useMapPointStyle((start.x + end.x) / 2, (start.y + end.y) / 2, values);
  const lineStyle = useAnimatedStyle(() => {
    const scaledLength = length * values.zoom.value;
    return {
      width: scaledLength,
      marginLeft: -scaledLength / 2,
      transform: [{ rotateZ: (angleDegrees + values.rotation.value) + "deg" }],
    };
  }, [angleDegrees, length, values.rotation, values.zoom]);

  if (length < 1) return null;
  return <Animated.View pointerEvents="none" style={[styles.routeLine, midpoint, lineStyle]} />;
}

export function InteractiveCampusMap({ buildings, selected, onSelect, livePosition, loading, error, onRetry, onStartTracking, northCorrectionDegrees, accuracyRadiusPixels: accuracyRadius, routeTarget, routePoints, routeMessage, onClearRoute }: Props) {
  const [mapSize, setMapSize] = useState(0);
  const [frameWidth, setFrameWidth] = useState(0);
  const [frameHeight, setFrameHeight] = useState(0);
  const [following, setFollowing] = useState(false);
  const [headingError, setHeadingError] = useState("");
  const [heading, setHeading] = useState(0);
  const [headingAccuracy, setHeadingAccuracy] = useState<number | null>(null);
  const [headingAvailable, setHeadingAvailable] = useState(false);
  const headingRef = useRef(0);
  const previousRawHeading = useRef<number | null>(null);
  const headingSubscription = useRef<Location.LocationSubscription | null>(null);
  const headingRequest = useRef(0);
  const zoom = useSharedValue(MIN_ZOOM);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const rotation = useSharedValue(0);
  const followingOnUI = useSharedValue(false);
  const userX = useSharedValue(0);
  const userY = useSharedValue(0);
  const mapHeight = mapSize * MAP_IMAGE_HEIGHT / MAP_IMAGE_WIDTH;

  const onFrameLayout = (event: { nativeEvent: { layout: { width: number; height: number } } }) => {
    const { width, height } = event.nativeEvent.layout;
    setFrameWidth(width);
    setFrameHeight(height);
    setMapSize(Math.min(width, height));
  };

  const onMapTap = useCallback((tapX: number, tapY: number, currentZoom: number, offsetX: number, offsetY: number, currentRotation: number) => {
    if (!mapSize) return;
    const centerX = mapSize / 2;
    const centerY = mapHeight / 2;
    const dx = tapX - centerX - offsetX;
    const dy = tapY - centerY - offsetY;
    const radians = currentRotation * Math.PI / 180;
    const mapX = centerX + (dx * Math.cos(radians) + dy * Math.sin(radians)) / currentZoom;
    const mapY = centerY + (-dx * Math.sin(radians) + dy * Math.cos(radians)) / currentZoom;
    const percentX = mapX / mapSize * 100;
    const percentY = mapY / mapHeight * 100;
    let closest: Building | null = null;
    let closestDistance = Number.POSITIVE_INFINITY;
    for (const building of buildings) {
      if (building.mapX == null || building.mapY == null) continue;
      const distance = Math.hypot(Number(building.mapX) - percentX, Number(building.mapY) - percentY);
      if (distance < closestDistance) {
        closest = building;
        closestDistance = distance;
      }
    }
    if (closest && closestDistance <= 5 / currentZoom) onSelect(closest);
  }, [buildings, mapHeight, mapSize, onSelect]);

  const stopFollowing = useCallback(() => {
    setFollowing(false);
    setHeadingError("");
    followingOnUI.value = false;
    rotation.value = withTiming(0, { duration: 250 });
  }, [followingOnUI, rotation]);

  const beginHeadingWatch = useCallback(async () => {
    if (Platform.OS === "web" || headingSubscription.current) return;
    const requestId = ++headingRequest.current;
    try {
      const subscription = await Location.watchHeadingAsync((value) => {
        const rawHeading = value.trueHeading >= 0 ? value.trueHeading : value.magHeading;
        if (!Number.isFinite(rawHeading)) return;
        setHeadingAvailable(true);
        setHeadingAccuracy(Number.isFinite(value.accuracy) ? value.accuracy : null);
        const previousRaw = previousRawHeading.current;
        if (previousRaw === null) {
          previousRawHeading.current = rawHeading;
          headingRef.current = rawHeading;
          setHeading(rawHeading);
          return;
        }
        const change = shortestAngle(previousRaw, rawHeading);
        if (Math.abs(change) < 3) return;
        previousRawHeading.current = rawHeading;
        headingRef.current += change;
        setHeading(headingRef.current);
      }, (reason) => {
        headingSubscription.current?.remove();
        headingSubscription.current = null;
        setHeadingError("Compass heading is unavailable: " + reason);
        setHeadingAvailable(false);
        setFollowing(false);
        followingOnUI.value = false;
      });
      if (requestId !== headingRequest.current) subscription.remove();
      else headingSubscription.current = subscription;
    } catch {
      setHeadingError("Compass heading is unavailable. Check location permission and try again.");
      setHeadingAvailable(false);
      setFollowing(false);
      followingOnUI.value = false;
    }
  }, [followingOnUI]);

  const startFollow = useCallback(async () => {
    if (following) {
      stopFollowing();
      return;
    }
    setHeadingError("");
    setFollowing(true);
    followingOnUI.value = true;

    if (Platform.OS === "web") {
      setHeadingError("Compass follow is available in the mobile app on a device with a compass.");
      setFollowing(false);
      followingOnUI.value = false;
      return;
    }
    await onStartTracking();
  }, [following, followingOnUI, onStartTracking, stopFollowing]);

  useEffect(() => {
    const shouldWatchHeading = following || routeTarget != null;
    const stopWatch = () => {
      headingRequest.current += 1;
      headingSubscription.current?.remove();
      headingSubscription.current = null;
      setHeadingAvailable(false);
    };
    if (Platform.OS !== "web" && shouldWatchHeading && AppState.currentState === "active") void beginHeadingWatch();
    else if (!shouldWatchHeading) stopWatch();
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active") stopWatch();
      else if (Platform.OS !== "web" && shouldWatchHeading) void beginHeadingWatch();
    });
    return () => { listener.remove(); stopWatch(); };
  }, [beginHeadingWatch, following, routeTarget?.id]);

  const resetNorth = useCallback(() => {
    stopFollowing();
    zoom.value = withTiming(MIN_ZOOM, { duration: 250 });
    translateX.value = withTiming(0, { duration: 250 });
    translateY.value = withTiming(0, { duration: 250 });
    rotation.value = withTiming(0, { duration: 250 });
  }, [rotation, stopFollowing, translateX, translateY, zoom]);

  useEffect(() => () => {
    headingRequest.current += 1;
    headingSubscription.current?.remove();
    headingSubscription.current = null;
  }, []);

  useEffect(() => {
    followingOnUI.value = following;
    const positionX = livePosition ? livePosition.x / 100 * mapSize : mapSize / 2;
    const positionY = livePosition ? livePosition.y / 100 * mapHeight : mapHeight / 2;
    userX.value = positionX;
    userY.value = positionY;
    if (!following) {
      rotation.value = withTiming(0, { duration: 250 });
      return;
    }
    const mapRotation = followMapRotationDegrees(heading, northCorrectionDegrees);
    const radians = mapRotation * Math.PI / 180;
    rotation.value = withTiming(mapRotation, { duration: 250 });
    if (livePosition && mapSize > 0) {
      const dx = positionX - mapSize / 2;
      const dy = positionY - mapHeight / 2;
      const scale = zoom.value;
      translateX.value = withTiming(-scale * (dx * Math.cos(radians) - dy * Math.sin(radians)), { duration: 250 });
      translateY.value = withTiming(-scale * (dx * Math.sin(radians) + dy * Math.cos(radians)), { duration: 250 });
    }
  }, [following, heading, northCorrectionDegrees, livePosition?.x, livePosition?.y, mapHeight, mapSize, followingOnUI, rotation, translateX, translateY, userX, userY, zoom]);

  const mapAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { rotateZ: rotation.value + "deg" },
      { scale: zoom.value },
    ],
  }));

  const pinchStartScale = useSharedValue(MIN_ZOOM);
  const pinchStartX = useSharedValue(0);
  const pinchStartY = useSharedValue(0);
  const pinchFocalX = useSharedValue(0);
  const pinchFocalY = useSharedValue(0);
  const panStartX = useSharedValue(0);
  const panStartY = useSharedValue(0);

  const gestures = useMemo(() => {
    const pan = Gesture.Pan()
      .maxPointers(1)
      .minDistance(8)
      .enabled(!following)
      .onStart(() => {
        panStartX.value = translateX.value;
        panStartY.value = translateY.value;
      })
      .onUpdate((event) => {
        const maxX = Math.max(0, (mapSize * zoom.value - frameWidth) / 2);
        const maxY = Math.max(0, (mapHeight * zoom.value - frameHeight) / 2);
        translateX.value = clamp(panStartX.value + event.translationX, -maxX, maxX);
        translateY.value = clamp(panStartY.value + event.translationY, -maxY, maxY);
      });

    const pinch = Gesture.Pinch()
      .onStart((event) => {
        pinchStartScale.value = zoom.value;
        pinchStartX.value = translateX.value;
        pinchStartY.value = translateY.value;
        pinchFocalX.value = event.focalX;
        pinchFocalY.value = event.focalY;
      })
      .onUpdate((event) => {
        const nextScale = clamp(pinchStartScale.value * event.scale, MIN_ZOOM, MAX_ZOOM);
        const ratio = nextScale / pinchStartScale.value;
        zoom.value = nextScale;
        if (followingOnUI.value) {
          const radians = rotation.value * Math.PI / 180;
          const dx = userX.value - mapSize / 2;
          const dy = userY.value - mapHeight / 2;
          translateX.value = -nextScale * (dx * Math.cos(radians) - dy * Math.sin(radians));
          translateY.value = -nextScale * (dx * Math.sin(radians) + dy * Math.cos(radians));
        } else {
          const centerX = mapSize / 2;
          const centerY = mapHeight / 2;
          translateX.value = pinchFocalX.value - centerX - (pinchFocalX.value - centerX - pinchStartX.value) * ratio;
          translateY.value = pinchFocalY.value - centerY - (pinchFocalY.value - centerY - pinchStartY.value) * ratio;
          const maxX = Math.max(0, (mapSize * nextScale - frameWidth) / 2);
          const maxY = Math.max(0, (mapHeight * nextScale - frameHeight) / 2);
          translateX.value = clamp(translateX.value, -maxX, maxX);
          translateY.value = clamp(translateY.value, -maxY, maxY);
        }
      });

    const tap = Gesture.Tap()
      .maxDuration(250)
      .maxDistance(8)
      .onEnd((event, success) => {
        if (success) runOnJS(onMapTap)(event.x, event.y, zoom.value, translateX.value, translateY.value, rotation.value);
      });

    return Gesture.Simultaneous(pan, pinch, tap);
  }, [following, frameHeight, frameWidth, mapHeight, mapSize, onMapTap, panStartX, panStartY, pinchFocalX, pinchFocalY, pinchStartScale, pinchStartX, pinchStartY, translateX, translateY, userX, userY, followingOnUI, zoom, rotation]);

  const availableBuildings = buildings.filter((building) => building.mapX != null && building.mapY != null);
  const validRoutePoints = routePoints?.filter((point) => Number.isFinite(point.x) && point.x >= 0 && point.x <= 100
    && Number.isFinite(point.y) && point.y >= 0 && point.y <= 100) ?? [];
  const canDrawRoute = !!livePosition && livePosition.x >= 0 && livePosition.x <= 100 && livePosition.y >= 0 && livePosition.y <= 100
    && validRoutePoints.length >= 2;
  const mapRoutePoints = canDrawRoute && livePosition ? [livePosition, ...validRoutePoints] : [];
  const routeLines = mapRoutePoints.slice(1).map((end, index) => ({ start: mapRoutePoints[index], end }));
  const userDirectionDegrees = headingAvailable ? heading - northCorrectionDegrees : null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <View style={styles.frame} onLayout={onFrameLayout}>
        {mapSize > 0 && (
          <GestureDetector gesture={gestures}>
            <View style={{ width: mapSize, height: mapHeight, alignItems: "center", justifyContent: "center" }}>
              <Animated.View style={[{ width: mapSize, height: mapHeight }, mapAnimatedStyle]}>
                <ExpoImage
                  source={require("../../assets/images/campus-map.png")}
                  style={StyleSheet.absoluteFill}
                  contentFit="fill"
                  accessibilityLabel="Illustrated map of the UCU campus"
                  transition={150}
                />
              </Animated.View>
              {routeLines.map((segment, index) => <MapRouteLine
                key={"route-segment-" + index}
                start={{ x: segment.start.x / 100 * mapSize, y: segment.start.y / 100 * mapHeight }}
                end={{ x: segment.end.x / 100 * mapSize, y: segment.end.y / 100 * mapHeight }}
                values={{ mapSize, mapHeight, zoom, translateX, translateY, rotation }}
              />)}
              {availableBuildings.map((building) => {
                return <MapPin key={building.id} building={building} selected={selected?.id === building.id} onSelect={onSelect} values={{ mapSize, mapHeight, zoom, translateX, translateY, rotation }} />;
              })}
              {livePosition && livePosition.x >= 0 && livePosition.x <= 100 && livePosition.y >= 0 && livePosition.y <= 100 && (
                <>
                  <MapAccuracyCircle x={livePosition.x / 100 * mapSize} y={livePosition.y / 100 * mapHeight} radiusPixels={accuracyRadius} values={{ mapSize, mapHeight, zoom, translateX, translateY, rotation }} />
                  <MapUserDot x={livePosition.x / 100 * mapSize} y={livePosition.y / 100 * mapHeight} directionDegrees={userDirectionDegrees} values={{ mapSize, mapHeight, zoom, translateX, translateY, rotation }} />
                </>
              )}
              {!availableBuildings.length && !loading && !error && (
                <View pointerEvents="none" style={styles.mapNotice}>
                  <Ionicons name="pin-outline" size={17} color={theme.colors.primary} />
                  <Text style={styles.mapNoticeText}>Add map_x and map_y to buildings to place markers here.</Text>
                </View>
              )}
            </View>
          </GestureDetector>
        )}
        <View pointerEvents="box-none" style={styles.controls}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={following ? "Turn off follow me" : "Follow me"} style={[styles.followButton, following && styles.followButtonActive]} onPress={() => void startFollow()}>
            <Ionicons name={following ? "navigate" : "locate-outline"} size={16} color={following ? theme.colors.white : theme.colors.primary} />
            <Text style={[styles.followText, following && styles.followTextActive]}>{following ? "Following" : "Follow me"}</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Reset map north-up and zoom" style={styles.compassButton} onPress={resetNorth}>
            <Ionicons name="compass-outline" size={19} color={theme.colors.primary} />
          </TouchableOpacity>
        </View>
        {routeTarget && <View style={styles.routeBanner}>
          <View style={styles.routeBannerCopy}>
            <Text style={styles.routeBannerTitle}>Route to {routeTarget.name}</Text>
            <Text style={styles.routeBannerText}>{routeMessage || (canDrawRoute ? "Yellow line follows saved pathway segments." : "A connected pathway route is not available yet.")}</Text>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Clear direction preview" style={styles.clearRouteButton} onPress={onClearRoute}><Ionicons name="close" size={18} color={theme.colors.secondaryText} /></TouchableOpacity>
        </View>}
        {loading && <LoadingState message="Loading campus map..." style={styles.loading} />}
        {!!error && <View style={styles.error}><ErrorBanner message={error} onRetry={onRetry} /></View>}
        {!!headingError && <View style={styles.headingError}><ErrorBanner message={headingError} onRetry={() => void startFollow()} /></View>}
        {(following || routeTarget != null) && Platform.OS !== "web" && (headingAccuracy == null || headingAccuracy < 0 || headingAccuracy > 25) && <View style={styles.compassNotice}><Text style={styles.compassNoticeText}>Calibrate compass (wave in a figure 8)</Text></View>}
      </View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  frame: { flex: 1, minHeight: 210, width: "100%", alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: theme.colors.light },
  pinAnchor: { position: "absolute", width: 31, height: 31, marginLeft: -15, marginTop: -15, alignItems: "center", justifyContent: "center" },
  marker: { width: 31, height: 31, borderRadius: 16, backgroundColor: theme.colors.primary, borderWidth: 2, borderColor: theme.colors.white, alignItems: "center", justifyContent: "center", elevation: 4, shadowColor: theme.colors.text, shadowOpacity: 0.2, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
  markerActive: { backgroundColor: theme.colors.warning, zIndex: 2 },
  markerLabel: { position: "absolute", left: 34, top: 1, maxWidth: 110, color: theme.colors.white, fontSize: 10, fontWeight: "800", backgroundColor: theme.colors.primary, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 7, overflow: "hidden", elevation: 3 },
  userMarker: { position: "absolute", width: 26, height: 26, marginLeft: -13, marginTop: -13, borderRadius: 13, borderWidth: 3, borderColor: theme.colors.white, backgroundColor: theme.colors.success, alignItems: "center", justifyContent: "center", zIndex: 5, elevation: 8 },
  userMarkerDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: theme.colors.success, borderWidth: 1, borderColor: theme.colors.white },
  userDirection: { position: "absolute", left: 0, top: 0, width: 26, height: 26, alignItems: "center", justifyContent: "flex-start", zIndex: 6 },
  userDirectionHalo: { position: "absolute", top: -11, width: 0, height: 0, borderLeftWidth: 8, borderRightWidth: 8, borderBottomWidth: 16, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: theme.colors.white },
  userDirectionTip: { position: "absolute", top: -8, width: 0, height: 0, borderLeftWidth: 5, borderRightWidth: 5, borderBottomWidth: 11, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: theme.colors.warning },
  accuracyCircle: { position: "absolute", borderRadius: 999, borderWidth: 1, borderColor: theme.colors.success, backgroundColor: "rgba(22, 163, 74, 0.12)", zIndex: 4 },
  routeLine: { position: "absolute", height: 8, marginTop: -4, borderRadius: 4, borderWidth: 2, borderColor: theme.colors.white, backgroundColor: theme.colors.warning, zIndex: 3, elevation: 6, shadowColor: theme.colors.text, shadowOpacity: 0.35, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  routeBanner: { position: "absolute", left: 12, right: 12, bottom: 12, minHeight: 54, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: theme.colors.white, elevation: 4 },
  routeBannerCopy: { flex: 1 },
  routeBannerTitle: { color: theme.colors.primary, fontSize: 11, fontWeight: "800" },
  routeBannerText: { color: theme.colors.secondaryText, fontSize: 10, marginTop: 2 },
  clearRouteButton: { width: 34, height: 34, alignItems: "center", justifyContent: "center" },
  mapNotice: { position: "absolute", left: 12, right: 12, bottom: 12, backgroundColor: theme.colors.white, borderRadius: 12, paddingHorizontal: 11, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 7 },
  mapNoticeText: { flex: 1, color: theme.colors.secondaryText, fontSize: 10, fontWeight: "600" },
  controls: { position: "absolute", top: 12, right: 12, flexDirection: "row", gap: 8, alignItems: "center" },
  followButton: { minHeight: 38, paddingHorizontal: 12, borderRadius: 19, backgroundColor: theme.colors.white, flexDirection: "row", gap: 6, alignItems: "center", elevation: 3 },
  followButtonActive: { backgroundColor: theme.colors.primary },
  followText: { color: theme.colors.primary, fontSize: 12, fontWeight: "700" },
  followTextActive: { color: theme.colors.white },
  compassButton: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.white, elevation: 3 },
  loading: { position: "absolute", top: 10, left: 10, backgroundColor: theme.colors.white, borderRadius: 10 },
  error: { position: "absolute", left: 12, right: 12, top: 60 },
  headingError: { position: "absolute", left: 12, right: 12, top: 110 },
  compassNotice: { position: "absolute", left: 12, right: 12, top: 112, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: "#FDE68A", backgroundColor: "#FFFBEB" },
  compassNoticeText: { color: "#92400E", fontSize: 11, fontWeight: "700" },
});
