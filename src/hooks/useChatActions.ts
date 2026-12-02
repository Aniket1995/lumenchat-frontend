/**
 * React hook orchestrating chat submission, inline edit-and-resend,
 * assistant reply regeneration, feedback ratings, error retry, SSE vs sync
 * execution, instant sidebar auto-title updates, and Stop Generating cancellation.
 */

import { useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { createConversation } from "../api/conversations";
import {
  regenerateMessageSync,
  sendMessageSync,
  updateMessageFeedback,
} from "../api/messages";
import { streamChatMessage, streamRegenerateMessage } from "../api/sse";
import { useChatStreamStore } from "../stores/chatStreamStore";
import { useUiStore } from "../stores/uiStore";
import type { SettingsOut } from "../types/api";
import type {
  AttachmentOut,
  FeedbackValue,
  PaginatedMessages,
  RegenerateRequest,
  SendMessageRequest,
} from "../types/chat";
import { extractErrorMessage } from "../utils/authFormHelpers";
import {
  executeChatTurn,
  seedCreatedConversationCache,
  snapshotAndTruncateMessages,
  updateCachedConversationTitle,
} from "./chatTurnExecutor";

/** Optional configuration overrides for `useChatActions`. */
export interface UseChatActionsOptions {
  conversationId?: string;
  model?: string;
}

/** Options accepted by `sendMessage`. */
export interface SendMessageOptions {
  editMessageId?: string | null;
  attachmentIds?: string[];
  attachments?: AttachmentOut[];
}

/** Return value exposed by `useChatActions`. */
export interface ChatActionsResult {
  sendMessage: (rawContent: string, options?: SendMessageOptions) => Promise<boolean>;
  regenerateMessage: (assistantMessageId: string) => Promise<boolean>;
  toggleFeedback: (messageId: string, clicked: FeedbackValue) => Promise<void>;
  retryLastAction: () => Promise<void>;
  stopGenerating: () => Promise<void>;
  dismissError: () => void;
}

function hasInFlightTurn(): boolean {
  const state = useChatStreamStore.getState();
  return state.isStreaming || state.isPendingSync || state.isCreatingConversation;
}

/**
 * Orchestrate sending, editing, regenerating, rating, retrying, and stopping
 * chat messages across SSE streaming and synchronous modes.
 */
export function useChatActions(options?: UseChatActionsOptions): ChatActionsResult {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const params = useParams<{ conversationId?: string }>();
  const routeConversationId = options?.conversationId ?? params.conversationId;

  const updateCachedTitle = useCallback(
    (conversationId: string, title: string) => {
      updateCachedConversationTitle(queryClient, conversationId, title);
    },
    [queryClient],
  );

  const resolveTurnSettings = useCallback(() => {
    const settings = queryClient.getQueryData<SettingsOut>(["settings"]);
    return {
      resolvedModel: options?.model ?? settings?.default_model ?? "gemma4:e2b",
      shouldStream: settings?.stream_responses ?? true,
    };
  }, [options?.model, queryClient]);

  const sendMessage = useCallback(
    async (rawContent: string, sendOptions?: SendMessageOptions): Promise<boolean> => {
      const trimmed = rawContent.trim();
      const resolvedAttachmentIds = sendOptions?.attachmentIds ?? [];
      const resolvedAttachments = sendOptions?.attachments;
      if (
        (trimmed.length === 0 && resolvedAttachmentIds.length === 0) ||
        hasInFlightTurn()
      ) {
        return false;
      }

      const { resolvedModel, shouldStream } = resolveTurnSettings();
      let targetConversationId = routeConversationId;

      if (!targetConversationId) {
        const store = useChatStreamStore.getState();
        store.setError(null);
        store.setLastFailedAction(null);
        store.setCreatingConversation(true);
        try {
          const created = await createConversation({ model: resolvedModel });
          targetConversationId = created.id;
          seedCreatedConversationCache(queryClient, created);
          // WHY: Set `activeConversationId` BEFORE calling `navigate` so ChatPage's
          // route-change abort effect recognizes the target ID and does not cancel
          // the brand-new stream.
          useChatStreamStore.getState().setActiveConversationId(created.id);
          navigate(`/chat/${created.id}`);
          void queryClient.invalidateQueries({ queryKey: ["conversations"] });
        } catch (error) {
          useChatStreamStore
            .getState()
            .setError(extractErrorMessage(error, "Unable to create conversation."));
          return false;
        } finally {
          useChatStreamStore.getState().setCreatingConversation(false);
        }
      }

      let previousMessagesSnapshot: PaginatedMessages | undefined;
      if (sendOptions?.editMessageId) {
        previousMessagesSnapshot = snapshotAndTruncateMessages(
          queryClient,
          targetConversationId,
          sendOptions.editMessageId,
        );
        useChatStreamStore.getState().setEditTarget(null);
      }

      const payload: SendMessageRequest = {
        content: trimmed,
        model: resolvedModel,
        ...(sendOptions?.editMessageId
          ? { edit_message_id: sendOptions.editMessageId }
          : {}),
        ...(resolvedAttachmentIds.length > 0
          ? { attachment_ids: resolvedAttachmentIds }
          : {}),
      };

      const conversationIdForTurn = targetConversationId;
      return executeChatTurn({
        targetConversationId: conversationIdForTurn,
        mode: shouldStream ? "sse" : "sync",
        pendingPrompt: trimmed,
        pendingAttachments: resolvedAttachments,
        queryClient,
        previousMessagesSnapshot,
        failedAction: {
          kind: "send",
          conversationId: conversationIdForTurn,
          content: trimmed,
          ...(sendOptions?.editMessageId
            ? { editMessageId: sendOptions.editMessageId }
            : {}),
          ...(resolvedAttachmentIds.length > 0
            ? { attachmentIds: resolvedAttachmentIds }
            : {}),
          ...(resolvedAttachments && resolvedAttachments.length > 0
            ? { attachments: resolvedAttachments }
            : {}),
        },
        onCacheUpdate: updateCachedTitle,
        runStream: (callbacks, signal) =>
          streamChatMessage(conversationIdForTurn, payload, callbacks, signal),
        runSync: (signal) =>
          sendMessageSync(conversationIdForTurn, payload, signal),
        fallbackErrorMessage: shouldStream
          ? "Unable to stream assistant response."
          : "Unable to send message.",
      });
    },
    [
      navigate,
      queryClient,
      resolveTurnSettings,
      routeConversationId,
      updateCachedTitle,
    ],
  );

  const regenerateMessage = useCallback(
    async (assistantMessageId: string): Promise<boolean> => {
      if (!routeConversationId || hasInFlightTurn()) {
        return false;
      }

      const { resolvedModel, shouldStream } = resolveTurnSettings();
      const previousMessagesSnapshot = snapshotAndTruncateMessages(
        queryClient,
        routeConversationId,
        assistantMessageId,
      );
      const payload: RegenerateRequest = { model: resolvedModel };

      return executeChatTurn({
        targetConversationId: routeConversationId,
        mode: shouldStream ? "sse" : "sync",
        queryClient,
        previousMessagesSnapshot,
        failedAction: {
          kind: "regenerate",
          conversationId: routeConversationId,
          messageId: assistantMessageId,
        },
        onCacheUpdate: updateCachedTitle,
        runStream: (callbacks, signal) =>
          streamRegenerateMessage(
            routeConversationId,
            assistantMessageId,
            payload,
            callbacks,
            signal,
          ),
        runSync: (signal) =>
          regenerateMessageSync(
            routeConversationId,
            assistantMessageId,
            payload,
            signal,
          ),
        fallbackErrorMessage: shouldStream
          ? "Unable to stream regenerated response."
          : "Unable to regenerate response.",
      });
    },
    [queryClient, resolveTurnSettings, routeConversationId, updateCachedTitle],
  );

  const toggleFeedback = useCallback(
    async (messageId: string, clicked: FeedbackValue): Promise<void> => {
      if (!routeConversationId) {
        return;
      }

      const messagesKey = ["messages", routeConversationId] as const;
      const previousMessages =
        queryClient.getQueryData<PaginatedMessages>(messagesKey);
      const targetMessage = previousMessages?.items.find(
        (msg) => msg.id === messageId,
      );
      const currentFeedback = targetMessage?.feedback ?? null;
      const nextFeedback: FeedbackValue | null =
        currentFeedback === clicked ? null : clicked;

      if (previousMessages) {
        queryClient.setQueryData<PaginatedMessages>(messagesKey, {
          ...previousMessages,
          items: previousMessages.items.map((msg) =>
            msg.id === messageId ? { ...msg, feedback: nextFeedback } : msg,
          ),
        });
      }

      try {
        const updatedMessage = await updateMessageFeedback(
          routeConversationId,
          messageId,
          { feedback: nextFeedback },
        );
        queryClient.setQueryData<PaginatedMessages>(messagesKey, (current) => {
          if (!current) {
            return current;
          }
          return {
            ...current,
            items: current.items.map((msg) =>
              msg.id === messageId ? updatedMessage : msg,
            ),
          };
        });
      } catch (error) {
        if (previousMessages) {
          queryClient.setQueryData<PaginatedMessages>(
            messagesKey,
            previousMessages,
          );
        }
        useUiStore
          .getState()
          .showSnackbar(
            extractErrorMessage(error, "Unable to update feedback."),
            "error",
          );
      }
    },
    [queryClient, routeConversationId],
  );

  const dismissError = useCallback((): void => {
    const store = useChatStreamStore.getState();
    store.setError(null);
    store.setLastFailedAction(null);
  }, []);

  const retryLastAction = useCallback(async (): Promise<void> => {
    const failedAction = useChatStreamStore.getState().lastFailedAction;
    if (!failedAction || hasInFlightTurn()) {
      return;
    }

    dismissError();
    if (failedAction.kind === "send") {
      await sendMessage(failedAction.content, {
        editMessageId: failedAction.editMessageId,
        attachmentIds: failedAction.attachmentIds,
        attachments: failedAction.attachments,
      });
      return;
    }
    await regenerateMessage(failedAction.messageId);
  }, [dismissError, regenerateMessage, sendMessage]);

  const stopGenerating = useCallback(async (): Promise<void> => {
    const state = useChatStreamStore.getState();
    const targetId = routeConversationId ?? state.activeConversationId;
    const stoppedAssistantId = state.streamingMessageId;
    state.abortStream();

    if (targetId) {
      // WHY: Aborting the client fetch triggers backend `BaseException` / disconnect
      // cleanup to persist the stopped assistant turn asynchronously; retry briefly
      // if the first refetch lands before PostgreSQL commit completes.
      for (let attempt = 0; attempt < 4; attempt += 1) {
        await queryClient.invalidateQueries({ queryKey: ["messages", targetId] });
        const refreshed = queryClient.getQueryData<PaginatedMessages>([
          "messages",
          targetId,
        ]);
        const hasStoppedMsg =
          !stoppedAssistantId ||
          Boolean(refreshed?.items.some((msg) => msg.id === stoppedAssistantId));
        if (hasStoppedMsg) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    }
    useChatStreamStore.getState().clearActiveTurn();
  }, [queryClient, routeConversationId]);

  return {
    sendMessage,
    regenerateMessage,
    toggleFeedback,
    retryLastAction,
    stopGenerating,
    dismissError,
  };
}
