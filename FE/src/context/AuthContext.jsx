import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { ApiError, authApi } from "../lib/api";

/**
 * Authentication state for the whole app.
 *
 * Session storage (college project): the JWT and a cached user object live in
 * localStorage so a refresh keeps the user signed in.
 *
 * SECURITY LIMITATION — XSS: anything in localStorage is readable by any script
 * running on this origin. If an attacker injects JavaScript into the page, they
 * can read the token and impersonate the user until it expires (7 days, no
 * server-side revocation). A production app should use HttpOnly, Secure cookies
 * with CSRF protection instead. Keep this in mind for the evaluation write-up.
 */
const TOKEN_KEY = "medisync_token";
const USER_KEY = "medisync_user";

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(readStoredUser);
  // True until the stored session has been checked against GET /api/auth/me.
  const [initializing, setInitializing] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)));
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Verify a stored token once, so an expired/invalid token never reaches a
  // protected page as if it were a valid session.
  useEffect(() => {
    const storedToken = localStorage.getItem(TOKEN_KEY);
    if (!storedToken) {
      setInitializing(false);
      return undefined;
    }

    const controller = new AbortController();

    (async () => {
      try {
        const payload = await authApi.me(storedToken, controller.signal);
        const freshUser = payload?.data?.user ?? null;
        if (!mounted.current) return;
        setToken(storedToken);
        setUser(freshUser);
        if (freshUser) localStorage.setItem(USER_KEY, JSON.stringify(freshUser));
      } catch (error) {
        if (!mounted.current || error?.name === "AbortError") return;

        if (error instanceof ApiError && error.isUnauthorized) {
          // Token expired, was revoked, or the account no longer exists.
          clearSession();
          setToken(null);
          setUser(null);
        }
        // Network failure: keep the cached session so a temporary outage does
        // not silently sign the user out; API calls will surface the error.
      } finally {
        if (mounted.current) setInitializing(false);
      }
    })();

    return () => controller.abort();
  }, []);

  const applyAuthPayload = useCallback((payload) => {
    const nextToken = payload?.data?.token;
    const nextUser = payload?.data?.user;
    if (!nextToken || !nextUser) {
      throw new ApiError("The server returned an unexpected response. Please try again.", 0);
    }
    writeSession(nextToken, nextUser);
    setToken(nextToken);
    setUser(nextUser);
    return nextUser;
  }, []);

  const signup = useCallback(
    async (values) => {
      const payload = await authApi.signup(values);
      return applyAuthPayload(payload);
    },
    [applyAuthPayload]
  );

  const login = useCallback(
    async (values) => {
      const payload = await authApi.login(values);
      return applyAuthPayload(payload);
    },
    [applyAuthPayload]
  );

  const logout = useCallback(() => {
    clearSession();
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      // A session counts as authenticated once a token and user are present.
      isAuthenticated: Boolean(token && user),
      initializing,
      signup,
      login,
      logout,
    }),
    [user, token, initializing, signup, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>.");
  }
  return context;
}
