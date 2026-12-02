import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "../../src/api/client";
import {
  regenerateMessageSync,
  sendMessageSync,
  updateMessageFeedback,
} from "../../src/api/messages";
import {
  readSSEStream,
  streamChatMessage,
  streamRegenerateMessage,
  type SSECallbacks,
} from "../../src/api/sse";
import { useAuthStore } from "../../src/stores/authStore";
import { useUiStore } from "../../src/stores/uiStore";

function createChunkedStream(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  let index = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index < chunks.length) {
        const chunk = chunks[index];
        index += 1;
        if (chunk) {
          controller.enqueue(chunk);
        }
        return;
      }
      controller.close();
    },
  });
}

describe("SSE client & message endpoints", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    useAuthStore.getState().setToken("test-jwt");
    useUiStore.getState().clearRateLimitNotice();
    useUiStore.getState().closeSnackbar();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("decodes multi-byte UTF-8 characters split across stream chunks and ignores SSE comments", async () => {
    const encoder = new TextEncoder();
    const fullPayload = [
      ": heartbeat keep-alive\r\n\r\n",
      "event: token\r\n",
      'data: {"delta":"Hello 🚀 你好"}\r\n\r\n',
      "event: token\n",
      "data: {\"delta\":\n",
      "data: \" world\"}\n\n",
    ].join("");

    const rawBytes = encoder.encode(fullPayload);
    // Find the start of the 4-byte emoji 🚀 (0xF0) and split right through it
    const rocketIdx = rawBytes.indexOf(0xf0);
    expect(rocketIdx).toBeGreaterThan(0);

    const chunk1 = rawBytes.slice(0, rocketIdx + 2);
    const chunk2 = rawBytes.slice(rocketIdx + 2, rocketIdx + 7);
    const chunk3 = rawBytes.slice(rocketIdx + 7);

    const tokens: string[] = [];
    await readSSEStream(createChunkedStream([chunk1, chunk2, chunk3]), {
      onToken: (data) => tokens.push(data.delta),
    });

    expect(tokens).toEqual(["Hello 🚀 你好", " world"]);
  });

  it("dispatches all 9 SSE events with strongly typed payloads", async () => {
    const encoder = new TextEncoder();
    const sseText = [
      'event: meta\ndata: {"conversation_id":"c1","conversation_title":"Demo Chat","user_message_id":"u1","assistant_message_id":"a1","model":"gemma4:e2b"}\n\n',
      'event: thinking\ndata: {"delta":"Analyzing step 1"}\n\n',
      'event: tool_call\ndata: {"id":"tc1","name":"render_chart","arguments":{"chart_type":"bar"}}\n\n',
      'event: tool_result\ndata: {"id":"tc1","name":"render_chart","result":{"ok":true},"latency_ms":12}\n\n',
      'event: rich_block\ndata: {"type":"image","payload":{"alt":"Diagram","svg":"<svg></svg>"}}\n\n',
      'event: token\ndata: {"delta":"Final answer"}\n\n',
      'event: choices\ndata: {"items":[{"id":"ch1","label":"Next","prompt":"Tell me more"}]}\n\n',
      'event: done\ndata: {"message_id":"a1","is_stopped":false,"usage":{"prompt_tokens":10,"eval_tokens":20,"ttft_ms":142,"tokens_per_sec":108.5,"cache_status":"miss"}}\n\n',
      'event: error\ndata: {"code":"stream_err","message":"Recoverable notice"}\n\n',
    ].join("");

    const stream = createChunkedStream([encoder.encode(sseText)]);
    const callbacks: Required<SSECallbacks> = {
      onMeta: vi.fn(),
      onThinking: vi.fn(),
      onToken: vi.fn(),
      onToolCall: vi.fn(),
      onToolResult: vi.fn(),
      onRichBlock: vi.fn(),
      onChoices: vi.fn(),
      onDone: vi.fn(),
      onError: vi.fn(),
    };

    await readSSEStream(stream, callbacks);

    expect(callbacks.onMeta).toHaveBeenCalledWith({
      conversation_id: "c1",
      conversation_title: "Demo Chat",
      user_message_id: "u1",
      assistant_message_id: "a1",
      model: "gemma4:e2b",
    });
    expect(callbacks.onThinking).toHaveBeenCalledWith({ delta: "Analyzing step 1" });
    expect(callbacks.onToolCall).toHaveBeenCalledWith({
      id: "tc1",
      name: "render_chart",
      arguments: { chart_type: "bar" },
    });
    expect(callbacks.onToolResult).toHaveBeenCalledWith({
      id: "tc1",
      name: "render_chart",
      result: { ok: true },
      latency_ms: 12,
    });
    expect(callbacks.onRichBlock).toHaveBeenCalledWith({
      type: "image",
      payload: { alt: "Diagram", svg: "<svg></svg>" },
    });
    expect(callbacks.onToken).toHaveBeenCalledWith({ delta: "Final answer" });
    expect(callbacks.onChoices).toHaveBeenCalledWith({
      items: [{ id: "ch1", label: "Next", prompt: "Tell me more" }],
    });
    expect(callbacks.onDone).toHaveBeenCalledWith({
      message_id: "a1",
      is_stopped: false,
      usage: {
        prompt_tokens: 10,
        eval_tokens: 20,
        ttft_ms: 142,
        tokens_per_sec: 108.5,
        cache_status: "miss",
      },
    });
    expect(callbacks.onError).toHaveBeenCalledWith({
      code: "stream_err",
      message: "Recoverable notice",
    });
  });

  it("throws ApiClientError on pre-stream HTTP 429 rate-limit response", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          detail: "Chat rate limit exceeded",
          code: "rate_limited",
          request_id: "req-sse-429",
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": "25",
          },
        },
      ),
    );

    const onError = vi.fn();
    await expect(
      streamChatMessage("conv-1", { content: "Hi" }, { onError }),
    ).rejects.toBeInstanceOf(ApiClientError);

    expect(onError).not.toHaveBeenCalled();
    expect(useUiStore.getState().rateLimitNotice).toEqual({
      retryAfterSec: 25,
      detail: "Chat rate limit exceeded",
    });
  });

  it("exits cleanly on AbortSignal without throwing or calling onError", async () => {
    const encoder = new TextEncoder();
    const controller = new AbortController();
    const onToken = vi.fn();
    const onError = vi.fn();
    let cancelled = false;

    const stream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        ctrl.enqueue(encoder.encode('event: token\ndata: {"delta":"First"}\n\n'));
      },
      pull() {
        return new Promise(() => {
          // Intentionally pending until cancelled by AbortSignal.
        });
      },
      cancel() {
        cancelled = true;
      },
    });

    const readPromise = readSSEStream(stream, { onToken, onError }, controller.signal);
    await vi.waitFor(() => {
      expect(onToken).toHaveBeenCalledWith({ delta: "First" });
    });

    controller.abort();
    await expect(readPromise).resolves.toBeUndefined();
    expect(cancelled).toBe(true);
    expect(onError).not.toHaveBeenCalled();
  });

  it("posts regenerate stream and sync message/feedback endpoints cleanly", async () => {
    const encoder = new TextEncoder();
    fetchMock.mockResolvedValueOnce(
      new Response(
        createChunkedStream([
          encoder.encode('event: token\ndata: {"delta":"Regenerated"}\n\n'),
        ]),
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      ),
    );

    const tokens: string[] = [];
    await streamRegenerateMessage(
      "conv-9",
      "msg-4",
      { model: "gemma4:e2b" },
      { onToken: (d) => tokens.push(d.delta) },
    );
    expect(tokens).toEqual(["Regenerated"]);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/conversations/conv-9/messages/msg-4/regenerate/stream",
      expect.objectContaining({ method: "POST" }),
    );

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ conversation_title: "Sync Chat" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await sendMessageSync("conv-9", { content: "Hello" });
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/v1/conversations/conv-9/messages",
      expect.objectContaining({ method: "POST" }),
    );

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ conversation_title: "Sync Regen" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await regenerateMessageSync("conv-9", "msg-4");
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/v1/conversations/conv-9/messages/msg-4/regenerate",
      expect.objectContaining({ method: "POST" }),
    );

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "msg-4", feedback: "up" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const updated = await updateMessageFeedback("conv-9", "msg-4", { feedback: "up" });
    expect(updated.feedback).toBe("up");
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/v1/conversations/conv-9/messages/msg-4/feedback",
      expect.objectContaining({ method: "PATCH" }),
    );
  });
});
