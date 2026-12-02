/**
 * Conversation and message DTOs mirroring `backend/app/schemas/conversation.py`
 * and `backend/app/schemas/message.py` 1:1.
 */

import type { RichBlock, SSETokenUsage } from "./rich";

/** User feedback rating options for assistant responses. */
export type FeedbackValue = "up" | "down";

/** Supported message roles persisted in PostgreSQL. */
export type MessageRole = "system" | "user" | "assistant" | "tool";

/** Supported multimodal attachment categories matching backend schemas. */
export type AttachmentKind = "image" | "pdf";

/** Public metadata representation of an uploaded image or PDF attachment. */
export interface AttachmentOut {
  id: string;
  kind: AttachmentKind;
  filename: string;
  mime_type: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
  page_count: number | null;
  extracted_char_count: number;
  is_scanned: boolean;
  created_at: string;
}

/** Extracted text preview payload for an uploaded PDF attachment. */
export interface AttachmentTextOut {
  id: string;
  filename: string;
  page_count: number | null;
  extracted_char_count: number;
  is_scanned: boolean;
  extracted_text: string;
}

/** Client-side draft attachment tracked in the Composer before message send. */
export interface DraftAttachment {
  localId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  kind: AttachmentKind;
  status: "uploading" | "ready" | "error";
  previewUrl: string | null;
  attachment?: AttachmentOut;
  error?: string;
}

/** Public representation of a user-owned conversation thread. */
export interface ConversationOut {
  id: string;
  user_id: string;
  title: string;
  model: string;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

/** Paginated list response for `GET /api/v1/conversations`. */
export interface PaginatedConversations {
  items: ConversationOut[];
  total: number;
  limit: number;
  offset: number;
}

/** Request payload for `POST /api/v1/conversations`. */
export interface ConversationCreate {
  title?: string | null;
  model?: string | null;
}

/**
 * Partial update payload for `PATCH /api/v1/conversations/{conversation_id}`.
 *
 * // WHY: `title`, `is_pinned`, and `model` are non-nullable columns in PostgreSQL;
 * // omit fields when unchanged instead of sending `null`.
 */
export interface ConversationUpdate {
  title?: string;
  is_pinned?: boolean;
  model?: string;
}

/** Public representation of a persisted conversation message. */
export interface MessageOut {
  id: string;
  conversation_id: string;
  sequence: number;
  role: MessageRole;
  content: string;
  thinking: string | null;
  rich_blocks: RichBlock[] | null;
  feedback: FeedbackValue | null;
  is_stopped: boolean;
  token_usage: SSETokenUsage | Record<string, unknown> | null;
  created_at: string;
  attachments?: AttachmentOut[];
}

/** Paginated chronological message history response. */
export interface PaginatedMessages {
  items: MessageOut[];
  total: number;
  limit: number;
  offset: number;
}

/** Payload for sync and SSE chat message submission (including edit-and-resend). */
export interface SendMessageRequest {
  content: string;
  model?: string | null;
  edit_message_id?: string | null;
  attachment_ids?: string[];
}

/** Optional payload for sync and SSE assistant message regeneration. */
export interface RegenerateRequest {
  model?: string | null;
}

/** Sync chat completion response pairing the user turn and assistant reply. */
export interface ChatTurnResponse {
  conversation_title: string;
  user_message: MessageOut;
  assistant_message: MessageOut;
}

/** Payload for `PATCH /api/v1/conversations/{id}/messages/{msg_id}/feedback`. */
export interface FeedbackUpdate {
  feedback: FeedbackValue | null;
}
