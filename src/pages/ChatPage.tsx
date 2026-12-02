/**
 * Primary authenticated `/chat` and `/chat/:conversationId` workspace page.
 *
 * Coordinates empty-state starter prompts, `404` missing-conversation recovery,
 * route-change stream abort isolation, live 3-zone `MessageList`, dismissible
 * stream/sync error alerts, and the sticky `Composer`.
 */

import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import SearchOffIcon from "@mui/icons-material/SearchOff";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import { ApiClientError } from "../api/client";
import { getConversation } from "../api/conversations";
import { listMessages } from "../api/messages";
import { fetchSettings, updateSettings } from "../api/settings";
import { Composer } from "../components/chat/Composer";
import { EmptyStatePrompts } from "../components/chat/EmptyStatePrompts";
import { MessageList } from "../components/chat/MessageList";
import { AppShell } from "../components/layout/AppShell";
import { useChatActions } from "../hooks/useChatActions";
import { useDraftAttachments } from "../hooks/useDraftAttachments";
import { useChatStreamStore } from "../stores/chatStreamStore";
import { useUiStore } from "../stores/uiStore";
import type { FeedbackValue, MessageOut } from "../types/chat";
import { extractErrorMessage } from "../utils/authFormHelpers";

function isNotFoundError(error: unknown): boolean {
  return error instanceof ApiClientError && error.status === 404;
}

/**
 * Authenticated chat workspace page for empty `/chat` and persisted `/chat/:conversationId`.
 */
export function ChatPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { conversationId } = useParams<{ conversationId?: string }>();
  const showSnackbar = useUiStore((state) => state.showSnackbar);
  const [draft, setDraft] = useState("");
  const {
    draftAttachments,
    addFiles,
    removeDraftAttachment,
    clearDraftAttachments,
    readyAttachmentIds,
    readyAttachmentOuts,
    isUploading,
    validationError,
    clearValidationError,
  } = useDraftAttachments();

  const activeConversationId = useChatStreamStore((state) => state.activeConversationId);
  const isCreatingConversation = useChatStreamStore(
    (state) => state.isCreatingConversation,
  );
  const isStreaming = useChatStreamStore((state) => state.isStreaming);
  const isPendingSync = useChatStreamStore((state) => state.isPendingSync);
  const streamingMessageId = useChatStreamStore((state) => state.streamingMessageId);
  const streamError = useChatStreamStore((state) => state.error);
  const editTarget = useChatStreamStore((state) => state.editTarget);
  const setEditTarget = useChatStreamStore((state) => state.setEditTarget);
  const lastFailedAction = useChatStreamStore((state) => state.lastFailedAction);
  const abortIfDifferentConversation = useChatStreamStore(
    (state) => state.abortIfDifferentConversation,
  );

  useEffect(() => {
    setDraft("");
    clearDraftAttachments(true);
    abortIfDifferentConversation(conversationId ?? null);
  }, [abortIfDifferentConversation, clearDraftAttachments, conversationId]);

  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: fetchSettings,
  });

  const conversationQuery = useQuery({
    queryKey: ["conversation", conversationId],
    queryFn: () => getConversation(conversationId!),
    enabled: Boolean(conversationId),
    retry: false,
  });

  const messagesQuery = useQuery({
    queryKey: ["messages", conversationId],
    queryFn: () => listMessages(conversationId!, { limit: 100, offset: 0 }),
    enabled: Boolean(conversationId),
    retry: false,
  });

  const toggleThinkingMutation = useMutation({
    mutationFn: (nextEnabled: boolean) =>
      updateSettings({ enable_thinking: nextEnabled }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["settings"], updated);
    },
    onError: (error) => {
      showSnackbar(
        extractErrorMessage(error, "Unable to update thinking preference."),
        "error",
      );
    },
  });

  const activeTitle = conversationId
    ? conversationQuery.data?.title ?? "Conversation"
    : "New Chat";
  const activeModel =
    conversationQuery.data?.model ??
    settingsQuery.data?.default_model ??
    "gemma4:e2b";
  const enableThinking = settingsQuery.data?.enable_thinking ?? false;

  const {
    sendMessage,
    regenerateMessage,
    toggleFeedback,
    retryLastAction,
    stopGenerating,
    dismissError,
  } = useChatActions({
    conversationId,
    model: activeModel,
  });

  const isActiveStreamTarget =
    Boolean(conversationId) && activeConversationId === conversationId;
  const composerStreaming = isActiveStreamTarget && isStreaming;
  const composerPending =
    isCreatingConversation || (isActiveStreamTarget && isPendingSync);
  const isAwaitingPersistedRefetch =
    isActiveStreamTarget && streamingMessageId !== null;
  const actionsDisabled =
    composerStreaming || composerPending || isAwaitingPersistedRefetch;
  const choicesDisabled = actionsDisabled;

  const handleToggleThinking = () => {
    if (!toggleThinkingMutation.isPending) {
      toggleThinkingMutation.mutate(!enableThinking);
    }
  };

  const handleSend = () => {
    const prompt = draft;
    const attachmentIds = readyAttachmentIds;
    const attachments = readyAttachmentOuts;
    if (
      (prompt.trim().length === 0 && attachmentIds.length === 0) ||
      isUploading ||
      composerStreaming ||
      composerPending
    ) {
      return;
    }
    setDraft("");
    clearDraftAttachments(false);
    void sendMessage(prompt, {
      attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
      attachments: attachments.length > 0 ? attachments : undefined,
    });
  };

  const handleChoiceSelect = (prompt: string, mode: "send" | "fill") => {
    if (choicesDisabled) {
      return;
    }
    if (mode === "fill") {
      setDraft(prompt);
      return;
    }
    void sendMessage(prompt);
  };

  const handleStartEdit = (message: MessageOut) => {
    if (!actionsDisabled) {
      setEditTarget({
        id: message.id,
        content: message.content,
        attachments: message.attachments,
      });
    }
  };

  const handleCancelEdit = () => {
    setEditTarget(null);
  };

  const handleSaveEdit = (
    messageId: string,
    editedContent: string,
    attachmentIds?: string[],
  ) => {
    if (!actionsDisabled) {
      // WHY: Retain surviving attachment metadata from the edit target/cache so
      // the optimistic PendingUserMessage renders image/PDF previews while streaming.
      const sourceMessage = messagesQuery.data?.items.find(
        (msg) => msg.id === messageId,
      );
      const sourceAttachments =
        editTarget?.id === messageId
          ? editTarget.attachments
          : sourceMessage?.attachments;
      const retainedAttachments =
        attachmentIds && sourceAttachments
          ? sourceAttachments.filter((att) => attachmentIds.includes(att.id))
          : undefined;

      void sendMessage(editedContent, {
        editMessageId: messageId,
        attachmentIds,
        attachments: retainedAttachments,
      });
    }
  };

  const handleRegenerate = (messageId: string) => {
    if (!actionsDisabled) {
      void regenerateMessage(messageId);
    }
  };

  const handleFeedback = (messageId: string, feedback: FeedbackValue) => {
    void toggleFeedback(messageId, feedback);
  };

  const canRetry = Boolean(
    lastFailedAction &&
      (!conversationId || lastFailedAction.conversationId === conversationId),
  );

  const renderErrorAlert = () =>
    streamError ? (
      <Box sx={{ width: "100%", maxWidth: 820, mx: "auto", px: { xs: 1.5, sm: 3 }, pt: 1 }}>
        {canRetry ? (
          <Alert
            severity="error"
            action={
              <Stack direction="row" spacing={0.5} alignItems="center">
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => void retryLastAction()}
                >
                  Retry
                </Button>
                <IconButton
                  aria-label="Close"
                  color="inherit"
                  size="small"
                  onClick={dismissError}
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Stack>
            }
          >
            {streamError}
          </Alert>
        ) : (
          <Alert severity="error" onClose={dismissError}>
            {streamError}
          </Alert>
        )}
      </Box>
    ) : null;

  const renderWorkspaceBody = () => {
    if (!conversationId) {
      return (
        <>
          <Box sx={{ flex: 1, overflowY: "auto", display: "flex" }}>
            <EmptyStatePrompts onSelectPrompt={(prompt) => setDraft(prompt)} />
          </Box>
          {renderErrorAlert()}
          <Composer
            draft={draft}
            onDraftChange={setDraft}
            modelName={activeModel}
            enableThinking={enableThinking}
            onToggleThinking={handleToggleThinking}
            isTogglingThinking={toggleThinkingMutation.isPending}
            onSend={handleSend}
            onStop={() => void stopGenerating()}
            isStreaming={composerStreaming}
            isPending={composerPending}
            attachments={draftAttachments}
            onFilesSelected={addFiles}
            onRemoveAttachment={removeDraftAttachment}
            attachmentError={validationError}
            onDismissAttachmentError={clearValidationError}
          />
        </>
      );
    }

    const isLoadingThread =
      (conversationQuery.isLoading || messagesQuery.isLoading) &&
      !(isActiveStreamTarget && (isStreaming || isPendingSync));

    if (isLoadingThread) {
      return (
        <Box
          sx={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 1.5,
          }}
        >
          <CircularProgress size={28} aria-label="Loading conversation" />
          <Typography variant="body2" color="text.secondary">
            Loading conversation...
          </Typography>
        </Box>
      );
    }

    if (
      isNotFoundError(conversationQuery.error) ||
      isNotFoundError(messagesQuery.error)
    ) {
      return (
        <Box
          sx={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            px: 2,
          }}
        >
          <Card sx={{ width: "100%", maxWidth: 440, bgcolor: "background.paper" }}>
            <CardContent sx={{ p: 3.5, textAlign: "center" }}>
              <Stack alignItems="center" spacing={2}>
                <SearchOffIcon color="action" sx={{ fontSize: 40 }} />
                <Typography variant="h6">Conversation not found</Typography>
                <Typography variant="body2" color="text.secondary">
                  This conversation may have been deleted or does not exist.
                </Typography>
                <Button
                  variant="contained"
                  color="primary"
                  startIcon={<AddIcon />}
                  onClick={() => navigate("/chat", { replace: true })}
                >
                  Start New Chat
                </Button>
              </Stack>
            </CardContent>
          </Card>
        </Box>
      );
    }

    if (conversationQuery.isError || messagesQuery.isError) {
      const errorMessage = extractErrorMessage(
        conversationQuery.error ?? messagesQuery.error,
        "Unable to load conversation.",
      );
      return (
        <Box sx={{ maxWidth: 640, width: "100%", mx: "auto", px: 2, py: 4 }}>
          <Alert
            severity="error"
            action={
              <Button
                color="inherit"
                size="small"
                onClick={() => {
                  void conversationQuery.refetch();
                  void messagesQuery.refetch();
                }}
              >
                Retry
              </Button>
            }
          >
            {errorMessage}
          </Alert>
        </Box>
      );
    }

    return (
      <>
        <MessageList
          messages={messagesQuery.data?.items ?? []}
          conversationId={conversationId}
          onChoiceSelect={handleChoiceSelect}
          choicesDisabled={choicesDisabled}
          actionsDisabled={actionsDisabled}
          editingMessageId={editTarget?.id ?? null}
          onStartEdit={handleStartEdit}
          onCancelEdit={handleCancelEdit}
          onSaveEdit={handleSaveEdit}
          onRegenerate={handleRegenerate}
          onFeedback={handleFeedback}
        />
        {renderErrorAlert()}
        <Composer
          draft={draft}
          onDraftChange={setDraft}
          modelName={activeModel}
          enableThinking={enableThinking}
          onToggleThinking={handleToggleThinking}
          isTogglingThinking={toggleThinkingMutation.isPending}
          onSend={handleSend}
          onStop={() => void stopGenerating()}
          isStreaming={composerStreaming}
          isPending={composerPending}
          attachments={draftAttachments}
          onFilesSelected={addFiles}
          onRemoveAttachment={removeDraftAttachment}
          attachmentError={validationError}
          onDismissAttachmentError={clearValidationError}
        />
      </>
    );
  };

  return (
    <AppShell title={activeTitle} modelName={activeModel}>
      {renderWorkspaceBody()}
    </AppShell>
  );
}
