import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking } from "react-native";
import * as Location from "expo-location";

import { getSystemSettings } from "../api/studentFeatures";
import { getToken } from "./authStorage";
import type { Coordinate } from "./geo";
import { haversineMeters } from "./geo";


export type LocationIssue = { message: string; action?: "settings" };
type Fix = { coordinate: Coordinate; accuracy: number | null; timestamp: number };
const LOCATION_TIMEOUT_MS = 15_000;
const DEFAULT_ACCURACY_THRESHOLD_METERS = 20;
const MAX_WALKING_SPEED_METERS_PER_SECOND = 4.5;
const MIN_JUMP_CONFIRMATION_DISTANCE_METERS = 8;
const MAX_JUMP_CONFIRMATION_WINDOW_MS = 8_000;

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), LOCATION_TIMEOUT_MS);
    promise.then((value) => { clearTimeout(timer); resolve(value); }, (reason) => { clearTimeout(timer); reject(reason); });
  });
}

function getIssue(reason: unknown): LocationIssue {
  const message = reason instanceof Error ? reason.message.toLowerCase() : "";
  if (message.includes("permission")) return { message: "Location permission changed. Allow location access for UCUNav to continue." };
  if (message === "timeout" || message.includes("timeout")) {
    return { message: "GPS is taking too long or has no signal. Move to an open area and try again." };
  }
  return { message: "Your location is unavailable right now. Check your GPS signal and try again." };
}

export function useCampusLocation() {
  const [deviceCoordinate, setDeviceCoordinate] = useState<Coordinate | null>(null);
  const [rawCoordinate, setRawCoordinate] = useState<Coordinate | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [accuracyThresholdMeters, setAccuracyThresholdMeters] = useState(DEFAULT_ACCURACY_THRESHOLD_METERS);
  const [permissionState, setPermissionState] = useState("unknown");
  const [tracking, setTracking] = useState(false);
  const [error, setError] = useState<LocationIssue | null>(null);


  const subscription = useRef<Location.LocationSubscription | null>(null);
  const starting = useRef(false);
  const wantsTracking = useRef(false);
  const lastFix = useRef<Fix | null>(null);
  const pendingJump = useRef<Fix | null>(null);
  const accuracyThreshold = useRef(DEFAULT_ACCURACY_THRESHOLD_METERS);


  useEffect(() => { accuracyThreshold.current = accuracyThresholdMeters; }, [accuracyThresholdMeters]);

  useEffect(() => {
    let active = true;
    void getToken().then((token) => token ? getSystemSettings(token) : []).then((settings) => {
      const configured = Number(settings.find((item) => item.settingKey === "gps_accuracy_threshold_meters")?.settingValue);
      if (active && Number.isFinite(configured) && configured > 0) setAccuracyThresholdMeters(configured);
    }).catch(() => { /* Keep the documented 20 m default if settings are offline. */ });
    return () => { active = false; };
  }, []);

  const removeSubscription = useCallback(() => {
    subscription.current?.remove();
    subscription.current = null;
    setTracking(false);
  }, []);

  const stopTracking = useCallback(() => {
    wantsTracking.current = false;
    lastFix.current = null;
    removeSubscription();
  }, [removeSubscription]);

  const acceptPosition = useCallback((position: Location.LocationObject) => {
    const latitude = position.coords.latitude;
    const longitude = position.coords.longitude;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
    const timestamp = Number.isFinite(position.timestamp) ? position.timestamp : Date.now();
    const accuracy = Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null;
    const previous = lastFix.current;
    if (previous && timestamp <= previous.timestamp) return;

    const coordinate = { latitude, longitude };
    setRawCoordinate(coordinate);
    let confirmedJump = false;

    if (previous) {
      const elapsedSeconds = Math.max(0.1, (timestamp - previous.timestamp) / 1000);
      const jumpMeters = haversineMeters(previous.coordinate, coordinate);
      const uncertaintyAllowance = Math.min(
        8,
        Math.max(4, ((previous.accuracy ?? accuracyThreshold.current) + (accuracy ?? accuracyThreshold.current)) * 0.125),
      );
      const plausibleMovementMeters = Math.max(
        12,
        MAX_WALKING_SPEED_METERS_PER_SECOND * elapsedSeconds + uncertaintyAllowance,
      );

      if (jumpMeters > plausibleMovementMeters) {
        const pending = pendingJump.current;
        const pendingIsFresh = pending != null
          && timestamp > pending.timestamp
          && timestamp - pending.timestamp <= MAX_JUMP_CONFIRMATION_WINDOW_MS;
        const confirmationDistance = pending
          ? Math.max(MIN_JUMP_CONFIRMATION_DISTANCE_METERS, Math.min(20, ((pending.accuracy ?? 0) + (accuracy ?? 0)) * 0.5))
          : 0;
        const confirmsJump = pendingIsFresh
          && pending != null
          && haversineMeters(pending.coordinate, coordinate) <= confirmationDistance;

        if (!confirmsJump) {
          pendingJump.current = { coordinate, accuracy, timestamp };
          return;
        }
        confirmedJump = true;
      }
    }
    pendingJump.current = null;

    // Require two nearby fixes before moving across an implausible jump. This rejects
    // isolated multipath spikes even when Android reports a deceptively good accuracy.
    const accuracyRatio = accuracy == null
      ? 0
      : accuracyThreshold.current / Math.max(accuracy, accuracyThreshold.current * 0.25);
    const confidence = Math.max(0, Math.min(1, accuracyRatio));
    const alpha = confirmedJump ? 1 : previous ? 0.15 + confidence * 0.5 : 1;
    const filtered = previous && !confirmedJump ? {
      latitude: previous.coordinate.latitude + (latitude - previous.coordinate.latitude) * alpha,
      longitude: previous.coordinate.longitude + (longitude - previous.coordinate.longitude) * alpha,
    } : coordinate;

    lastFix.current = { coordinate: filtered, accuracy, timestamp };
    setDeviceCoordinate(filtered);
    setAccuracyMeters(accuracy);
    setLastUpdatedAt(timestamp);
    setError(null);
  }, []);


  const attachWatch = useCallback(async (allowPrompt: boolean) => {
    if (starting.current || subscription.current || !wantsTracking.current || AppState.currentState !== "active") return;

    starting.current = true;
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== "granted" && allowPrompt && permission.canAskAgain) {
        permission = await Location.requestForegroundPermissionsAsync();
      }
      setPermissionState(permission.status === "granted" ? "granted" : permission.canAskAgain ? "denied (can ask again)" : "blocked");
      if (permission.status !== "granted") {
        setError(permission.canAskAgain
          ? { message: "Location permission was denied. Allow location access to show your position and nearby distances." }
          : { message: "Location permission is blocked. Open Settings and allow location access for UCUNav.", action: "settings" });
        return;
      }
      try {
        if (!(await Location.hasServicesEnabledAsync())) {
          setError({ message: "Location services are turned off. Turn on GPS/location services and try again.", action: "settings" });
          return;
        }
      } catch { /* Web browsers may not expose a separate location-services status. */ }

      const watch = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 1 },
        acceptPosition,
        (reason) => {
          const text = String(reason).toLowerCase();
          if (text.includes("permission")) setPermissionState("denied or revoked");
          setError(getIssue(reason));
        },
      );
      if (!wantsTracking.current || AppState.currentState !== "active") {
        watch.remove();
        return;
      }
      subscription.current = watch;
      setTracking(true);
      void withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }))
        .then(acceptPosition)
        .catch((reason) => { if (!lastFix.current) setError(getIssue(reason)); });
    } catch (reason) {
      setError(getIssue(reason));
    } finally {
      starting.current = false;
    }
  }, [acceptPosition]);

  const startTracking = useCallback(async () => {
    wantsTracking.current = true;
    setError(null);
    if (!lastFix.current) {
      setAccuracyMeters(null);
      setLastUpdatedAt(null);
    }
    await attachWatch(true);
  }, [attachWatch]);

  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        removeSubscription();
        return;
      }
      void Location.getForegroundPermissionsAsync().then((permission) => {
        setPermissionState(permission.status === "granted" ? "granted" : permission.canAskAgain ? "denied (can ask again)" : "blocked");
        if (permission.status === "granted" && wantsTracking.current) void attachWatch(false);
        else if (permission.status !== "granted" && wantsTracking.current) setError({ message: "Location permission changed. Allow location access in Settings to resume tracking.", action: permission.canAskAgain ? undefined : "settings" });
      }).catch(() => { if (wantsTracking.current) void attachWatch(false); });
    });
    return () => listener.remove();
  }, [attachWatch, removeSubscription]);

  useEffect(() => () => {
    wantsTracking.current = false;
    subscription.current?.remove();
    subscription.current = null;
  }, []);

  const openSettings = useCallback(async () => {
    try { await Linking.openSettings(); }
    catch { setError({ message: "Could not open Settings. Enable location access in your device or browser settings." }); }
  }, []);

  return {
    coordinate: deviceCoordinate,
    rawCoordinate,
    tracking,
    accuracyMeters,
    lastUpdatedAt,
    accuracyThresholdMeters,
    permissionState,
    error,
    startTracking,
    stopTracking,




    openSettings,
  };
}
