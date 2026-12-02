import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@mui/material";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../../../src/api/queryClient";
import { ChatPage } from "../../../src/pages/ChatPage";
import { useAuthStore } from "../../../src/stores/authStore";
import { useChatStreamStore } from "../../../src/stores/chatStreamStore";
import { useUiStore } from "../../../src/stores/uiStore";
import { buildLumenTheme } from "../../../src/theme/palette";
import type { SettingsOut } from "../../../src/types/api";
import type { MessageOut } from "../../../src/types/chat";

function renderChatPage(initialRoute = "/chat") {
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={buildLumenTheme("dark")}>
        <MemoryRouter initialEntries={[initialRoute]}>
          <Routes>
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/chat/:conversationId" element={<ChatPage />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("F2.1 Chat Pipeline (SSE, Sync Fallback & Stop)", () => {
  const fetchMock = vi.fn<typeof fetch>();

  const defaultSettings: SettingsOut = {
    id: "set-1",
    user_id: "user-1",
    theme_mode: "dark",
    default_model: "gemma4:e2b",
    system_prompt: null,
    temperature: 0.7,
    stream_responses: true,
    enable_thinking: false,
    updated_at: "2026-12-02T10:00:00Z",
  };

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    window.localStorage.clear();
    useAuthStore.getState().setToken("jwt-token");
    useUiStore.getState().closeSnackbar();
    useChatStreamStore.getState().resetAll();
    queryClient.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders SyncLoadingBubble during Sync mode and completes a Sync turn via ChatPage", async () => {
    const user = userEvent.setup();
    const syncSettings: SettingsOut = {
      ...defaultSettings,
      stream_responses: false,
    };

    let messagesList: MessageOut[] = [];
    let resolveSyncPost: ((res: Response) => void) | null = null;

    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url === "/api/v1/settings" && method === "GET") {
        return new Response(JSON.stringify(syncSettings), { status: 200 });
      }
      if (url.startsWith("/api/v1/conversations?") || url === "/api/v1/conversations") {
        if (method === "GET") {
          return new Response(
            JSON.stringify({ items: [], total: 0, limit: 20, offset: 0 }),
            { status: 200 },
          );
        }
      }
      if (url === "/api/v1/conversations/conv-sync" && method === "GET") {
        return new Response(
          JSON.stringify({
            id: "conv-sync",
            user_id: "user-1",
            title: "Sync Thread",
            model: "gemma4:e2b",
            is_pinned: false,
            created_at: "2026-12-02T10:00:00Z",
            updated_at: "2026-12-02T10:00:00Z",
          }),
          { status: 200 },
        );
      }
      if (url.startsWith("/api/v1/conversations/conv-sync/messages") && method === "GET") {
        return new Response(
          JSON.stringify({
            items: messagesList,
            total: messagesList.length,
            limit: 100,
            offset: 0,
          }),
          { status: 200 },
        );
      }
      if (url === "/api/v1/conversations/conv-sync/messages" && method === "POST") {
        return new Promise<Response>((resolve) => {
          resolveSyncPost = resolve;
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    renderChatPage("/chat/conv-sync");
    const input = await screen.findByLabelText("Message LumenChat");
    await user.type(input, "Sync question{Enter}");

    await waitFor(() => {
      expect(screen.getByTestId("sync-loading-bubble")).toBeInTheDocument();
    });

    messagesList = [
      {
        id: "u-sync-1",
        conversation_id: "conv-sync",
        sequence: 1,
        role: "user",
        content: "Sync question",
        thinking: null,
        rich_blocks: null,
        feedback: null,
        is_stopped: false,
        token_usage: null,
        created_at: "2026-12-02T10:00:01Z",
      },
      {
        id: "a-sync-1",
        conversation_id: "conv-sync",
        sequence: 2,
        role: "assistant",
        content: "Sync answer delivered",
        thinking: null,
        rich_blocks: null,
        feedback: null,
        is_stopped: false,
        token_usage: {
          prompt_tokens: 5,
          eval_tokens: 8,
          ttft_ms: 85,
          tokens_per_sec: 95.0,
          cache_status: "hit",
        },
        created_at: "2026-12-02T10:00:02Z",
      },
    ];

    resolveSyncPost!(
      new Response(
        JSON.stringify({
          conversation_title: "Sync Thread",
          user_message: messagesList[0],
          assistant_message: messagesList[1],
        }),
        { status: 200 },
      ),
    );

    await waitFor(() => {
      expect(screen.getByText("Sync answer delivered")).toBeInTheDocument();
    });
    expect(screen.getByText("TTFT: 85ms · 95.0 tok/s · Cache: hit")).toBeInTheDocument();
  });

  it("toggles Thinking via PATCH /api/v1/settings and streams a new chat from /chat without route-abort", async () => {
    const user = userEvent.setup();
    const encoder = new TextEncoder();
    let currentSettings = { ...defaultSettings };
    let persistedMessages: MessageOut[] = [];

    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url === "/api/v1/settings" && method === "GET") {
        return new Response(JSON.stringify(currentSettings), { status: 200 });
      }
      if (url === "/api/v1/settings" && method === "PATCH") {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          enable_thinking?: boolean;
        };
        currentSettings = {
          ...currentSettings,
          enable_thinking: body.enable_thinking ?? currentSettings.enable_thinking,
        };
        return new Response(JSON.stringify(currentSettings), { status: 200 });
      }
      if (url.startsWith("/api/v1/conversations?") || url === "/api/v1/conversations") {
        if (method === "GET") {
          return new Response(
            JSON.stringify({ items: [], total: 0, limit: 20, offset: 0 }),
            { status: 200 },
          );
        }
        if (method === "POST") {
          return new Response(
            JSON.stringify({
              id: "conv-stream-1",
              user_id: "user-1",
              title: "New Chat",
              model: "gemma4:e2b",
              is_pinned: false,
              created_at: "2026-12-02T10:00:00Z",
              updated_at: "2026-12-02T10:00:00Z",
            }),
            { status: 201 },
          );
        }
      }
      if (url === "/api/v1/conversations/conv-stream-1" && method === "GET") {
        return new Response(
          JSON.stringify({
            id: "conv-stream-1",
            user_id: "user-1",
            title: "Auto Titled Thread",
            model: "gemma4:e2b",
            is_pinned: false,
            created_at: "2026-12-02T10:00:00Z",
            updated_at: "2026-12-02T10:00:00Z",
          }),
          { status: 200 },
        );
      }
      if (
        url.startsWith("/api/v1/conversations/conv-stream-1/messages?") &&
        method === "GET"
      ) {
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
        url === "/api/v1/conversations/conv-stream-1/messages/stream" &&
        method === "POST"
      ) {
        persistedMessages = [
          {
            id: "u-1",
            conversation_id: "conv-stream-1",
            sequence: 1,
            role: "user",
            content: "Explain Redis",
            thinking: null,
            rich_blocks: null,
            feedback: null,
            is_stopped: false,
            token_usage: null,
            created_at: "2026-12-02T10:00:01Z",
          },
          {
            id: "a-1",
            conversation_id: "conv-stream-1",
            sequence: 2,
            role: "assistant",
            content: "Redis is an in-memory store.",
            thinking: "Drafting concise explanation",
            rich_blocks: null,
            feedback: null,
            is_stopped: false,
            token_usage: {
              prompt_tokens: 15,
              eval_tokens: 30,
              ttft_ms: 110,
              tokens_per_sec: 120.4,
              cache_status: "miss",
            },
            created_at: "2026-12-02T10:00:02Z",
          },
        ];

        const sseFrames = [
          'event: meta\ndata: {"conversation_id":"conv-stream-1","conversation_title":"Auto Titled Thread","user_message_id":"u-1","assistant_message_id":"a-1","model":"gemma4:e2b"}\n\n',
          'event: thinking\ndata: {"delta":"Drafting concise explanation"}\n\n',
          'event: token\ndata: {"delta":"Redis is an in-memory store."}\n\n',
          'event: done\ndata: {"message_id":"a-1","is_stopped":false,"usage":{"prompt_tokens":15,"eval_tokens":30,"ttft_ms":110,"tokens_per_sec":120.4,"cache_status":"miss"}}\n\n',
        ].join("");

        return new Response(
          new ReadableStream<Uint8Array>({
            start(ctrl) {
              ctrl.enqueue(encoder.encode(sseFrames));
              ctrl.close();
            },
          }),
          { status: 200, headers: { "Content-Type": "text/event-stream" } },
        );
      }

      return new Response("Not Found", { status: 404 });
    });

    renderChatPage("/chat");

    const thinkingBtn = await screen.findByRole("button", { name: /thinking: off/i });
    await user.click(thinkingBtn);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /thinking: on/i })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });

    const input = screen.getByLabelText("Message LumenChat");
    await user.type(input, "Explain Redis{Enter}");

    await waitFor(() => {
      expect(screen.getByText("Redis is an in-memory store.")).toBeInTheDocument();
    });
    expect(screen.getByText("TTFT: 110ms · 120.4 tok/s · Cache: miss")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Thought for/i })).toBeInTheDocument();
  });

  it("stops an active SSE stream via Stop generating and renders persisted stopped state", async () => {
    const user = userEvent.setup();
    const encoder = new TextEncoder();
    let persistedMessages: MessageOut[] = [];
    let abortObserved = false;

    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url === "/api/v1/settings" && method === "GET") {
        return new Response(JSON.stringify(defaultSettings), { status: 200 });
      }
      if (url.startsWith("/api/v1/conversations?") && method === "GET") {
        return new Response(
          JSON.stringify({ items: [], total: 0, limit: 20, offset: 0 }),
          { status: 200 },
        );
      }
      if (url === "/api/v1/conversations/conv-stop" && method === "GET") {
        return new Response(
          JSON.stringify({
            id: "conv-stop",
            user_id: "user-1",
            title: "Stop Test",
            model: "gemma4:e2b",
            is_pinned: false,
            created_at: "2026-12-02T10:00:00Z",
            updated_at: "2026-12-02T10:00:00Z",
          }),
          { status: 200 },
        );
      }
      if (url.startsWith("/api/v1/conversations/conv-stop/messages?") && method === "GET") {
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
        url === "/api/v1/conversations/conv-stop/messages/stream" &&
        method === "POST"
      ) {
        init?.signal?.addEventListener("abort", () => {
          abortObserved = true;
        });
        persistedMessages = [
          {
            id: "u-stop-1",
            conversation_id: "conv-stop",
            sequence: 1,
            role: "user",
            content: "Long prompt",
            thinking: null,
            rich_blocks: null,
            feedback: null,
            is_stopped: false,
            token_usage: null,
            created_at: "2026-12-02T10:00:01Z",
          },
          {
            id: "a-stop-1",
            conversation_id: "conv-stop",
            sequence: 2,
            role: "assistant",
            content: "",
            thinking: null,
            rich_blocks: null,
            feedback: null,
            is_stopped: true,
            token_usage: null,
            created_at: "2026-12-02T10:00:02Z",
          },
        ];

        const stream = new ReadableStream<Uint8Array>({
          start(ctrl) {
            ctrl.enqueue(
              encoder.encode(
                'event: meta\ndata: {"conversation_id":"conv-stop","conversation_title":"Stop Test","user_message_id":"u-stop-1","assistant_message_id":"a-stop-1","model":"gemma4:e2b"}\n\n',
              ),
            );
          },
          pull() {
            return new Promise(() => {
              // Keep stream open until Stop generating aborts it
            });
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    renderChatPage("/chat/conv-stop");
    const input = await screen.findByLabelText("Message LumenChat");
    await user.type(input, "Long prompt{Enter}");

    const stopBtn = await screen.findByRole("button", { name: "Stop generating" });
    await user.click(stopBtn);

    await waitFor(() => {
      expect(abortObserved).toBe(true);
      expect(screen.getByText("Generation stopped")).toBeInTheDocument();
    });
  });
});
