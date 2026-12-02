/**
 * Zustand authentication token store backed by `localStorage`.
 *
 * Stores the active JWT bearer token under `auth_token` so session state
 * survives page reloads while remaining easy to inspect and clear atomically.
 */

import { create } from "zustand";

/** Storage key used to persist the JWT access token across reloads. */
export const AUTH_TOKEN_STORAGE_KEY = "auth_token";

function readStoredToken(): string | null {
  try {
    const value = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    return value && value.trim().length > 0 ? value : null;
  } catch {
    return null;
  }
}

function writeStoredToken(token: string): void {
  try {
    window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
  } catch {
    // WHY: Ignore storage quota or private-mode security errors so in-memory
    // auth state continues working even when localStorage is restricted.
  }
}

function removeStoredToken(): void {
  try {
    window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    // WHY: Mirror writeStoredToken resilience in restricted browser contexts.
  }
}

/** State and actions exposed by `useAuthStore`. */
export interface AuthState {
  token: string | null;
  setToken: (token: string) => void;
  clearToken: () => void;
}

/** Global auth token store consumed by `apiClient`, `ProtectedRoute`, and auth forms. */
export const useAuthStore = create<AuthState>((set) => ({
  token: typeof window !== "undefined" ? readStoredToken() : null,
  setToken: (token: string) => {
    writeStoredToken(token);
    set({ token });
  },
  clearToken: () => {
    removeStoredToken();
    set({ token: null });
  },
}));
