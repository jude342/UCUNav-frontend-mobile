// Place this at: src/utils/authStorage.ts
// Needs: npx expo install expo-secure-store

import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import type { AuthResponse } from "../api/auth";
import { clearApiMemoryCache } from "../api/memoryCache";

const SESSION_KEY = "ucunav_session";

export async function saveSession(session: AuthResponse) {
  clearApiMemoryCache();
  const value = JSON.stringify(session);

  // TEMP WEB TESTING: remove this web branch when browser testing is finished.
  if (Platform.OS === "web") {
    window.localStorage.setItem(SESSION_KEY, value);
    return;
  }

  await SecureStore.setItemAsync(SESSION_KEY, value);
}

export async function getSession(): Promise<AuthResponse | null> {
  // TEMP WEB TESTING: remove this web branch when browser testing is finished.
  const value =
    Platform.OS === "web"
      ? window.localStorage.getItem(SESSION_KEY)
      : await SecureStore.getItemAsync(SESSION_KEY);

  if (!value) {
    return null;
  }

  return JSON.parse(value) as AuthResponse;
}

export async function getStoredUser(): Promise<Omit<AuthResponse, "token"> | null> {
  const session = await getSession();
  if (!session) {
    return null;
  }

  return {
    userId: session.userId,
    fullName: session.fullName,
    identifier: session.identifier,
    role: session.role,
  };
}

export async function getToken(): Promise<string | null> {
  const session = await getSession();
  return session?.token ?? null;
}

export async function clearSession() {
  clearApiMemoryCache();
  // TEMP WEB TESTING: remove this web branch when browser testing is finished.
  if (Platform.OS === "web") {
    window.localStorage.removeItem(SESSION_KEY);
    return;
  }

  await SecureStore.deleteItemAsync(SESSION_KEY);
}

