/**
 * Conversation messages API service functions for history retrieval,
 * synchronous chat turns, regeneration, and feedback ratings.
 */

import type {
  ChatTurnResponse,
  FeedbackUpdate,
  MessageOut,
  PaginatedMessages,
  RegenerateRequest,
  SendMessageRequest,
} from "../types/chat";
import { apiRequest } from "./client";

/** Query parameters accepted by `GET /api/v1/conversations/{id}/messages`. */
export interface ListMessagesParams {
  limit?: number;
  offset?: number;
}

/**
 * Fetch chronological persisted messages for a conversation.
 */
export async function listMessages(
  conversationId: string,
  params?: ListMessagesParams,
): Promise<PaginatedMessages> {
  const searchParams = new URLSearchParams();
  if (params?.limit !== undefined) {
    searchParams.set("limit", String(params.limit));
  }
  if (params?.offset !== undefined) {
    searchParams.set("offset", String(params.offset));
  }

  const query = searchParams.toString();
  const basePath = `/api/v1/conversations/${encodeURIComponent(conversationId)}/messages`;
  return apiRequest<PaginatedMessages>(query ? `${basePath}?${query}` : basePath);
}

/**
 * Submit a user message synchronously via `POST /api/v1/conversations/{id}/messages`.
 */
export async function sendMessageSync(
  conversationId: string,
  payload: SendMessageRequest,
  signal?: AbortSignal,
): Promise<ChatTurnResponse> {
  return apiRequest<ChatTurnResponse>(
    `/api/v1/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: "POST",
      json: payload,
      signal,
    },
  );
}

/**
 * Regenerate an assistant message synchronously via `POST /api/v1/conversations/{id}/messages/{msgId}/regenerate`.
 */
export async function regenerateMessageSync(
  conversationId: string,
  messageId: string,
  payload?: RegenerateRequest,
  signal?: AbortSignal,
): Promise<ChatTurnResponse> {
  return apiRequest<ChatTurnResponse>(
    `/api/v1/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/regenerate`,
    {
      method: "POST",
      json: payload ?? {},
      signal,
    },
  );
}

/**
 * Update or clear user feedback on an assistant message via `PATCH /api/v1/conversations/{id}/messages/{msgId}/feedback`.
 */
export async function updateMessageFeedback(
  conversationId: string,
  messageId: string,
  payload: FeedbackUpdate,
): Promise<MessageOut> {
  return apiRequest<MessageOut>(
    `/api/v1/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/feedback`,
    {
      method: "PATCH",
      json: payload,
    },
  );
}
