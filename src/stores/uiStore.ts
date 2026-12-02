/**
 * Zustand UI state store for theme mode, notifications, rate-limit notices,
 * responsive sidebar drawers, and settings modal visibility.
 */

import { create } from "zustand";
import type { ThemeMode } from "../types/api";

/** Severity levels supported by the global MUI Snackbar Alert. */
export type SnackbarSeverity = "success" | "info" | "warning" | "error";

/** Global toast notification state. */
export interface SnackbarState {
  open: boolean;
  message: string;
  severity: SnackbarSeverity;
}

/** Rate-limit cooldown metadata captured from HTTP 429 responses. */
export interface RateLimitNotice {
  retryAfterSec: number;
  detail: string;
}

/** State and actions exposed by `useUiStore`. */
export interface UiState {
  authThemeMode: ThemeMode;
  setAuthThemeMode: (mode: ThemeMode) => void;
  workspaceThemeMode: ThemeMode | null;
  setWorkspaceThemeMode: (mode: ThemeMode | null) => void;
  snackbar: SnackbarState;
  showSnackbar: (message: string, severity?: SnackbarSeverity) => void;
  closeSnackbar: () => void;
  rateLimitNotice: RateLimitNotice | null;
  setRateLimitNotice: (notice: RateLimitNotice) => void;
  clearRateLimitNotice: () => void;
  mobileSidebarOpen: boolean;
  setMobileSidebarOpen: (open: boolean) => void;
  desktopSidebarOpen: boolean;
  setDesktopSidebarOpen: (open: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
}

/** Global UI store shared by `App.tsx`, `apiClient`, layout drawers, and dialogs. */
export const useUiStore = create<UiState>((set) => ({
  // WHY: Unauthenticated auth pages default to dark Charcoal mode per UX spec;
  // post-login workspace theme syncs dynamically from `user_settings.theme_mode`
  // via `workspaceThemeMode` and resets to `null` on logout/401 so `/login`
  // and `/register` always respect `authThemeMode`.
  authThemeMode: "dark",
  setAuthThemeMode: (mode: ThemeMode) => set({ authThemeMode: mode }),
  workspaceThemeMode: null,
  setWorkspaceThemeMode: (mode: ThemeMode | null) => set({ workspaceThemeMode: mode }),

  snackbar: {
    open: false,
    message: "",
    severity: "info",
  },
  showSnackbar: (message: string, severity: SnackbarSeverity = "info") =>
    set({
      snackbar: {
        open: true,
        message,
        severity,
      },
    }),
  closeSnackbar: () =>
    set((state) => ({
      snackbar: {
        ...state.snackbar,
        open: false,
      },
    })),

  rateLimitNotice: null,
  setRateLimitNotice: (notice: RateLimitNotice) => set({ rateLimitNotice: notice }),
  clearRateLimitNotice: () => set({ rateLimitNotice: null }),

  mobileSidebarOpen: false,
  setMobileSidebarOpen: (open: boolean) => set({ mobileSidebarOpen: open }),

  desktopSidebarOpen: true,
  setDesktopSidebarOpen: (open: boolean) => set({ desktopSidebarOpen: open }),

  settingsOpen: false,
  setSettingsOpen: (open: boolean) => set({ settingsOpen: open }),
}));
