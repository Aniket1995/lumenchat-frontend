/**
 * Typed `fetch` + `ReadableStream` Server-Sent Events (SSE) client for LumenChat.
 *
 * Streams `messages/stream` and `regenerate/stream` endpoints via `apiStreamFetch`,
 * incrementally decodes multi-byte UTF-8 frames across chunk boundaries, and
 * dispatches strongly-typed callbacks for all 9 backend SSE events.
 */

import type { RegenerateRequest, SendMessageRequest } from "../types/chat";
import type {
  SSEChoicesData,
  SSEDoneData,
  SSEErrorData,
  SSEMetaData,
  SSERichBlockData,
  SSEThinkingData,
  SSETokenData,
  SSEToolCallData,
  SSEToolResultData,
} from "../types/rich";
import { apiStreamFetch } from "./client";

/** Typed callback handlers for all 9 LumenChat SSE protocol events. */
export interface SSECallbacks {
  onMeta?: (data: SSEMetaData) => void;
  onThinking?: (data: SSEThinkingData) => void;
  onToken?: (data: SSETokenData) => void;
  onToolCall?: (data: SSEToolCallData) => void;
  onToolResult?: (data: SSEToolResultData) => void;
  onRichBlock?: (data: SSERichBlockData) => void;
  onChoices?: (data: SSEChoicesData) => void;
  onDone?: (data: SSEDoneData) => void;
  onError?: (data: SSEErrorData) => void;
}

/** Optional configuration accepted by SSE stream helpers. */
export interface StreamRequestOptions {
  signal?: AbortSignal;
  headers?: HeadersInit;
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

function dispatchSSEEvent(
  eventName: string,
  payload: unknown,
  callbacks: SSECallbacks,
): void {
  switch (eventName) {
    case "meta":
      callbacks.onMeta?.(payload as SSEMetaData);
      break;
    case "thinking":
      callbacks.onThinking?.(payload as SSEThinkingData);
      break;
    case "token":
      callbacks.onToken?.(payload as SSETokenData);
      break;
    case "tool_call":
      callbacks.onToolCall?.(payload as SSEToolCallData);
      break;
    case "tool_result":
      callbacks.onToolResult?.(payload as SSEToolResultData);
      break;
    case "rich_block":
      callbacks.onRichBlock?.(payload as SSERichBlockData);
      break;
    case "choices":
      callbacks.onChoices?.(payload as SSEChoicesData);
      break;
    case "done":
      callbacks.onDone?.(payload as SSEDoneData);
      break;
    case "error":
      callbacks.onError?.(payload as SSEErrorData);
      break;
    default:
      break;
  }
}

function processSSEFrame(rawFrame: string, callbacks: SSECallbacks): void {
  if (rawFrame.trim().length === 0) {
    return;
  }

  let eventName = "message";
  const dataLines: string[] = [];

  for (const line of rawFrame.split("\n")) {
    if (line.length === 0 || line.startsWith(":")) {
      continue;
    }

    const colonIndex = line.indexOf(":");
    const field = colonIndex === -1 ? line : line.slice(0, colonIndex);
    let value = colonIndex === -1 ? "" : line.slice(colonIndex + 1);
    // WHY: Per the WHATWG SSE specification, a single leading U+0020 space
    // immediately following the colon separator is stripped from field values.
    if (value.startsWith(" ")) {
      value = value.slice(1);
    }

    if (field === "event") {
      eventName = value.trim();
    } else if (field === "data") {
      dataLines.push(value);
    }
  }

  if (dataLines.length === 0) {
    return;
  }

  const joinedData = dataLines.join("\n");
  try {
    const parsed: unknown = JSON.parse(joinedData);
    dispatchSSEEvent(eventName, parsed, callbacks);
  } catch {
    // Ignore malformed JSON frames rather than crashing an active stream.
  }
}

/**
 * Incrementally parse a `ReadableStream<Uint8Array>` of SSE frames and invoke
 * typed event callbacks until stream completion or cancellation.
 */
export async function readSSEStream(
  body: ReadableStream<Uint8Array>,
  callbacks: SSECallbacks,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    return;
  }

  const reader = body.getReader();
  // WHY: `TextDecoder("utf-8")` with `{ stream: true }` retains incomplete trailing
  // multi-byte UTF-8 sequences (e.g., emojis or CJK characters) split across chunks
  // until the remaining bytes arrive in a subsequent read.
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let streamDone = false;

  const handleAbort = () => {
    void reader.cancel().catch(() => undefined);
  };
  signal?.addEventListener("abort", handleAbort, { once: true });

  try {
    while (true) {
      if (signal?.aborted) {
        return;
      }

      const { done, value } = await reader.read();
      if (done) {
        streamDone = true;
        break;
      }

      if (signal?.aborted) {
        return;
      }

      if (value) {
        buffer += decoder.decode(value, { stream: true });
        buffer = buffer.replace(/\r\n/g, "\n");

        let frameBoundary = buffer.indexOf("\n\n");
        while (frameBoundary !== -1) {
          const rawFrame = buffer.slice(0, frameBoundary);
          buffer = buffer.slice(frameBoundary + 2);
          processSSEFrame(rawFrame, callbacks);
          frameBoundary = buffer.indexOf("\n\n");
        }
      }
    }

    if (signal?.aborted) {
      return;
    }

    const trailing = decoder.decode();
    if (trailing) {
      buffer += trailing;
      buffer = buffer.replace(/\r\n/g, "\n");
    }

    if (buffer.trim().length > 0) {
      for (const frame of buffer.split("\n\n")) {
        processSSEFrame(frame, callbacks);
      }
    }
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) {
      return;
    }
    throw error;
  } finally {
    signal?.removeEventListener("abort", handleAbort);
    if (!streamDone) {
      await reader.cancel().catch(() => undefined);
    }
    reader.releaseLock();
  }
}

async function executeStreamRequest(
  path: string,
  payload: SendMessageRequest | RegenerateRequest,
  callbacks: SSECallbacks,
  options?: StreamRequestOptions,
): Promise<void> {
  const signal = options?.signal;
  if (signal?.aborted) {
    return;
  }

  let response: Response;
  try {
    response = await apiStreamFetch(path, {
      method: "POST",
      json: payload,
      signal,
      headers: {
        Accept: "text/event-stream",
        ...(options?.headers ?? {}),
      },
    });
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) {
      return;
    }
    throw error;
  }

  if (!response.body) {
    throw new Error("Streaming response did not include a readable body.");
  }

  await readSSEStream(response.body, callbacks, signal);
}

/**
 * Stream a new or edited user message turn via `POST /api/v1/conversations/{id}/messages/stream`.
 */
export async function streamChatMessage(
  conversationId: string,
  payload: SendMessageRequest,
  callbacks: SSECallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const path = `/api/v1/conversations/${encodeURIComponent(conversationId)}/messages/stream`;
  await executeStreamRequest(path, payload, callbacks, { signal });
}

/**
 * Stream a regenerated assistant message via `POST /api/v1/conversations/{id}/messages/{msgId}/regenerate/stream`.
 */
export async function streamRegenerateMessage(
  conversationId: string,
  messageId: string,
  payload: RegenerateRequest,
  callbacks: SSECallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const path = `/api/v1/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/regenerate/stream`;
  await executeStreamRequest(path, payload, callbacks, { signal });
}
