
import { apiRequest } from "./client";
import { getFacilities, getFacility } from "./facilities";
export type { Facility } from "./facilities";

export type Announcement = { id: number; title: string; description: string; eventDate: string | null; important: boolean; createdAt: string | null };
export type FaqEntry = { id: number; question: string; answer: string };
export type UserProfile = { userId: number; fullName: string; identifier: string; email: string; course: string | null; role: "student" | "visitor" | "admin" };
export type Favorite = { id: number; targetType: "building" | "facility" | "pathway"; targetId: number; createdAt: string | null };
export type RecentSearch = { id: number; queryText: string; targetType: "building" | "facility" | null; targetId: number | null; createdAt: string | null };
export type SystemSetting = { settingKey: string; settingValue: string | null; updatedAt: string | null };
export type AccessibilityPreferences = {
  preferAccessiblePathways: boolean; avoidStairs: boolean; preferRamps: boolean; accessibleEntrances: boolean;
};

export { getFacilities, getFacility };
export const getSystemSettings = (token: string) => apiRequest<SystemSetting[]>("/api/settings", { token });
export const getAnnouncements = (token: string) => apiRequest<Announcement[]>("/api/announcements", { token });
export const getFaqEntries = (token: string) => apiRequest<FaqEntry[]>("/api/faq", { token });
export const getUserProfile = (token: string) => apiRequest<UserProfile>("/api/users/me", { token });
export const getFavorites = (token: string) => apiRequest<Favorite[]>("/api/favorites", { token });
export const addFavorite = (token: string, targetType: Favorite["targetType"], targetId: number) =>
  apiRequest<Favorite>("/api/favorites", { method: "POST", body: { targetType, targetId }, token });
export const removeFavorite = (token: string, targetType: Favorite["targetType"], targetId: number) =>
  apiRequest<void>(`/api/favorites?targetType=${targetType}&targetId=${targetId}`, { method: "DELETE", token });
export const getRecentSearches = (token: string) => apiRequest<RecentSearch[]>("/api/recent-searches", { token });
export const addRecentSearch = (token: string, queryText: string, targetType?: RecentSearch["targetType"], targetId?: number) =>
  apiRequest<RecentSearch>("/api/recent-searches", { method: "POST", body: { queryText, targetType, targetId }, token });
export const clearRecentSearches = (token: string) => apiRequest<void>("/api/recent-searches", { method: "DELETE", token });
export const getAccessibilityPreferences = (token: string) => apiRequest<AccessibilityPreferences>("/api/accessibility-preferences", { token });
export const saveAccessibilityPreferences = (token: string, body: AccessibilityPreferences) =>
  apiRequest<AccessibilityPreferences>("/api/accessibility-preferences", { method: "PUT", body, token });

