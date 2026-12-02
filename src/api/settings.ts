/**
 * User settings API service functions (`GET` and `PATCH /api/v1/settings`).
 */

import type { SettingsOut, SettingsUpdate } from "../types/api";
import { apiRequest } from "./client";

/**
 * Fetch the authenticated user's persistent UI and LLM settings.
 */
export async function fetchSettings(): Promise<SettingsOut> {
  return apiRequest<SettingsOut>("/api/v1/settings");
}

/**
 * Partially update the authenticated user's settings via `PATCH /api/v1/settings`.
 */
export async function updateSettings(payload: SettingsUpdate): Promise<SettingsOut> {
  return apiRequest<SettingsOut>("/api/v1/settings", {
    method: "PATCH",
    json: payload,
  });
}
