/**
 * Core authentication, user settings, model discovery, and error envelope DTOs.
 *
 * Mirrors `backend/app/schemas/auth.py`, `backend/app/schemas/settings.py`,
 * `backend/app/schemas/model.py`, and the global error envelope contract 1:1.
 */

/** Supported UI color themes persisted in `user_settings.theme_mode`. */
export type ThemeMode = "light" | "dark";

/** Public user representation returned by auth endpoints. */
export interface UserOut {
  id: string;
  email: string;
  username: string;
  created_at: string;
}

/** Response returned on successful registration or login. */
export interface AuthTokenResponse {
  access_token: string;
  token_type: "bearer";
  user: UserOut;
}

/** Payload for `POST /api/v1/auth/login`. */
export interface LoginRequest {
  email: string;
  password: string;
}

/** Payload for `POST /api/v1/auth/register`. */
export interface RegisterRequest {
  email: string;
  username: string;
  password: string;
}

/** Response returned on successful JWT revocation via `POST /api/v1/auth/logout`. */
export interface LogoutResponse {
  detail: string;
}

/** Public representation of a user's persistent UI and LLM settings. */
export interface SettingsOut {
  id: string;
  user_id: string;
  theme_mode: ThemeMode;
  default_model: string;
  system_prompt: string | null;
  temperature: number;
  stream_responses: boolean;
  enable_thinking: boolean;
  updated_at: string;
}

/**
 * Partial update payload for `PATCH /api/v1/settings`.
 *
 * // WHY: Only `system_prompt` is nullable in PostgreSQL; non-nullable columns
 * // must be omitted when unchanged rather than sent as `null` (which triggers 422).
 */
export interface SettingsUpdate {
  theme_mode?: ThemeMode;
  default_model?: string;
  system_prompt?: string | null;
  temperature?: number;
  stream_responses?: boolean;
  enable_thinking?: boolean;
}

/** Public metadata describing one discovered or fallback LLM model. */
export interface ModelInfo {
  name: string;
  size_bytes: number | null;
  available: boolean;
}

/** Response payload for `GET /api/v1/models`. */
export interface ModelsListResponse {
  provider: "ollama" | "mock";
  default_model: string;
  models: ModelInfo[];
}

/** Canonical backend HTTP error payload returned across all `/api/v1/*` routes. */
export interface ApiErrorEnvelope {
  detail: string;
  code: string;
  request_id: string;
}
