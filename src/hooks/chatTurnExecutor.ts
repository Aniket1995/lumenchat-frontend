/**
 * Shared turn-execution orchestrator and React Query cache helpers for SSE
 * streaming and synchronous chat turns.
 *
 * Parameterizes both `sendMessage` (new + edit-and-resend) and `regenerateMessage`
 * through a single 9-event SSE callback binder, cache invalidation pipeline,
 * optimistic rollback on pre-stream/sync failure, and Retry metadata recording.
 */

import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { SSECallbacks } from "../api/sse";
import { useChatStreamStore, type FailedChatAction } from "../stores/chatStreamStore";
import type {
  AttachmentOut,
  ChatTurnResponse,
  ConversationOut,
  PaginatedConversations,
  PaginatedMessages,
} from "../types/chat";
import { extractErrorMessage } from "../utils/authFormHelpers";

/** Parameters accepted by `executeChatTurn`. */
export interface ExecuteChatTurnParams {
  targetConversationId: string;
  mode: "sse" | "sync";
  pendingPrompt?: string;
  pendingAttachments?: AttachmentOut[];
  queryClient: QueryClient;
  failedAction: FailedChatAction;
  previousMessagesSnapshot?: PaginatedMessages;
  onCacheUpdate?: (conversationId: string, title: string) => void;
  runStream: (callbacks: SSECallbacks, signal: AbortSignal) => Promise<void>;
  runSync: (signal: AbortSignal) => Promise<ChatTurnResponse>;
  fallbackErrorMessage: string;
}

function isUnfilteredConversationsQuery(queryKey: QueryKey): boolean {
  if (!Array.isArray(queryKey) || queryKey[0] !== "conversations") {
    return false;
  }
  const params = queryKey[1];
  if (typeof params !== "object" || params === null) {
    return true;
  }
  const record = params as Record<string, unknown>;
  return !record.q && !record.from && !record.to;
}

/** Update cached conversation title across single-thread and sidebar list queries. */
export function updateCachedConversationTitle(
  queryClient: QueryClient,
  conversationId: string,
  title: string,
): void {
  if (!title.trim()) {
    return;
  }

  queryClient.setQueryData<ConversationOut>(
    ["conversation", conversationId],
    (old) => (old && old.title !== title ? { ...old, title } : old),
  );

  queryClient.setQueriesData<PaginatedConversations>(
    { queryKey: ["conversations"] },
    (old) => {
      if (!old) {
        return old;
      }
      let changed = false;
      const nextItems = old.items.map((item) => {
        if (item.id === conversationId && item.title !== title) {
          changed = true;
          return {
            ...item,
            title,
            updated_at: new Date().toISOString(),
          };
        }
        return item;
      });
      return changed ? { ...old, items: nextItems } : old;
    },
  );
}

/** Seed React Query caches immediately after creating a conversation on `/chat`. */
export function seedCreatedConversationCache(
  queryClient: QueryClient,
  created: ConversationOut,
): void {
  queryClient.setQueryData<ConversationOut>(["conversation", created.id], created);
  // WHY: Seeding an empty messages page prevents `messagesQuery.isLoading` from
  // hiding the live optimistic user bubble and SSE stream behind a full-page spinner
  // right after `/chat` -> `/chat/:newId` navigation.
  queryClient.setQueryData<PaginatedMessages>(["messages", created.id], {
    items: [],
    total: 0,
    limit: 100,
    offset: 0,
  });

  const cachedLists = queryClient.getQueriesData<PaginatedConversations>({
    queryKey: ["conversations"],
  });
  for (const [key, data] of cachedLists) {
    if (!data || !isUnfilteredConversationsQuery(key)) {
      continue;
    }
    if (data.items.some((item) => item.id === created.id)) {
      continue;
    }
    queryClient.setQueryData<PaginatedConversations>(key, {
      ...data,
      items: [created, ...data.items],
      total: data.total + 1,
    });
  }
}

/**
 * Snapshot `["messages", conversationId]` and optimistically truncate messages
 * with `sequence >= targetMessage.sequence` for Edit & Resend or Regenerate.
 */
export function snapshotAndTruncateMessages(
  queryClient: QueryClient,
  conversationId: string,
  targetMessageId: string,
): PaginatedMessages | undefined {
  const previousMessages = queryClient.getQueryData<PaginatedMessages>([
    "messages",
    conversationId,
  ]);
  const targetMessage = previousMessages?.items.find(
    (msg) => msg.id === targetMessageId,
  );
  if (!previousMessages || !targetMessage) {
    return undefined;
  }

  const truncatedItems = previousMessages.items.filter(
    (msg) => msg.sequence < targetMessage.sequence,
  );
  // WHY: Mirrors backend `sequence >= target.sequence` truncation for Edit & Resend
  // and Regenerate so downstream turns disappear cleanly while the new turn runs.
  queryClient.setQueryData<PaginatedMessages>(["messages", conversationId], {
    ...previousMessages,
    items: truncatedItems,
    total: truncatedItems.length,
  });
  return previousMessages;
}

async function invalidateTurnQueries(
  queryClient: QueryClient,
  conversationId: string,
): Promise<void> {
  await queryClient.invalidateQueries({
    queryKey: ["messages", conversationId],
  });
  void queryClient.invalidateQueries({ queryKey: ["conversations"] });
  void queryClient.invalidateQueries({
    queryKey: ["conversation", conversationId],
  });
}

function recordTurnFailure(
  message: string,
  failedAction: FailedChatAction,
): void {
  const store = useChatStreamStore.getState();
  store.setError(message);
  store.setLastFailedAction(failedAction);
  store.clearActiveTurn();
}

/**
 * Execute an SSE or synchronous chat turn with shared stream wiring,
 * cache synchronization, rollback, and Retry state recording.
 */
export async function executeChatTurn({
  targetConversationId,
  mode,
  pendingPrompt,
  pendingAttachments,
  queryClient,
  failedAction,
  previousMessagesSnapshot,
  onCacheUpdate,
  runStream,
  runSync,
  fallbackErrorMessage,
}: ExecuteChatTurnParams): Promise<boolean> {
  if (mode === "sse") {
    const controller = useChatStreamStore
      .getState()
      .beginStream(targetConversationId, pendingPrompt, pendingAttachments);
    let streamErrorOccurred = false;
    let receivedStreamProgress = false;

    try {
      await runStream(
        {
          onMeta: (meta) => {
            receivedStreamProgress = true;
            useChatStreamStore.getState().applyMeta(meta);
            onCacheUpdate?.(meta.conversation_id, meta.conversation_title);
          },
          onThinking: (data) => {
            receivedStreamProgress = true;
            useChatStreamStore.getState().appendThinking(data.delta);
          },
          onToken: (data) => {
            receivedStreamProgress = true;
            useChatStreamStore.getState().appendToken(data.delta);
          },
          onToolCall: (data) => {
            receivedStreamProgress = true;
            useChatStreamStore.getState().addToolCall(data);
          },
          onToolResult: (data) => {
            receivedStreamProgress = true;
            useChatStreamStore.getState().completeToolCall(data);
          },
          onRichBlock: (data) => {
            receivedStreamProgress = true;
            useChatStreamStore.getState().appendRichBlock(data);
          },
          onChoices: (data) => {
            receivedStreamProgress = true;
            useChatStreamStore.getState().setChoices(data.items);
          },
          onDone: (done) => {
            receivedStreamProgress = true;
            useChatStreamStore.getState().finalizeStreamDone(done);
          },
          onError: (sseError) => {
            streamErrorOccurred = true;
            recordTurnFailure(
              sseError.message || "Streaming response failed.",
              failedAction,
            );
          },
        },
        controller.signal,
      );

      if (controller.signal.aborted) {
        return false;
      }

      // WHY: Always sync messages/conversation caches after the stream finishes
      // (including mid-stream `event: error`) so server truncation state stays truthful.
      await invalidateTurnQueries(queryClient, targetConversationId);

      if (!streamErrorOccurred) {
        const latestState = useChatStreamStore.getState();
        if (!latestState.isStreaming && !latestState.isPendingSync) {
          latestState.clearActiveTurn();
        }
        return true;
      }
      return false;
    } catch (error) {
      if (controller.signal.aborted) {
        return false;
      }
      // WHY: Pre-stream HTTP errors (e.g., 429/500 before any SSE frames arrive)
      // leave backend sequence truncation uncommitted, so restore the optimistic snapshot.
      if (!receivedStreamProgress && previousMessagesSnapshot) {
        queryClient.setQueryData<PaginatedMessages>(
          ["messages", targetConversationId],
          previousMessagesSnapshot,
        );
      } else if (receivedStreamProgress) {
        void invalidateTurnQueries(queryClient, targetConversationId);
      }
      recordTurnFailure(
        extractErrorMessage(error, fallbackErrorMessage),
        failedAction,
      );
      return false;
    }
  }

  // Sync fallback (`stream_responses === false`)
  const syncController = useChatStreamStore
    .getState()
    .beginSyncTurn(targetConversationId, pendingPrompt, pendingAttachments);
  try {
    const turn = await runSync(syncController.signal);
    if (syncController.signal.aborted) {
      return false;
    }

    onCacheUpdate?.(targetConversationId, turn.conversation_title);
    await invalidateTurnQueries(queryClient, targetConversationId);
    useChatStreamStore.getState().clearActiveTurn();
    return true;
  } catch (error) {
    if (syncController.signal.aborted) {
      return false;
    }
    if (previousMessagesSnapshot) {
      queryClient.setQueryData<PaginatedMessages>(
        ["messages", targetConversationId],
        previousMessagesSnapshot,
      );
    }
    recordTurnFailure(
      extractErrorMessage(error, fallbackErrorMessage),
      failedAction,
    );
    return false;
  }
}
