/**
 * Conversations API service functions for listing, CRUD mutations, and
 * authenticated Blob export downloads.
 */

import type {
  ConversationCreate,
  ConversationOut,
  ConversationUpdate,
  PaginatedConversations,
} from "../types/chat";
import { apiDownloadBlob, apiRequest } from "./client";

/** Query parameters accepted by `GET /api/v1/conversations`. */
export interface ConversationListParams {
  q?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

/**
 * Fetch paginated conversations with optional keyword and date-range filters.
 *
 * // WHY: Backend query aliases are `q`, `from`, `to`, `limit`, and `offset`;
 * // empty or undefined values are omitted so optional backend validation passes cleanly.
 */
export async function listConversations(
  params?: ConversationListParams,
): Promise<PaginatedConversations> {
  const searchParams = new URLSearchParams();

  if (params?.q && params.q.trim().length > 0) {
    searchParams.set("q", params.q.trim());
  }
  if (params?.from && params.from.trim().length > 0) {
    searchParams.set("from", params.from.trim());
  }
  if (params?.to && params.to.trim().length > 0) {
    searchParams.set("to", params.to.trim());
  }
  if (params?.limit !== undefined) {
    searchParams.set("limit", String(params.limit));
  }
  if (params?.offset !== undefined) {
    searchParams.set("offset", String(params.offset));
  }

  const query = searchParams.toString();
  const path = query ? `/api/v1/conversations?${query}` : "/api/v1/conversations";
  return apiRequest<PaginatedConversations>(path);
}

/** Create a new conversation via `POST /api/v1/conversations`. */
export async function createConversation(
  payload?: ConversationCreate,
): Promise<ConversationOut> {
  return apiRequest<ConversationOut>("/api/v1/conversations", {
    method: "POST",
    json: payload ?? {},
  });
}

/** Fetch a single conversation by ID via `GET /api/v1/conversations/{id}`. */
export async function getConversation(id: string): Promise<ConversationOut> {
  return apiRequest<ConversationOut>(`/api/v1/conversations/${encodeURIComponent(id)}`);
}

/** Update a conversation's title, pin state, or model via `PATCH`. */
export async function updateConversation(
  id: string,
  payload: ConversationUpdate,
): Promise<ConversationOut> {
  return apiRequest<ConversationOut>(`/api/v1/conversations/${encodeURIComponent(id)}`, {
    method: "PATCH",
    json: payload,
  });
}

/** Delete a conversation via `DELETE /api/v1/conversations/{id}`. */
export async function deleteConversation(id: string): Promise<void> {
  await apiRequest<void>(`/api/v1/conversations/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/**
 * Export a conversation as Markdown or JSON via authenticated Blob download.
 *
 * // WHY: Native `<a href>` downloads cannot attach the `Authorization: Bearer`
 * // header, so we fetch the Blob via `apiDownloadBlob`, trigger a temporary
 * // off-DOM object URL click, and revoke the URL in `finally` to prevent leaks.
 */
export async function exportConversationBlob(
  id: string,
  format: "md" | "json",
): Promise<void> {
  const { blob, filename } = await apiDownloadBlob(
    `/api/v1/conversations/${encodeURIComponent(id)}/export?format=${format}`,
  );
  const resolvedName = filename ?? `conversation.${format}`;
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = resolvedName;
  anchor.style.display = "none";

  try {
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
  }
}
