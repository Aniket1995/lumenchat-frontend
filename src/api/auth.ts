/**
 * Authentication API service functions for registration, login, user profile
 * hydration, and ordered JWT revocation logout.
 */

import { useAuthStore } from "../stores/authStore";
import { useChatStreamStore } from "../stores/chatStreamStore";
import { useUiStore } from "../stores/uiStore";
import type {
  AuthTokenResponse,
  LoginRequest,
  LogoutResponse,
  RegisterRequest,
  UserOut,
} from "../types/api";
import { apiRequest } from "./client";
import { queryClient } from "./queryClient";

/** Register a new account via `POST /api/v1/auth/register`. */
export async function registerUser(
  payload: RegisterRequest,
): Promise<AuthTokenResponse> {
  return apiRequest<AuthTokenResponse>("/api/v1/auth/register", {
    method: "POST",
    json: payload,
  });
}

/** Authenticate an existing user via `POST /api/v1/auth/login`. */
export async function loginUser(
  payload: LoginRequest,
): Promise<AuthTokenResponse> {
  return apiRequest<AuthTokenResponse>("/api/v1/auth/login", {
    method: "POST",
    json: payload,
  });
}

/** Fetch the authenticated user's profile via `GET /api/v1/auth/me`. */
export async function fetchCurrentUser(): Promise<UserOut> {
  return apiRequest<UserOut>("/api/v1/auth/me");
}

/**
 * Revoke the active JWT on the backend before clearing local client state.
 *
 * // WHY: Ordered logout guarantees `Authorization: Bearer <token>` is still
 * // attached when `POST /api/v1/auth/logout` runs so the server revokes the
 * // token's `jti`; the `finally` block ensures client state always resets even
 * // if the network request fails or the token already expired.
 */
export async function logoutUser(onNavigate?: () => void): Promise<void> {
  try {
    await apiRequest<LogoutResponse>("/api/v1/auth/logout", {
      method: "POST",
    });
  } catch {
    // Proceed with local session cleanup even if server revocation fails.
  } finally {
    useChatStreamStore.getState().resetAll();
    useAuthStore.getState().clearToken();
    // WHY: Reset workspace theme to null so unauthenticated `/login` and `/register`
    // routes revert cleanly to `authThemeMode` instead of retaining the prior user's theme.
    useUiStore.getState().setWorkspaceThemeMode(null);
    queryClient.clear();
    onNavigate?.();
  }
}
