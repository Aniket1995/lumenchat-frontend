/**
 * Unified `fetch` HTTP client for REST requests, authenticated Blob downloads,
 * and raw `Response` SSE stream initialization.
 *
 * Centralizes Bearer token injection, `{ detail, code, request_id }` error
 * parsing, `/auth/login` & `/auth/register` 401 exemption, and HTTP 429
 * `Retry-After` / `X-RateLimit-Reset` cooldown extraction.
 */

import { useAuthStore } from "../stores/authStore";
import { useChatStreamStore } from "../stores/chatStreamStore";
import { useUiStore } from "../stores/uiStore";
import { queryClient } from "./queryClient";

const AUTH_EXEMPT_401_PATHS = new Set([
  "/api/v1/auth/login",
  "/api/v1/auth/register",
]);

const DEFAULT_RATE_LIMIT_RETRY_SEC = 60;

/**
 * Typed HTTP client error wrapping backend `{ detail, code, request_id }` payloads.
 */
export class ApiClientError extends Error {
  readonly status: number;
  readonly detail: string;
  readonly code: string;
  readonly requestId: string | null;

  constructor(
    status: number,
    detail: string,
    code = "http_error",
    requestId: string | null = null,
  ) {
    super(detail);
    this.name = "ApiClientError";
    this.status = status;
    this.detail = detail;
    this.code = code;
    this.requestId = requestId;
  }
}

/** Optional `fetch` parameters supporting an auto-serialized `json` body. */
export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: BodyInit | null;
  json?: unknown;
}

/** Result returned by `apiDownloadBlob` with sanitized attachment filename. */
export interface BlobDownloadResult {
  blob: Blob;
  filename: string | null;
}

type UnauthorizedNavigator = () => void;

let unauthorizedNavigator: UnauthorizedNavigator | null = null;

/**
 * Register a client-side SPA redirect callback invoked on protected HTTP 401s.
 *
 * // WHY: Allowing React Router's `navigate("/login", { replace: true })` to be
 * // registered avoids destructive full-page reloads while keeping a safe fallback
 * // when called outside mounted router context.
 */
export function registerUnauthorizedNavigator(
  navigator: UnauthorizedNavigator | null,
): void {
  unauthorizedNavigator = navigator;
}

function normalizeRequestPath(path: string): string {
  const withoutOrigin = path.startsWith("http://") || path.startsWith("https://")
    ? new URL(path).pathname
    : path;
  const queryIdx = withoutOrigin.indexOf("?");
  const cleanPath = queryIdx >= 0 ? withoutOrigin.slice(0, queryIdx) : withoutOrigin;
  return cleanPath.endsWith("/") && cleanPath.length > 1
    ? cleanPath.slice(0, -1)
    : cleanPath;
}

function parseErrorDetail(rawDetail: unknown, fallback: string): string {
  if (typeof rawDetail === "string" && rawDetail.trim().length > 0) {
    return rawDetail;
  }
  if (Array.isArray(rawDetail) && rawDetail.length > 0) {
    const messages = rawDetail
      .map((entry) => {
        if (typeof entry === "object" && entry !== null && "msg" in entry) {
          const msg = (entry as { msg: unknown }).msg;
          return typeof msg === "string" ? msg : null;
        }
        return null;
      })
      .filter((msg): msg is string => msg !== null);
    if (messages.length > 0) {
      return messages.join("; ");
    }
  }
  return fallback;
}

async function parseErrorEnvelope(response: Response): Promise<{
  detail: string;
  code: string;
  requestId: string | null;
}> {
  const headerRequestId = response.headers.get("X-Request-ID");
  const fallbackDetail = response.statusText || `HTTP ${response.status}`;

  try {
    const text = await response.text();
    if (!text) {
      return {
        detail: fallbackDetail,
        code: "http_error",
        requestId: headerRequestId,
      };
    }

    const parsed: unknown = JSON.parse(text);
    if (typeof parsed === "object" && parsed !== null) {
      const record = parsed as Record<string, unknown>;
      return {
        detail: parseErrorDetail(record.detail, fallbackDetail),
        code: typeof record.code === "string" ? record.code : "http_error",
        requestId:
          typeof record.request_id === "string" ? record.request_id : headerRequestId,
      };
    }
  } catch {
    // Ignore non-JSON error bodies and fall back to status text.
  }

  return {
    detail: fallbackDetail,
    code: "http_error",
    requestId: headerRequestId,
  };
}

function computeRetryAfterSeconds(headers: Headers): number {
  const retryAfterHeader = headers.get("Retry-After");
  if (retryAfterHeader !== null) {
    const parsedDelta = Number.parseInt(retryAfterHeader.trim(), 10);
    if (Number.isFinite(parsedDelta) && parsedDelta > 0) {
      return parsedDelta;
    }
  }

  // WHY: Backend rate-limiter emits `X-RateLimit-Reset` as UTC epoch seconds
  // (not delta seconds), so we subtract current epoch seconds and clamp to >= 1.
  const resetHeader = headers.get("X-RateLimit-Reset");
  if (resetHeader !== null) {
    const resetEpochSec = Number.parseInt(resetHeader.trim(), 10);
    if (Number.isFinite(resetEpochSec) && resetEpochSec > 0) {
      const nowEpochSec = Math.floor(Date.now() / 1000);
      return Math.max(1, resetEpochSec - nowEpochSec);
    }
  }

  return DEFAULT_RATE_LIMIT_RETRY_SEC;
}

function handleUnauthorizedResponse(path: string): void {
  const normalizedPath = normalizeRequestPath(path);
  // WHY: Invalid credentials on `/api/v1/auth/login` or `/api/v1/auth/register`
  // return HTTP 401/403 and must stay on the form to render inline validation errors
  // rather than clearing state or forcing a redirect.
  if (AUTH_EXEMPT_401_PATHS.has(normalizedPath)) {
    return;
  }

  useChatStreamStore.getState().resetAll();
  useAuthStore.getState().clearToken();
  // WHY: Clear hydrated workspace theme when a session expires so `/login` uses `authThemeMode`.
  useUiStore.getState().setWorkspaceThemeMode(null);
  queryClient.clear();

  if (unauthorizedNavigator) {
    unauthorizedNavigator();
    return;
  }

  if (typeof window !== "undefined" && window.location.pathname !== "/login") {
    window.location.assign("/login");
  }
}

function handleRateLimitResponse(headers: Headers, detail: string): void {
  const retryAfterSec = computeRetryAfterSeconds(headers);
  const uiStore = useUiStore.getState();
  uiStore.setRateLimitNotice({
    retryAfterSec,
    detail,
  });
  uiStore.showSnackbar(
    `Rate limit reached. Please retry in ${retryAfterSec}s.`,
    "warning",
  );
}

function extractFilenameFromDisposition(header: string | null): string | null {
  if (!header) {
    return null;
  }
  const utf8Match = /filename\*=UTF-8''([^;\r\n]+)/i.exec(header);
  const quotedMatch = /filename="([^"\r\n]+)"/i.exec(header);
  const plainMatch = /filename=([^;\r\n]+)/i.exec(header);
  const rawName = utf8Match?.[1] ?? quotedMatch?.[1] ?? plainMatch?.[1];
  if (!rawName) {
    return null;
  }
  const decoded = decodeURIComponent(rawName.trim());
  const baseName = decoded.split(/[\\/]/).pop()?.trim();
  return baseName && baseName.length > 0 ? baseName : null;
}

async function executeFetch(
  path: string,
  options: ApiRequestOptions = {},
): Promise<Response> {
  const { json, body, headers: initHeaders, ...restInit } = options;
  const headers = new Headers(initHeaders);

  const token = useAuthStore.getState().token;
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let resolvedBody: BodyInit | null | undefined = body;
  if (json !== undefined) {
    resolvedBody = JSON.stringify(json);
  }

  if (
    resolvedBody !== undefined &&
    resolvedBody !== null &&
    !(resolvedBody instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, {
    ...restInit,
    headers,
    body: resolvedBody,
  });

  if (!response.ok) {
    const parsedError = await parseErrorEnvelope(response);

    if (response.status === 401) {
      handleUnauthorizedResponse(path);
    } else if (response.status === 429) {
      handleRateLimitResponse(response.headers, parsedError.detail);
    }

    throw new ApiClientError(
      response.status,
      parsedError.detail,
      parsedError.code,
      parsedError.requestId,
    );
  }

  return response;
}

/**
 * Perform an authenticated JSON REST request and return the typed response body.
 */
export async function apiRequest<T>(
  path: string,
  options?: ApiRequestOptions,
): Promise<T> {
  const response = await executeFetch(path, options);
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

/**
 * Perform an authenticated `multipart/form-data` POST upload and return the typed response.
 *
 * // WHY: Delegating to `apiRequest` with a `FormData` body preserves single Bearer token
 * // injection and unified 401/429 handling while omitting `Content-Type` so the browser
 * // generates the multipart boundary automatically.
 */
export async function apiUploadFile<T>(
  path: string,
  formData: FormData,
  signal?: AbortSignal,
): Promise<T> {
  return apiRequest<T>(path, {
    method: "POST",
    body: formData,
    signal,
  });
}

/**
 * Perform an authenticated binary download and return the `Blob` + safe filename.
 */
export async function apiDownloadBlob(
  path: string,
  options?: ApiRequestOptions,
): Promise<BlobDownloadResult> {
  const response = await executeFetch(path, options);
  const blob = await response.blob();
  const filename = extractFilenameFromDisposition(
    response.headers.get("Content-Disposition"),
  );
  return { blob, filename };
}

/**
 * Perform an authenticated `fetch` returning the raw streaming `Response`
 * for `ReadableStream` SSE parsing while reusing unified 401/429 handling.
 */
export async function apiStreamFetch(
  path: string,
  options?: ApiRequestOptions,
): Promise<Response> {
  return executeFetch(path, options);
}
