/**
 * Model discovery API service function (`GET /api/v1/models`).
 */

import type { ModelsListResponse } from "../types/api";
import { apiRequest } from "./client";

/**
 * Fetch configured LLM provider status and available models for selection.
 */
export async function fetchModels(): Promise<ModelsListResponse> {
  return apiRequest<ModelsListResponse>("/api/v1/models");
}
