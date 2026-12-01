import { useCallback, useEffect, useState } from "react";
import { AccessibilityPreferences, getAccessibilityPreferences, saveAccessibilityPreferences } from "../api/studentFeatures";
import { getToken } from "./authStorage";

export const defaultAccessibilityPreferences: AccessibilityPreferences = {
  preferAccessiblePathways: false,
  avoidStairs: false,
  preferRamps: false,
  accessibleEntrances: false,
};

type Snapshot = { preferences: AccessibilityPreferences; loading: boolean; saving: boolean; error: string };
let snapshot: Snapshot = { preferences: defaultAccessibilityPreferences, loading: false, saving: false, error: "" };
let loadedToken: string | null = null;
let loadPromise: Promise<void> | null = null;
const listeners = new Set<(value: Snapshot) => void>();

function publish(next: Snapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener(snapshot));
}

async function loadPreferences(force = false) {
  const token = await getToken();
  if (!token) {
    publish({ ...snapshot, loading: false, error: "Sign in to load accessibility preferences." });
    return;
  }
  if (!force && loadedToken === token) return;
  if (loadPromise) return loadPromise;
  publish({ ...snapshot, loading: true, error: "" });
  loadPromise = (async () => {
    try {
      const preferences = { ...(await getAccessibilityPreferences(token)), avoidStairs: false };
      loadedToken = token;
      publish({ ...snapshot, preferences, loading: false, error: "" });
    } catch (error) {
      publish({ ...snapshot, loading: false, error: error instanceof Error ? error.message : "Could not load accessibility preferences." });
    } finally {
      loadPromise = null;
    }
  })();
  return loadPromise;
}

export function useAccessibilityPreferences() {
  const [current, setCurrent] = useState(snapshot);
  useEffect(() => {
    const listener = (value: Snapshot) => setCurrent(value);
    listeners.add(listener);
    void loadPreferences();
    return () => { listeners.delete(listener); };
  }, []);

  const refresh = useCallback(() => loadPreferences(true), []);
  const save = useCallback(async (preferences: AccessibilityPreferences) => {
    const token = await getToken();
    if (!token) throw new Error("Please sign in again.");
    publish({ ...snapshot, saving: true, error: "" });
    try {
      const supportedPreferences = { ...preferences, avoidStairs: false };
      const saved = { ...(await saveAccessibilityPreferences(token, supportedPreferences)), avoidStairs: false };
      loadedToken = token;
      publish({ ...snapshot, preferences: saved, saving: false, error: "" });
      return saved;
    } catch (error) {
      publish({ ...snapshot, saving: false, error: error instanceof Error ? error.message : "Could not save accessibility preferences." });
      throw error;
    }
  }, []);

  return { ...current, refresh, save };
}
