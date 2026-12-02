/**
 * Canonical RichBlock and 9-event SSE streaming protocol DTOs.
 *
 * Mirrors `backend/app/schemas/rich_block.py` and `backend/app/schemas/sse.py` 1:1.
 */

/** Single data series definition rendered by Recharts. */
export interface ChartSeries {
  key: string;
  label: string;
  color?: string;
}

/** Canonical payload for `ChartBlock` and extracted fenced ```` ```chart ```` blocks. */
export interface ChartPayload {
  chart_type: "bar" | "line" | "area" | "pie";
  title: string;
  x_key: string;
  series: ChartSeries[];
  data: Record<string, unknown>[];
}

/** Rich block representing an interactive chart. */
export interface ChartBlock {
  type: "chart";
  payload: ChartPayload;
}

/** Canonical payload for `ImageBlock` containing inline SVG or allowlisted URL. */
export interface ImagePayload {
  svg?: string | null;
  url?: string | null;
  alt: string;
  caption?: string | null;
}

/** Rich block representing an inline SVG diagram or validated image. */
export interface ImageBlock {
  type: "image";
  payload: ImagePayload;
}

/** Single clickable follow-up chip presented after an assistant message. */
export interface ChoiceItem {
  id: string;
  label: string;
  prompt: string;
}

/** Payload wrapper holding follow-up choice chips. */
export interface ChoicesPayload {
  items: ChoiceItem[];
}

/** Rich block representing interactive follow-up choice chips. */
export interface ChoicesBlock {
  type: "choices";
  payload: ChoicesPayload;
}

/** Strict 3-variant discriminated union persisted in `messages.rich_blocks`. */
export type RichBlock = ChartBlock | ImageBlock | ChoicesBlock;

/** Token and timing telemetry attached to `event: done` and persisted `token_usage`. */
export interface SSETokenUsage {
  prompt_tokens: number;
  eval_tokens: number;
  ttft_ms: number;
  tokens_per_sec: number;
  cache_status: "hit" | "miss";
}

/** Payload for `event: meta` emitted before assistant generation begins. */
export interface SSEMetaData {
  conversation_id: string;
  conversation_title: string;
  user_message_id: string;
  assistant_message_id: string;
  model: string;
}

/** Payload for `event: thinking` streaming reasoning deltas. */
export interface SSEThinkingData {
  delta: string;
}

/** Payload for `event: token` streaming Markdown answer deltas. */
export interface SSETokenData {
  delta: string;
}

/** Payload for `event: tool_call` announcing an invoked tool. */
export interface SSEToolCallData {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

/** Payload for `event: tool_result` reporting tool execution outcome. */
export interface SSEToolResultData {
  id: string;
  name: string;
  result: Record<string, unknown>;
  latency_ms: number;
}

/** Payload for `event: rich_block` delivering a chart or image block. */
export type SSERichBlockData =
  | {
      type: "chart";
      payload: ChartPayload;
    }
  | {
      type: "image";
      payload: ImagePayload;
    };

/** Payload for `event: choices` delivering follow-up suggestion chips. */
export interface SSEChoicesData {
  items: ChoiceItem[];
}

/** Payload for `event: done` emitted when generation finishes or stops. */
export interface SSEDoneData {
  message_id: string;
  is_stopped: boolean;
  usage: SSETokenUsage;
}

/** Payload for `event: error` emitted on mid-stream failure. */
export interface SSEErrorData {
  code: string;
  message: string;
}
