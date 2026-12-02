/**
 * Three-zone message rendering components for persisted turns, live SSE streams,
 * and synchronous loading skeletons.
 *
 * Assistant turns separate Zone 1 (`ThinkingAccordion` reasoning & tool steps),
 * Zone 2 (`MarkdownRenderer` response body, `ChartBlock` / `ImageBlock` cards,
 * and `TelemetryCaption`), and Zone 3 (`ChoiceChips` suggested next actions &
 * `MessageActions` toolbar).
 */

import { Box, Skeleton, Stack, Typography } from "@mui/material";
import { useChatStreamStore, type ToolStep } from "../../stores/chatStreamStore";
import type { FeedbackValue, MessageOut } from "../../types/chat";
import type {
  ChartBlock as ChartBlockType,
  ChoiceItem,
  ChoicesBlock,
  ImageBlock as ImageBlockType,
  RichBlock,
  SSETokenUsage,
} from "../../types/rich";
import { LumenBrandMark } from "../common/LumenBrandMark";
import { ChartBlock } from "../rich/ChartBlock";
import { ChoiceChips } from "../rich/ChoiceChips";
import { ImageBlock } from "../rich/ImageBlock";
import { MarkdownRenderer } from "../rich/MarkdownRenderer";
import { MessageActions } from "./MessageActions";
import { TelemetryCaption } from "./TelemetryCaption";
import { ThinkingAccordion } from "./ThinkingAccordion";
import { UserMessageBubble, type UserMessageBubbleProps } from "./UserMessageBubble";

export { UserMessageBubble, type UserMessageBubbleProps };

/** Handler invoked when a user clicks or Shift+Clicks a suggested choice chip. */
export type ChoiceSelectHandler = (prompt: string, mode: "send" | "fill") => void;

const NOOP_CHOICE_SELECT: ChoiceSelectHandler = () => undefined;

function partitionRichBlocks(blocks: readonly RichBlock[]): {
  visualBlocks: (ChartBlockType | ImageBlockType)[];
  choiceItems: ChoiceItem[];
} {
  const visualBlocks: (ChartBlockType | ImageBlockType)[] = [];
  const choiceItems: ChoiceItem[] = [];

  for (const block of blocks) {
    if (block.type === "chart" || block.type === "image") {
      visualBlocks.push(block);
    } else if (block.type === "choices") {
      const choicesBlock: ChoicesBlock = block;
      choiceItems.push(...choicesBlock.payload.items);
    }
  }

  return { visualBlocks, choiceItems };
}

interface AssistantZoneLayoutProps {
  message?: MessageOut;
  thinkingText: string | null;
  toolSteps?: readonly ToolStep[];
  isThinkingActive?: boolean;
  thinkingStartedAt?: number | null;
  thinkingDurationMs?: number | null;
  content: string;
  richBlocks?: readonly RichBlock[];
  usage?: SSETokenUsage | Record<string, unknown> | null;
  isStopped?: boolean;
  isStreaming?: boolean;
  onChoiceSelect?: ChoiceSelectHandler;
  choicesDisabled?: boolean;
  actionsDisabled?: boolean;
  onRegenerate?: (messageId: string) => void;
  onFeedback?: (messageId: string, feedback: FeedbackValue) => void;
}

function AssistantZoneLayout({
  message,
  thinkingText,
  toolSteps = [],
  isThinkingActive = false,
  thinkingStartedAt = null,
  thinkingDurationMs = null,
  content,
  richBlocks = [],
  usage = null,
  isStopped = false,
  isStreaming = false,
  onChoiceSelect = NOOP_CHOICE_SELECT,
  choicesDisabled = false,
  actionsDisabled = false,
  onRegenerate,
  onFeedback,
}: AssistantZoneLayoutProps) {
  const showThinkingZone =
    Boolean(thinkingText && thinkingText.length > 0) ||
    isThinkingActive ||
    toolSteps.length > 0;
  const { visualBlocks, choiceItems } = partitionRichBlocks(richBlocks);
  const isEmptyContent = content.trim().length === 0;
  const isWaitingForFirstOutput = isStreaming && isEmptyContent && !showThinkingZone;

  return (
    <Stack direction="row" spacing={1.5} alignItems="flex-start">
      <LumenBrandMark size={30} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="caption" color="text.secondary" fontWeight={600}>
          LumenChat
        </Typography>

        {/* Zone 1: Model Thinking & Actions (strictly separated above response body) */}
        {showThinkingZone && (
          <ThinkingAccordion
            thinkingText={thinkingText}
            toolSteps={toolSteps}
            isThinkingActive={isThinkingActive}
            startedAt={thinkingStartedAt}
            durationMs={thinkingDurationMs}
          />
        )}

        {/* Zone 2: Primary Response Body, Rich Blocks & Telemetry */}
        <Box data-testid="message-zone-2">
          {isWaitingForFirstOutput ? (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ mt: 0.75, fontStyle: "italic" }}
            >
              Generating response…
            </Typography>
          ) : (
            !isEmptyContent && (
              <Box sx={{ mt: 0.5 }}>
                <MarkdownRenderer content={content} />
              </Box>
            )
          )}

          {visualBlocks.length > 0 && (
            <Stack spacing={1.5} sx={{ mt: 1.5 }}>
              {visualBlocks.map((block, index) =>
                block.type === "chart" ? (
                  <ChartBlock key={`chart-${index}`} payload={block.payload} />
                ) : (
                  <ImageBlock key={`image-${index}`} payload={block.payload} />
                ),
              )}
            </Stack>
          )}

          <TelemetryCaption
            usage={usage}
            isStopped={isStopped}
            isEmptyContent={isEmptyContent}
          />
        </Box>

        {/* Zone 3: Suggested ChoiceChips & Interactive MessageActions */}
        <Box data-testid="message-zone-3" sx={{ mt: 0.5 }}>
          {choiceItems.length > 0 && (
            <ChoiceChips
              items={choiceItems}
              onSelectPrompt={onChoiceSelect}
              disabled={choicesDisabled || isStreaming}
            />
          )}
          {message && !isStreaming && (
            <MessageActions
              role="assistant"
              message={message}
              actionsDisabled={actionsDisabled}
              onRegenerate={onRegenerate}
              onFeedback={onFeedback}
            />
          )}
        </Box>
      </Box>
    </Stack>
  );
}

/** Props accepted by `MessageBubble`. */
export interface MessageBubbleProps {
  message: MessageOut;
  onChoiceSelect?: ChoiceSelectHandler;
  choicesDisabled?: boolean;
  actionsDisabled?: boolean;
  isEditing?: boolean;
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

/**
 * Render a persisted user or assistant `MessageOut` using the 3-zone layout.
 */
export function MessageBubble({
  message,
  onChoiceSelect,
  choicesDisabled = false,
  actionsDisabled = false,
  isEditing = false,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onRegenerate,
  onFeedback,
}: MessageBubbleProps) {
  const inSessionMeta = useChatStreamStore(
    (state) => state.inSessionReasoningByMsgId[message.id],
  );

  if (message.role === "user") {
    return (
      <UserMessageBubble
        content={message.content}
        attachments={message.attachments}
        message={message}
        isEditing={isEditing}
        actionsDisabled={actionsDisabled}
        onStartEdit={onStartEdit}
        onCancelEdit={onCancelEdit}
        onSaveEdit={onSaveEdit}
      />
    );
  }

  return (
    <AssistantZoneLayout
      message={message}
      thinkingText={message.thinking}
      toolSteps={inSessionMeta?.toolSteps ?? []}
      thinkingDurationMs={inSessionMeta?.durationMs ?? null}
      content={message.content}
      richBlocks={message.rich_blocks ?? []}
      usage={message.token_usage}
      isStopped={message.is_stopped}
      onChoiceSelect={onChoiceSelect}
      choicesDisabled={choicesDisabled}
      actionsDisabled={actionsDisabled}
      onRegenerate={onRegenerate}
      onFeedback={onFeedback}
    />
  );
}

/** Props accepted by `StreamingAssistantBubble`. */
export interface StreamingAssistantBubbleProps {
  onChoiceSelect?: ChoiceSelectHandler;
  choicesDisabled?: boolean;
}

/**
 * Live assistant message bubble driven by `useChatStreamStore` during SSE streaming.
 */
export function StreamingAssistantBubble({
  onChoiceSelect,
  choicesDisabled = false,
}: StreamingAssistantBubbleProps) {
  const streamThinking = useChatStreamStore((state) => state.streamThinking);
  const streamContent = useChatStreamStore((state) => state.streamContent);
  const isStreaming = useChatStreamStore((state) => state.isStreaming);
  const thinkingStartedAt = useChatStreamStore((state) => state.thinkingStartedAt);
  const thinkingEndedAt = useChatStreamStore((state) => state.thinkingEndedAt);
  const toolSteps = useChatStreamStore((state) => state.toolSteps);
  const richBlocks = useChatStreamStore((state) => state.richBlocks);
  const choices = useChatStreamStore((state) => state.choices);
  const lastUsage = useChatStreamStore((state) => state.lastUsage);

  const hasRunningTool = toolSteps.some((step) => step.status === "running");
  const isThinkingActive =
    (thinkingStartedAt !== null && thinkingEndedAt === null) || hasRunningTool;
  const thinkingDurationMs =
    thinkingStartedAt !== null && thinkingEndedAt !== null
      ? Math.max(0, thinkingEndedAt - thinkingStartedAt)
      : null;

  const combinedRichBlocks: RichBlock[] =
    choices.length > 0
      ? [...richBlocks, { type: "choices", payload: { items: choices } }]
      : richBlocks;

  return (
    <AssistantZoneLayout
      thinkingText={streamThinking || null}
      toolSteps={toolSteps}
      isThinkingActive={isThinkingActive}
      thinkingStartedAt={thinkingStartedAt}
      thinkingDurationMs={thinkingDurationMs}
      content={streamContent}
      richBlocks={combinedRichBlocks}
      usage={lastUsage}
      isStreaming={isStreaming}
      onChoiceSelect={onChoiceSelect}
      choicesDisabled={choicesDisabled}
    />
  );
}

/**
 * Skeleton placeholder rendered for an assistant reply while awaiting a
 * non-streaming synchronous turn (`stream_responses === false`).
 */
export function SyncLoadingBubble() {
  return (
    <Stack
      direction="row"
      spacing={1.5}
      alignItems="flex-start"
      data-testid="sync-loading-bubble"
      aria-label="Waiting for assistant response"
    >
      <LumenBrandMark size={30} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="caption" color="text.secondary" fontWeight={600}>
          LumenChat
        </Typography>
        <Stack spacing={0.85} sx={{ mt: 1, maxWidth: 520 }}>
          <Skeleton variant="text" width="88%" height={22} />
          <Skeleton variant="text" width="74%" height={22} />
          <Skeleton variant="text" width="46%" height={22} />
        </Stack>
      </Box>
    </Stack>
  );
}
