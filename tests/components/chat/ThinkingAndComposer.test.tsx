import { useState } from "react";
import { ThemeProvider } from "@mui/material";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Composer } from "../../../src/components/chat/Composer";
import { MessageBubble } from "../../../src/components/chat/MessageBubble";
import { MessageList } from "../../../src/components/chat/MessageList";
import { TelemetryCaption } from "../../../src/components/chat/TelemetryCaption";
import { ThinkingAccordion } from "../../../src/components/chat/ThinkingAccordion";
import { useChatStreamStore } from "../../../src/stores/chatStreamStore";
import { buildLumenTheme } from "../../../src/theme/palette";
import type { MessageOut } from "../../../src/types/chat";

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider theme={buildLumenTheme("dark")}>{ui}</ThemeProvider>);
}

describe("Composer, ThinkingAccordion, TelemetryCaption & MessageList", () => {
  it("handles Composer Enter send, Shift+Enter newline, IME composition guard, Stop button, and Thinking toggle", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    const onStop = vi.fn();
    const onToggleThinking = vi.fn();

    function Harness({ isStreaming = false }: { isStreaming?: boolean }) {
      const [draft, setDraft] = useState("Hello");
      return (
        <Composer
          draft={draft}
          onDraftChange={setDraft}
          modelName="gemma4:e2b"
          enableThinking={false}
          onToggleThinking={onToggleThinking}
          onSend={() => onSend(draft)}
          onStop={onStop}
          isStreaming={isStreaming}
        />
      );
    }

    const { rerender } = renderWithTheme(<Harness />);
    const input = screen.getByLabelText("Message LumenChat");

    // IME composing Enter should NOT submit
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(onSend).not.toHaveBeenCalled();

    // Shift+Enter inserts newline instead of sending
    await user.click(input);
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    expect(onSend).not.toHaveBeenCalled();

    // Plain Enter submits
    await user.keyboard("{Enter}");
    expect(onSend).toHaveBeenCalledTimes(1);

    // Thinking toggle pill fires callback
    const thinkingBtn = screen.getByRole("button", { name: /thinking: off/i });
    expect(thinkingBtn).toHaveAttribute("aria-pressed", "false");
    await user.click(thinkingBtn);
    expect(onToggleThinking).toHaveBeenCalledTimes(1);

    // During streaming, Stop button replaces Send button
    rerender(
      <ThemeProvider theme={buildLumenTheme("dark")}>
        <Harness isStreaming />
      </ThemeProvider>,
    );
    const stopBtn = screen.getByRole("button", { name: "Stop generating" });
    await user.click(stopBtn);
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Send message" })).not.toBeInTheDocument();
  });

  it("renders Zone 1 ThinkingAccordion separately above Zone 2 response body with live tool steps and persisted fallback", async () => {
    const user = userEvent.setup();
    renderWithTheme(
      <ThinkingAccordion
        thinkingText="Step 1: inspect query latency"
        toolSteps={[
          {
            id: "t1",
            name: "render_chart",
            arguments: {},
            status: "done",
            latencyMs: 12,
          },
        ]}
        isThinkingActive
        startedAt={Date.now() - 1_200}
      />,
    );

    expect(screen.getByTestId("thinking-pulse-dot")).toBeInTheDocument();
    expect(screen.getByText(/Thinking…/)).toBeInTheDocument();
    expect(screen.getByText("render_chart · 12ms")).toBeInTheDocument();
    expect(screen.getByText("Step 1: inspect query latency")).toBeInTheDocument();

    // Persisted message without duration/toolSteps shows "Thought process" collapsed by default
    const persistedMsg: MessageOut = {
      id: "msg-persisted",
      conversation_id: "conv-1",
      sequence: 2,
      role: "assistant",
      content: "Actual answer body",
      thinking: "Hidden reasoning on reload",
      rich_blocks: null,
      feedback: null,
      is_stopped: false,
      token_usage: {
        prompt_tokens: 12,
        eval_tokens: 24,
        ttft_ms: 142,
        tokens_per_sec: 108.5,
        cache_status: "miss",
      },
      created_at: "2026-12-02T10:00:00Z",
    };

    renderWithTheme(<MessageBubble message={persistedMsg} />);
    const toggleBtn = screen.getByRole("button", { name: /Thought process/i });
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Actual answer body")).toBeInTheDocument();
    expect(
      screen.getByText("TTFT: 142ms · 108.5 tok/s · Cache: miss"),
    ).toBeInTheDocument();

    await user.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Hidden reasoning on reload")).toBeInTheDocument();
  });

  it("renders TelemetryCaption stopped indicator when is_stopped and content is empty", () => {
    renderWithTheme(<TelemetryCaption isStopped isEmptyContent />);
    expect(screen.getByText("Generation stopped")).toBeInTheDocument();
  });

  it("renders MessageList empty state when conversation has no turns", () => {
    renderWithTheme(<MessageList messages={[]} conversationId="conv-empty" />);
    expect(screen.getByText("No messages in this conversation yet.")).toBeInTheDocument();
  });

  it("pauses auto-scroll while streaming when the user scrolls up", () => {
    useChatStreamStore.getState().resetAll();
    useChatStreamStore.getState().beginStream("conv-scroll", "Generate code");

    renderWithTheme(<MessageList messages={[]} conversationId="conv-scroll" />);
    const scroller = screen.getByTestId("message-list-scroller");

    Object.defineProperty(scroller, "scrollHeight", { value: 1200, configurable: true });
    Object.defineProperty(scroller, "clientHeight", { value: 400, configurable: true });
    scroller.scrollTop = 100;
    fireEvent.scroll(scroller);

    act(() => {
      useChatStreamStore.getState().appendToken("```python\nprint(1)\n```");
    });

    // User scrolled up (distance from bottom = 700 > 80), so scrollTop must stay put
    expect(scroller.scrollTop).toBe(100);

    // When scrolled back near bottom, new tokens keep scroll pinned to bottom
    scroller.scrollTop = 760;
    fireEvent.scroll(scroller);
    act(() => {
      useChatStreamStore.getState().appendToken("\nDone");
    });
    expect(scroller.scrollTop).toBe(1200);
  });
});
