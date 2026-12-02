import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logoutUser } from "../../src/api/auth";
import {
  ApiClientError,
  apiRequest,
  registerUnauthorizedNavigator,
} from "../../src/api/client";
import { queryClient } from "../../src/api/queryClient";
import { AUTH_TOKEN_STORAGE_KEY, useAuthStore } from "../../src/stores/authStore";
import { useUiStore } from "../../src/stores/uiStore";

function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
  });
}

describe("apiClient & auth lifecycle", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    window.localStorage.clear();
    useAuthStore.getState().clearToken();
    useUiStore.getState().clearRateLimitNotice();
    useUiStore.getState().closeSnackbar();
    queryClient.clear();
    registerUnauthorizedNavigator(null);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    registerUnauthorizedNavigator(null);
  });

  it("injects Authorization Bearer header when token is present", async () => {
    useAuthStore.getState().setToken("jwt-token-123");
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }, 200));

    const result = await apiRequest<{ ok: boolean }>("/api/v1/auth/me");

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] ?? [];
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBe("Bearer jwt-token-123");
  });

  it("exempts /api/v1/auth/login and /api/v1/auth/register from 401 token clearing and redirect", async () => {
    useAuthStore.getState().setToken("existing-token");
    const unauthorizedNav = vi.fn();
    registerUnauthorizedNavigator(unauthorizedNav);

    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          detail: "Invalid email or password",
          code: "invalid_credentials",
          request_id: "req-login-401",
        },
        401,
      ),
    );

    await expect(
      apiRequest("/api/v1/auth/login", {
        method: "POST",
        json: { email: "demo@example.com", password: "wrong" },
      }),
    ).rejects.toMatchObject({
      status: 401,
      detail: "Invalid email or password",
      code: "invalid_credentials",
      requestId: "req-login-401",
    });

    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          detail: "Registration unauthorized",
          code: "auth_error",
          request_id: "req-reg-401",
        },
        401,
      ),
    );

    await expect(
      apiRequest("/api/v1/auth/register", {
        method: "POST",
        json: { email: "a@b.com", username: "ab", password: "password123" },
      }),
    ).rejects.toBeInstanceOf(ApiClientError);

    expect(useAuthStore.getState().token).toBe("existing-token");
    expect(unauthorizedNav).not.toHaveBeenCalled();
  });

  it("clears token, clears queryClient, and redirects on protected 401 responses", async () => {
    useAuthStore.getState().setToken("stale-token");
    queryClient.setQueryData(["me"], { id: "u1", email: "demo@example.com" });
    const unauthorizedNav = vi.fn();
    registerUnauthorizedNavigator(unauthorizedNav);

    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          detail: "Token revoked or expired",
          code: "token_invalid",
          request_id: "req-401",
        },
        401,
      ),
    );

    await expect(apiRequest("/api/v1/conversations")).rejects.toBeInstanceOf(
      ApiClientError,
    );

    expect(useAuthStore.getState().token).toBeNull();
    expect(window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)).toBeNull();
    expect(queryClient.getQueryData(["me"])).toBeUndefined();
    expect(unauthorizedNav).toHaveBeenCalledTimes(1);
  });

  it("handles 429 Retry-After delta seconds and X-RateLimit-Reset epoch delta math", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          detail: "Too many requests",
          code: "rate_limited",
          request_id: "req-429-a",
        },
        429,
        { "Retry-After": "18" },
      ),
    );

    await expect(apiRequest("/api/v1/models")).rejects.toMatchObject({
      status: 429,
    });
    expect(useUiStore.getState().rateLimitNotice).toEqual({
      retryAfterSec: 18,
      detail: "Too many requests",
    });

    vi.spyOn(Date, "now").mockReturnValue(1_700_000_000_000);
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          detail: "Window exceeded",
          code: "rate_limited",
          request_id: "req-429-b",
        },
        429,
        { "X-RateLimit-Reset": "1700000045" },
      ),
    );

    await expect(apiRequest("/api/v1/models")).rejects.toMatchObject({
      status: 429,
    });
    expect(useUiStore.getState().rateLimitNotice).toEqual({
      retryAfterSec: 45,
      detail: "Window exceeded",
    });
    expect(useUiStore.getState().snackbar.open).toBe(true);
    expect(useUiStore.getState().snackbar.severity).toBe("warning");
  });

  it("executes ordered logout with Bearer token before clearing token and queryClient", async () => {
    useAuthStore.getState().setToken("active-jwt");
    queryClient.setQueryData(["me"], { id: "u1" });
    const onNavigate = vi.fn();

    let observedAuthHeader: string | null = null;
    let tokenDuringRequest: string | null = null;

    fetchMock.mockImplementationOnce(async (_input, init) => {
      observedAuthHeader = new Headers(init?.headers).get("Authorization");
      tokenDuringRequest = useAuthStore.getState().token;
      return jsonResponse({ detail: "Logged out" }, 200);
    });

    await logoutUser(onNavigate);

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/auth/logout",
      expect.objectContaining({ method: "POST" }),
    );
    expect(observedAuthHeader).toBe("Bearer active-jwt");
    expect(tokenDuringRequest).toBe("active-jwt");
    expect(useAuthStore.getState().token).toBeNull();
    expect(queryClient.getQueryData(["me"])).toBeUndefined();
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });
});
