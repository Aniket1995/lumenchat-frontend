import { beforeEach, describe, expect, it, vi } from "vitest";
import { useChatStreamStore } from "../../src/stores/chatStreamStore";

describe("useChatStreamStore", () => {
  beforeEach(() => {
    useChatStreamStore.getState().resetAll();
  });

  it("preserves active stream during /chat -> /chat/:newId creation transition", () => {
    const store = useChatStreamStore.getState();
    store.setActiveConversationId("conv-new");
    const controller = store.beginStream("conv-new", "Create a chart");

    expect(controller.signal.aborted).toBe(false);

    // Simulates ChatPage mounting/updating for the exact newly created conversationId
    useChatStreamStore.getState().abortIfDifferentConversation("conv-new");

    const after = useChatStreamStore.getState();
    expect(after.isStreaming).toBe(true);
    expect(after.activeConversationId).toBe("conv-new");
    expect(controller.signal.aborted).toBe(false);
  });

  it("aborts active stream when navigating to a different conversation or /chat", () => {
    const controller = useChatStreamStore
      .getState()
      .beginStream("conv-1", "Explain caching");

    useChatStreamStore.getState().appendToken("Partial answer");
    useChatStreamStore.getState().abortIfDifferentConversation("conv-2");

    const switched = useChatStreamStore.getState();
    expect(controller.signal.aborted).toBe(true);
    expect(switched.isStreaming).toBe(false);
    expect(switched.streamContent).toBe("");
    expect(switched.pendingUserMessage).toBeNull();
    expect(switched.activeConversationId).toBe("conv-2");

    // Also aborts pending sync turns when navigating back to /chat (null)
    const syncController = useChatStreamStore
      .getState()
      .beginSyncTurn("conv-2", "Sync prompt");
    useChatStreamStore.getState().abortIfDifferentConversation(null);

    expect(syncController.signal.aborted).toBe(true);
    expect(useChatStreamStore.getState().isPendingSync).toBe(false);
    expect(useChatStreamStore.getState().activeConversationId).toBeNull();
  });

  it("tracks streamThinking, toolSteps, in-session reasoning duration, and resets cleanly", () => {
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(500);

    const store = useChatStreamStore.getState();
    store.beginStream("conv-1", "Compare Redis and Postgres");

    store.applyMeta({
      conversation_id: "conv-1",
      conversation_title: "Redis vs Postgres",
      user_message_id: "user-1",
      assistant_message_id: "asst-1",
      model: "gemma4:e2b",
    });
    expect(useChatStreamStore.getState().pendingUserMessage?.serverId).toBe("user-1");

    nowSpy.mockReturnValue(1_000);
    store.appendThinking("Considering trade-offs...");
    store.addToolCall({
      id: "tool-1",
      name: "render_chart",
      arguments: { chart_type: "bar" },
    });
    store.completeToolCall({
      id: "tool-1",
      name: "render_chart",
      result: { rendered: true },
      latency_ms: 12,
    });
    nowSpy.mockReturnValue(2_350);
    store.appendToken("Here is the comparison.");
    nowSpy.mockReturnValue(2_500);
    store.finalizeStreamDone({
      message_id: "asst-1",
      is_stopped: false,
      usage: {
        prompt_tokens: 18,
        eval_tokens: 42,
        ttft_ms: 142,
        tokens_per_sec: 108.5,
        cache_status: "miss",
      },
    });

    const finished = useChatStreamStore.getState();
    expect(finished.streamThinking).toBe("Considering trade-offs...");
    expect(finished.streamContent).toBe("Here is the comparison.");
    expect(finished.inSessionReasoningByMsgId["asst-1"]).toEqual({
      durationMs: 1_350,
      toolSteps: [
        {
          id: "tool-1",
          name: "render_chart",
          arguments: { chart_type: "bar" },
          status: "done",
          latencyMs: 12,
          result: { rendered: true },
        },
      ],
    });

    // clearActiveTurn preserves inSessionReasoningByMsgId and error for display
    finished.setError("Minor warning");
    finished.clearActiveTurn();
    expect(useChatStreamStore.getState().streamContent).toBe("");
    expect(useChatStreamStore.getState().inSessionReasoningByMsgId["asst-1"]).toBeDefined();
    expect(useChatStreamStore.getState().error).toBe("Minor warning");

    // resetAll wipes everything
    useChatStreamStore.getState().resetAll();
    expect(useChatStreamStore.getState().inSessionReasoningByMsgId).toEqual({});
    expect(useChatStreamStore.getState().error).toBeNull();
  });

  it("clears editTarget and lastFailedAction on conversation switch and resetAll", () => {
    const store = useChatStreamStore.getState();
    store.setActiveConversationId("conv-1");
    store.setEditTarget({ id: "u1", content: "Original prompt" });
    store.setLastFailedAction({
      kind: "send",
      conversationId: "conv-1",
      content: "Original prompt",
      editMessageId: "u1",
    });

    useChatStreamStore.getState().abortIfDifferentConversation("conv-2");
    expect(useChatStreamStore.getState().editTarget).toBeNull();
    expect(useChatStreamStore.getState().lastFailedAction).toBeNull();

    useChatStreamStore.getState().setEditTarget({ id: "u2", content: "Another" });
    useChatStreamStore.getState().setLastFailedAction({
      kind: "regenerate",
      conversationId: "conv-2",
      messageId: "a2",
    });
    useChatStreamStore.getState().resetAll();
    expect(useChatStreamStore.getState().editTarget).toBeNull();
    expect(useChatStreamStore.getState().lastFailedAction).toBeNull();
  });
});
