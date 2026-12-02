import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@mui/material";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../../../src/api/queryClient";
import { MessageBubble } from "../../../src/components/chat/MessageBubble";
import { ChoiceChips } from "../../../src/components/rich/ChoiceChips";
import { ChatPage } from "../../../src/pages/ChatPage";
import { useAuthStore } from "../../../src/stores/authStore";
import { useChatStreamStore } from "../../../src/stores/chatStreamStore";
import { buildLumenTheme } from "../../../src/theme/palette";
import type { MessageOut } from "../../../src/types/chat";
import type { ChoiceItem } from "../../../src/types/rich";

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider theme={buildLumenTheme("dark")}>{ui}</ThemeProvider>);
}

const SAMPLE_ITEMS: ChoiceItem[] = [
  {
    id: "c1",
    label: "Show benchmarks",
    prompt: "Compare p95 latency across Redis and Postgres",
  },
  {
    id: "c2",
    label: "Explain caching",
    prompt: "How does semantic cache invalidation work?",
  },
];

describe("ChoiceChips & MessageBubble Zone 2/Zone 3 wiring", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    queryClient.clear();
    useChatStreamStore.getState().resetAll();
  });
  it("dispatches 'send' on normal click and 'fill' on Shift+Click", async () => {
    const user = userEvent.setup();
    const onSelectPrompt = vi.fn();

    renderWithTheme(
      <ChoiceChips items={SAMPLE_ITEMS} onSelectPrompt={onSelectPrompt} />,
    );

    expect(screen.getByText("Suggested next actions")).toBeInTheDocument();

    const firstChip = screen.getByRole("button", { name: "Show benchmarks" });
    await user.click(firstChip);
    expect(onSelectPrompt).toHaveBeenCalledWith(
      "Compare p95 latency across Redis and Postgres",
      "send",
    );

    const secondChip = screen.getByRole("button", { name: "Explain caching" });
    await user.keyboard("{Shift>}");
    await user.click(secondChip);
    await user.keyboard("{/Shift}");
    expect(onSelectPrompt).toHaveBeenCalledWith(
      "How does semantic cache invalidation work?",
      "fill",
    );
  });

  it("suppresses clicks when disabled and renders nothing when items are empty", () => {
    const onSelectPrompt = vi.fn();
    const { container, rerender } = renderWithTheme(
      <ChoiceChips
        items={SAMPLE_ITEMS}
        onSelectPrompt={onSelectPrompt}
        disabled
      />,
    );

    const chipBtn = screen.getByRole("button", { name: "Show benchmarks" });
    expect(chipBtn).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(chipBtn);
    expect(onSelectPrompt).not.toHaveBeenCalled();

    rerender(
      <ThemeProvider theme={buildLumenTheme("dark")}>
        <ChoiceChips items={[]} onSelectPrompt={onSelectPrompt} />
      </ThemeProvider>,
    );
    expect(container.querySelector('[data-testid="choice-chips"]')).toBeNull();
  });

  it("renders rich ImageBlock in Zone 2 and ChoiceChips in Zone 3 for MessageBubble", async () => {
    const user = userEvent.setup();
    const onChoiceSelect = vi.fn();

    const msg: MessageOut = {
      id: "msg-rich-1",
      conversation_id: "conv-1",
      sequence: 2,
      role: "assistant",
      content: "**Overview**\n\nSee the diagram below.",
      thinking: null,
      rich_blocks: [
        {
          type: "image",
          payload: {
            svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40"><rect width="90" height="30" /></svg>',
            alt: "Cache flow",
            caption: "Cache lookup path",
          },
        },
        {
          type: "choices",
          payload: { items: SAMPLE_ITEMS },
        },
      ],
      feedback: null,
      is_stopped: false,
      token_usage: null,
      created_at: "2026-12-02T10:00:00Z",
    };

    renderWithTheme(
      <MessageBubble message={msg} onChoiceSelect={onChoiceSelect} />,
    );

    expect(screen.getByText("Overview")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Cache flow" })).toBeInTheDocument();
    expect(screen.getByText("Cache lookup path")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Show benchmarks" }));
    expect(onChoiceSelect).toHaveBeenCalledWith(
      "Compare p95 latency across Redis and Postgres",
      "send",
    );
  });

  it("populates Composer on Shift+Click and sends follow-up prompt on normal Click inside ChatPage", async () => {
    const user = userEvent.setup();
    const encoder = new TextEncoder();
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    useAuthStore.getState().setToken("jwt-token");
    useChatStreamStore.getState().resetAll();
    queryClient.clear();

    const persistedMessages: MessageOut[] = [
      {
        id: "a-init",
        conversation_id: "conv-choice-1",
        sequence: 1,
        role: "assistant",
        content: "Choose a follow-up.",
        thinking: null,
        rich_blocks: [{ type: "choices", payload: { items: SAMPLE_ITEMS } }],
        feedback: null,
        is_stopped: false,
        token_usage: null,
        created_at: "2026-12-02T10:00:00Z",
      },
    ];

    let streamSentBody: string | null = null;

    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url === "/api/v1/settings" && method === "GET") {
        return new Response(
          JSON.stringify({
            id: "set-1",
            user_id: "user-1",
            theme_mode: "dark",
            default_model: "gemma4:e2b",
            system_prompt: null,
            temperature: 0.7,
            stream_responses: true,
            enable_thinking: false,
            updated_at: "2026-12-02T10:00:00Z",
          }),
          { status: 200 },
        );
      }
      if (url.startsWith("/api/v1/conversations?") && method === "GET") {
        return new Response(
          JSON.stringify({ items: [], total: 0, limit: 20, offset: 0 }),
          { status: 200 },
        );
      }
      if (url === "/api/v1/conversations/conv-choice-1" && method === "GET") {
        return new Response(
          JSON.stringify({
            id: "conv-choice-1",
            user_id: "user-1",
            title: "Choices Thread",
            model: "gemma4:e2b",
            is_pinned: false,
            created_at: "2026-12-02T10:00:00Z",
            updated_at: "2026-12-02T10:00:00Z",
          }),
          { status: 200 },
        );
      }
      if (url.startsWith("/api/v1/conversations/conv-choice-1/messages?") && method === "GET") {
        return new Response(
          JSON.stringify({
            items: persistedMessages,
            total: persistedMessages.length,
            limit: 100,
            offset: 0,
          }),
          { status: 200 },
        );
      }
      if (
        url === "/api/v1/conversations/conv-choice-1/messages/stream" &&
        method === "POST"
      ) {
        streamSentBody = String(init?.body ?? "");
        const sse = [
          'event: meta\ndata: {"conversation_id":"conv-choice-1","conversation_title":"Choices Thread","user_message_id":"u-2","assistant_message_id":"a-2","model":"gemma4:e2b"}\n\n',
          'event: token\ndata: {"delta":"Benchmark summary ready."}\n\n',
          'event: done\ndata: {"message_id":"a-2","is_stopped":false,"usage":{"prompt_tokens":8,"eval_tokens":10,"ttft_ms":50,"tokens_per_sec":100,"cache_status":"miss"}}\n\n',
        ].join("");
        persistedMessages.push(
          {
            id: "u-2",
            conversation_id: "conv-choice-1",
            sequence: 2,
            role: "user",
            content: "Compare p95 latency across Redis and Postgres",
            thinking: null,
            rich_blocks: null,
            feedback: null,
            is_stopped: false,
            token_usage: null,
            created_at: "2026-12-02T10:00:01Z",
          },
          {
            id: "a-2",
            conversation_id: "conv-choice-1",
            sequence: 3,
            role: "assistant",
            content: "Benchmark summary ready.",
            thinking: null,
            rich_blocks: null,
            feedback: null,
            is_stopped: false,
            token_usage: null,
            created_at: "2026-12-02T10:00:02Z",
          },
        );
        return new Response(
          new ReadableStream<Uint8Array>({
            start(ctrl) {
              ctrl.enqueue(encoder.encode(sse));
              ctrl.close();
            },
          }),
          { status: 200, headers: { "Content-Type": "text/event-stream" } },
        );
      }
      return new Response("Not Found", { status: 404 });
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider theme={buildLumenTheme("dark")}>
          <MemoryRouter initialEntries={["/chat/conv-choice-1"]}>
            <Routes>
              <Route path="/chat/:conversationId" element={<ChatPage />} />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </QueryClientProvider>,
    );

    const fillChip = await screen.findByRole("button", { name: "Explain caching" });
    await user.keyboard("{Shift>}");
    await user.click(fillChip);
    await user.keyboard("{/Shift}");

    const composerInput = screen.getByLabelText("Message LumenChat");
    expect(composerInput).toHaveValue("How does semantic cache invalidation work?");
    expect(streamSentBody).toBeNull();

    const sendChip = screen.getByRole("button", { name: "Show benchmarks" });
    await user.click(sendChip);

    await waitFor(() => {
      expect(screen.getByText("Benchmark summary ready.")).toBeInTheDocument();
    });
    expect(streamSentBody).toContain("Compare p95 latency across Redis and Postgres");
  });
});
