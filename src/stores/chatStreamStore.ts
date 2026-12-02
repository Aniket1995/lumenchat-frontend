/**
 * Zustand store managing live SSE streaming buffers, synchronous turn pending state,
 * ordered tool-execution steps, route-change abort isolation, and in-session
 * reasoning duration metadata.
 */

import { create } from "zustand";
import type { AttachmentOut } from "../types/chat";
import type {
  ChartBlock,
  ChoiceItem,
  ImageBlock,
  SSEDoneData,
  SSEMetaData,
  SSERichBlockData,
  SSETokenUsage,
  SSEToolCallData,
  SSEToolResultData,
} from "../types/rich";

/** Execution status and timing metadata for a single backend tool invocation. */
export interface ToolStep {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  status: "running" | "done";
  latencyMs?: number;
  result?: Record<string, unknown>;
}

/** Optimistic user prompt displayed immediately while a stream or sync turn is in flight. */
export interface PendingUserMessage {
  tempId: string;
  serverId: string | null;
  content: string;
  attachments?: AttachmentOut[];
  createdAt: string;
}

/**
 * In-session reasoning timing & tool-execution summary keyed by assistant `message_id`.
 *
 * // WHY: Backend `MessageOut` persists `thinking` text and `rich_blocks`, not
 * // `thinking_duration_ms` or `tool_steps`. Capturing them per message ID in-session
 * // preserves "Thought for X.Xs · N actions" while gracefully falling back to
 * // "Thought process" after a full page reload.
 */
export interface InSessionReasoningMeta {
  durationMs: number | null;
  toolSteps: ToolStep[];
}

/** Target user message selected for inline edit-and-resend. */
export interface EditTarget {
  id: string;
  content: string;
  attachments?: AttachmentOut[];
}

/** Recoverable failed chat turn action retained so the user can trigger Retry. */
export type FailedChatAction =
  | {
      kind: "send";
      conversationId: string;
      content: string;
      editMessageId?: string | null;
      attachmentIds?: string[];
      attachments?: AttachmentOut[];
    }
  | {
      kind: "regenerate";
      conversationId: string;
      messageId: string;
    };

/** State and actions exposed by `useChatStreamStore`. */
export interface ChatStreamState {
  activeConversationId: string | null;
  isCreatingConversation: boolean;
  isStreaming: boolean;
  isPendingSync: boolean;
  pendingUserMessage: PendingUserMessage | null;
  streamingUserMessageId: string | null;
  streamingMessageId: string | null;
  streamContent: string;
  streamThinking: string;
  thinkingStartedAt: number | null;
  thinkingEndedAt: number | null;
  toolSteps: ToolStep[];
  richBlocks: (ChartBlock | ImageBlock)[];
  choices: ChoiceItem[];
  error: string | null;
  abortController: AbortController | null;
  editTarget: EditTarget | null;
  lastFailedAction: FailedChatAction | null;
  lastUsage: SSETokenUsage | null;
  inSessionReasoningByMsgId: Record<string, InSessionReasoningMeta>;

  beginStream: (
    conversationId: string,
    pendingPrompt?: string,
    pendingAttachments?: AttachmentOut[],
  ) => AbortController;
  beginSyncTurn: (
    conversationId: string,
    pendingPrompt?: string,
    pendingAttachments?: AttachmentOut[],
  ) => AbortController;
  setCreatingConversation: (creating: boolean) => void;
  setActiveConversationId: (conversationId: string | null) => void;
  applyMeta: (meta: SSEMetaData) => void;
  appendThinking: (delta: string) => void;
  appendToken: (delta: string) => void;
  addToolCall: (toolCall: SSEToolCallData) => void;
  completeToolCall: (toolResult: SSEToolResultData) => void;
  appendRichBlock: (block: SSERichBlockData) => void;
  setChoices: (items: ChoiceItem[]) => void;
  finalizeStreamDone: (done: SSEDoneData) => void;
  finishSyncTurn: () => void;
  clearActiveTurn: () => void;
  setError: (message: string | null) => void;
  setEditTarget: (target: EditTarget | null) => void;
  setLastFailedAction: (action: FailedChatAction | null) => void;
  abortStream: () => void;
  abortIfDifferentConversation: (nextConversationId: string | null) => void;
  resetAll: () => void;
}

function buildPendingUserMessage(
  prompt?: string,
  attachments?: AttachmentOut[],
): PendingUserMessage | null {
  const hasPrompt = Boolean(prompt && prompt.trim().length > 0);
  const hasAttachments = Boolean(attachments && attachments.length > 0);
  if (!hasPrompt && !hasAttachments) {
    return null;
  }
  return {
    tempId: `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    serverId: null,
    content: prompt ?? "",
    attachments: hasAttachments ? attachments : undefined,
    createdAt: new Date().toISOString(),
  };
}

const ACTIVE_TURN_RESET = {
  isStreaming: false,
  isPendingSync: false,
  pendingUserMessage: null,
  streamingUserMessageId: null,
  streamingMessageId: null,
  streamContent: "",
  streamThinking: "",
  thinkingStartedAt: null,
  thinkingEndedAt: null,
  toolSteps: [] as ToolStep[],
  richBlocks: [] as (ChartBlock | ImageBlock)[],
  choices: [] as ChoiceItem[],
  abortController: null,
};

/** Global Zustand store for active chat turn streaming and reasoning UX. */
export const useChatStreamStore = create<ChatStreamState>((set, get) => ({
  activeConversationId: null,
  isCreatingConversation: false,
  ...ACTIVE_TURN_RESET,
  error: null,
  editTarget: null,
  lastFailedAction: null,
  lastUsage: null,
  inSessionReasoningByMsgId: {},

  beginStream: (
    conversationId: string,
    pendingPrompt?: string,
    pendingAttachments?: AttachmentOut[],
  ) => {
    const existingController = get().abortController;
    if (existingController) {
      // WHY: Abort any lingering request before starting a new stream so
      // concurrent SSE readers can never interleave tokens.
      existingController.abort();
    }

    const controller = new AbortController();
    set({
      ...ACTIVE_TURN_RESET,
      activeConversationId: conversationId,
      isStreaming: true,
      pendingUserMessage: buildPendingUserMessage(pendingPrompt, pendingAttachments),
      error: null,
      lastFailedAction: null,
      lastUsage: null,
      abortController: controller,
    });
    return controller;
  },

  beginSyncTurn: (
    conversationId: string,
    pendingPrompt?: string,
    pendingAttachments?: AttachmentOut[],
  ) => {
    const existingController = get().abortController;
    if (existingController) {
      existingController.abort();
    }

    const controller = new AbortController();
    set({
      ...ACTIVE_TURN_RESET,
      activeConversationId: conversationId,
      isPendingSync: true,
      pendingUserMessage: buildPendingUserMessage(pendingPrompt, pendingAttachments),
      error: null,
      lastFailedAction: null,
      lastUsage: null,
      abortController: controller,
    });
    return controller;
  },

  setCreatingConversation: (creating: boolean) =>
    set({ isCreatingConversation: creating }),

  setActiveConversationId: (conversationId: string | null) =>
    set({ activeConversationId: conversationId }),

  applyMeta: (meta: SSEMetaData) =>
    set((state) => ({
      activeConversationId: meta.conversation_id,
      streamingUserMessageId: meta.user_message_id,
      streamingMessageId: meta.assistant_message_id,
      pendingUserMessage: state.pendingUserMessage
        ? { ...state.pendingUserMessage, serverId: meta.user_message_id }
        : null,
    })),

  appendThinking: (delta: string) =>
    set((state) => ({
      streamThinking: state.streamThinking + delta,
      thinkingStartedAt: state.thinkingStartedAt ?? Date.now(),
    })),

  appendToken: (delta: string) =>
    set((state) => ({
      streamContent: state.streamContent + delta,
      thinkingEndedAt:
        state.thinkingStartedAt !== null && state.thinkingEndedAt === null
          ? Date.now()
          : state.thinkingEndedAt,
    })),

  addToolCall: (toolCall: SSEToolCallData) =>
    set((state) => ({
      // WHY: Start thinking clock on tool-only reasoning turns that emit no `thinking` deltas.
      thinkingStartedAt: state.thinkingStartedAt ?? Date.now(),
      toolSteps: [
        ...state.toolSteps,
        {
          id: toolCall.id,
          name: toolCall.name,
          arguments: toolCall.arguments,
          status: "running",
        },
      ],
    })),

  completeToolCall: (toolResult: SSEToolResultData) =>
    set((state) => {
      const idxById = state.toolSteps.findIndex((step) => step.id === toolResult.id);
      const targetIdx =
        idxById !== -1
          ? idxById
          : state.toolSteps.findIndex(
              (step) => step.name === toolResult.name && step.status === "running",
            );

      if (targetIdx === -1) {
        return state;
      }

      return {
        toolSteps: state.toolSteps.map((step, idx) =>
          idx === targetIdx
            ? {
                ...step,
                status: "done",
                latencyMs: toolResult.latency_ms,
                result: toolResult.result,
              }
            : step,
        ),
      };
    }),

  appendRichBlock: (block: SSERichBlockData) =>
    set((state) => ({
      richBlocks: [
        ...state.richBlocks,
        block.type === "chart"
          ? { type: "chart", payload: block.payload }
          : { type: "image", payload: block.payload },
      ],
    })),

  setChoices: (items: ChoiceItem[]) => set({ choices: items }),

  finalizeStreamDone: (done: SSEDoneData) =>
    set((state) => {
      const now = Date.now();
      const resolvedEnd = state.thinkingEndedAt ?? (state.thinkingStartedAt !== null ? now : null);
      const durationMs =
        state.thinkingStartedAt !== null && resolvedEnd !== null
          ? Math.max(0, resolvedEnd - state.thinkingStartedAt)
          : null;

      const hasReasoning = state.streamThinking.length > 0 || state.toolSteps.length > 0;
      const nextReasoningMap = hasReasoning
        ? {
            ...state.inSessionReasoningByMsgId,
            [done.message_id]: {
              durationMs,
              toolSteps: [...state.toolSteps],
            },
          }
        : state.inSessionReasoningByMsgId;

      return {
        isStreaming: false,
        abortController: null,
        lastUsage: done.usage,
        thinkingEndedAt: resolvedEnd,
        inSessionReasoningByMsgId: nextReasoningMap,
      };
    }),

  finishSyncTurn: () =>
    set({
      ...ACTIVE_TURN_RESET,
    }),

  clearActiveTurn: () =>
    set({
      ...ACTIVE_TURN_RESET,
    }),

  setError: (message: string | null) => set({ error: message }),

  setEditTarget: (target: EditTarget | null) => set({ editTarget: target }),

  setLastFailedAction: (action: FailedChatAction | null) =>
    set({ lastFailedAction: action }),

  abortStream: () => {
    const controller = get().abortController;
    if (controller) {
      controller.abort();
    }
    set({
      isStreaming: false,
      isPendingSync: false,
      abortController: null,
    });
  },

  abortIfDifferentConversation: (nextConversationId: string | null) => {
    const state = get();
    // WHY: Route-change isolation — only abort an in-flight stream/sync turn when
    // navigating to a different conversation (or `/chat`) so tokens never bleed across
    // threads, while `/chat` -> `/chat/:newId` creation transitions (where
    // `activeConversationId` is set to `newId` prior to `navigate`) never cancel a
    // brand-new stream.
    if (
      (state.isStreaming || state.isPendingSync) &&
      state.activeConversationId !== null &&
      state.activeConversationId !== nextConversationId
    ) {
      state.abortController?.abort();
      set({
        ...ACTIVE_TURN_RESET,
        activeConversationId: nextConversationId,
        error: null,
        editTarget: null,
        lastFailedAction: null,
      });
      return;
    }

    if (state.activeConversationId !== nextConversationId) {
      set({
        activeConversationId: nextConversationId,
        error: null,
        editTarget: null,
        lastFailedAction: null,
      });
    }
  },

  resetAll: () => {
    const controller = get().abortController;
    if (controller) {
      controller.abort();
    }
    set({
      activeConversationId: null,
      isCreatingConversation: false,
      ...ACTIVE_TURN_RESET,
      error: null,
      editTarget: null,
      lastFailedAction: null,
      lastUsage: null,
      inSessionReasoningByMsgId: {},
    });
  },
}));
