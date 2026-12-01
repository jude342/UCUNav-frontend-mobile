import { useCallback, useEffect, useState } from "react";
import { getUserProfile, type UserProfile } from "../api/studentFeatures";
import { getToken } from "../utils/authStorage";

type AdminAccessState = {
  profile: UserProfile | null;
  token: string | null;
  loading: boolean;
  error: string;
  reload: () => void;
};

export function useAdminAccess(): AdminAccessState {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void (async () => {
      try {
        const currentToken = await getToken();
        if (!currentToken) throw new Error("Your session has expired. Please sign in again.");
        const currentProfile = await getUserProfile(currentToken);
        if (active) {
          setToken(currentToken);
          setProfile(currentProfile);
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Could not verify admin access.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [attempt]);

  return { profile, token, loading, error, reload };
}
