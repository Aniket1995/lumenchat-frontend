/**
 * Scrollable chronological conversation message list combining persisted
 * PostgreSQL turns with optimistic user prompts, live SSE streaming bubbles,
 * and synchronous loading skeletons.
 */

import { useEffect, useMemo, useRef } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { useChatStreamStore } from "../../stores/chatStreamStore";
import type { FeedbackValue, MessageOut } from "../../types/chat";
import {
  MessageBubble,
  StreamingAssistantBubble,
  SyncLoadingBubble,
  UserMessageBubble,
  type ChoiceSelectHandler,
} from "./MessageBubble";

/** Props accepted by `MessageList`. */
export interface MessageListProps {
  messages: readonly MessageOut[];
  conversationId: string;
  onChoiceSelect?: ChoiceSelectHandler;
  choicesDisabled?: boolean;
  actionsDisabled?: boolean;
  editingMessageId?: string | null;
  onStartEdit?: (message: MessageOut) => void;
  onCancelEdit?: () => void;
  onSaveEdit?: (
    messageId: string,
    editedContent: string,
    attachmentIds?: string[],
  ) => void;
  onRegenerate?: (messageId: string) => void;
  onFeedback?: (messageId: string, feedback: FeedbackValue) => void;
}

const SCROLL_BOTTOM_THRESHOLD_PX = 80;

/**
 * Render chronological user & assistant turns with steady sticky-bottom scrolling.
 */
export function MessageList({
  messages,
  conversationId,
  onChoiceSelect,
  choicesDisabled = false,
  actionsDisabled = false,
  editingMessageId = null,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onRegenerate,
  onFeedback,
}: MessageListProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);

  const activeConversationId = useChatStreamStore((state) => state.activeConversationId);
  const isStreaming = useChatStreamStore((state) => state.isStreaming);
  const isPendingSync = useChatStreamStore((state) => state.isPendingSync);
  const streamingMessageId = useChatStreamStore((state) => state.streamingMessageId);
  const streamError = useChatStreamStore((state) => state.error);
  const pendingUserMessage = useChatStreamStore((state) => state.pendingUserMessage);
  const streamContent = useChatStreamStore((state) => state.streamContent);
  const streamThinking = useChatStreamStore((state) => state.streamThinking);

  const visibleMessages = useMemo(
    () =>
      [...messages]
        .filter((msg) => msg.role === "user" || msg.role === "assistant")
        .sort((a, b) => a.sequence - b.sequence),
    [messages],
  );

  const isActiveForConversation = activeConversationId === conversationId;

  const showPendingUserMessage =
    isActiveForConversation &&
    pendingUserMessage !== null &&
    !(
      pendingUserMessage.serverId !== null &&
      visibleMessages.some((msg) => msg.id === pendingUserMessage.serverId)
    );

  // WHY: Keep the completed streaming bubble visible during the brief refetch window
  // between `event: done` (when `isStreaming` flips false) and `clearActiveTurn()`
  // once `["messages", id]` resolves, preventing a visual disappear/reappear flicker.
  const awaitingPersistedStream =
    streamingMessageId !== null &&
    !streamError &&
    !visibleMessages.some((msg) => msg.id === streamingMessageId);
  const showStreamingAssistant =
    isActiveForConversation && (isStreaming || awaitingPersistedStream);
  const showSyncLoading = isActiveForConversation && isPendingSync;

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) {
      return;
    }
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    isNearBottomRef.current = distanceFromBottom <= SCROLL_BOTTOM_THRESHOLD_PX;
  };

  // WHY: When switching threads or submitting a new prompt, snap the sticky
  // bottom lock back on so the user sees their newly sent turn immediately.
  useEffect(() => {
    isNearBottomRef.current = true;
  }, [conversationId, pendingUserMessage?.tempId]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !isNearBottomRef.current) {
      return;
    }
    // WHY: Assign `scrollTop = scrollHeight` directly instead of calling
    // `scrollIntoView({ behavior: "smooth" })` on every SSE delta; overlapping
    // smooth-scroll animations fight growing code blocks/charts and shake the UI.
    container.scrollTop = container.scrollHeight;
  }, [
    conversationId,
    visibleMessages.length,
    showPendingUserMessage,
    pendingUserMessage?.tempId,
    streamContent,
    streamThinking,
    showStreamingAssistant,
    showSyncLoading,
  ]);

  const hasAnyRenderableTurn =
    visibleMessages.length > 0 ||
    showPendingUserMessage ||
    showStreamingAssistant ||
    showSyncLoading;

  return (
    <Box
      ref={scrollContainerRef}
      onScroll={handleScroll}
      data-testid="message-list-scroller"
      sx={{
        flex: 1,
        overflowY: "auto",
        overflowAnchor: "none",
        px: { xs: 2, sm: 3 },
        py: 3,
      }}
    >
      <Stack spacing={3} sx={{ width: "100%", maxWidth: 820, mx: "auto" }}>
        {!hasAnyRenderableTurn ? (
          <Typography variant="body2" color="text.secondary" textAlign="center" sx={{ py: 6 }}>
            No messages in this conversation yet.
          </Typography>
        ) : (
          <>
            {visibleMessages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                onChoiceSelect={onChoiceSelect}
                choicesDisabled={choicesDisabled}
                actionsDisabled={actionsDisabled}
                isEditing={editingMessageId === msg.id}
                onStartEdit={onStartEdit}
                onCancelEdit={onCancelEdit}
                onSaveEdit={onSaveEdit}
                onRegenerate={onRegenerate}
                onFeedback={onFeedback}
              />
            ))}

            {showPendingUserMessage && pendingUserMessage && (
              <UserMessageBubble
                key={pendingUserMessage.tempId}
                content={pendingUserMessage.content}
                attachments={pendingUserMessage.attachments}
              />
            )}

            {showStreamingAssistant && (
              <StreamingAssistantBubble
                onChoiceSelect={onChoiceSelect}
                choicesDisabled={choicesDisabled}
              />
            )}

            {showSyncLoading && <SyncLoadingBubble />}
          </>
        )}
      </Stack>
    </Box>
  );
}
