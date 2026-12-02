import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@mui/material";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

function makeMessage(
  overrides: Partial<MessageOut> & Pick<MessageOut, "id" | "sequence" | "role" | "content">,
): MessageOut {
  return {
    conversation_id: "conv-1",
    thinking: null,
    rich_blocks: null,
    feedback: null,
    is_stopped: false,
    token_usage: null,
    created_at: "2026-12-02T10:00:00Z",
    ...overrides,
  };
}

function renderChat(route = "/chat/conv-1") {
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={buildLumenTheme("dark")}>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route path="/chat/:conversationId" element={<ChatPage />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

const SETTINGS: SettingsOut = {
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

describe("F2.3 Edge Cases: Rollback, Keyboard Shortcuts & Error Feedback", () => {
  const fetchMock = vi.fn<typeof fetch>();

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

  it("rolls back optimistic truncation on pre-stream 500 during Edit & Resend and retries cleanly", async () => {
    const user = userEvent.setup();
    let messages: MessageOut[] = [
      makeMessage({ id: "u1", sequence: 1, role: "user", content: "First question" }),
      makeMessage({ id: "a1", sequence: 2, role: "assistant", content: "First answer" }),
      makeMessage({ id: "u2", sequence: 3, role: "user", content: "Second question" }),
      makeMessage({ id: "a2", sequence: 4, role: "assistant", content: "Second answer" }),
    ];
    let attempt = 0;

    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url === "/api/v1/settings" && method === "GET") {
        return new Response(JSON.stringify(SETTINGS), { status: 200 });
      }
      if (url.startsWith("/api/v1/conversations?") && method === "GET") {
        return new Response(JSON.stringify({ items: [], total: 0, limit: 20, offset: 0 }), { status: 200 });
      }
      if (url === "/api/v1/conversations/conv-1" && method === "GET") {
        return new Response(
          JSON.stringify({
            id: "conv-1",
            user_id: "user-1",
            title: "Rollback Thread",
            model: "gemma4:e2b",
            is_pinned: false,
            created_at: "2026-12-02T10:00:00Z",
            updated_at: "2026-12-02T10:00:00Z",
          }),
          { status: 200 },
        );
      }
      if (url.startsWith("/api/v1/conversations/conv-1/messages?") && method === "GET") {
        return new Response(
          JSON.stringify({ items: messages, total: messages.length, limit: 100, offset: 0 }),
          { status: 200 },
        );
      }
      if (url === "/api/v1/conversations/conv-1/messages/stream" && method === "POST") {
        attempt += 1;
        if (attempt === 1) {
          return new Response(JSON.stringify({ detail: "Backend overloaded" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
        messages = [
          makeMessage({ id: "u1-new", sequence: 1, role: "user", content: "Retried edit" }),
          makeMessage({ id: "a1-new", sequence: 2, role: "assistant", content: "Retried answer" }),
        ];
        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          start(ctrl) {
            ctrl.enqueue(
              encoder.encode(
                [
                  'event: meta\ndata: {"conversation_id":"conv-1","conversation_title":"Rollback Thread","user_message_id":"u1-new","assistant_message_id":"a1-new","model":"gemma4:e2b"}\n\n',
                  'event: token\ndata: {"delta":"Retried answer"}\n\n',
                  'event: done\ndata: {"message_id":"a1-new","is_stopped":false,"usage":null}\n\n',
                ].join(""),
              ),
            );
            ctrl.close();
          },
        });
        return new Response(stream, { status: 200, headers: { "Content-Type": "text/event-stream" } });
      }
      return new Response("Not Found", { status: 404 });
    });

    renderChat();
    await screen.findByText("Second answer");

    await user.click(screen.getAllByRole("button", { name: "Edit and resend" })[0]!);
    const editor = screen.getByLabelText("Edit message");
    await user.clear(editor);
    await user.type(editor, "Retried edit{Enter}");

    expect(await screen.findByText("Backend overloaded")).toBeInTheDocument();
    // Pre-stream failure rolled back the optimistic truncation
    expect(screen.getByText("Second answer")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByText("Retried answer")).toBeInTheDocument());
    expect(screen.queryByText("Second answer")).not.toBeInTheDocument();
  });

  it("handles Escape to cancel edit, feedback rollback on error, and clipboard failure Snackbar", async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("Denied")) },
      configurable: true,
    });

    const messages: MessageOut[] = [
      makeMessage({ id: "u1", sequence: 1, role: "user", content: "Hello" }),
      makeMessage({ id: "a1", sequence: 2, role: "assistant", content: "World" }),
    ];

    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      if (url === "/api/v1/settings" && method === "GET") {
        return new Response(JSON.stringify(SETTINGS), { status: 200 });
      }
      if (url.startsWith("/api/v1/conversations?") && method === "GET") {
        return new Response(JSON.stringify({ items: [], total: 0, limit: 20, offset: 0 }), { status: 200 });
      }
      if (url === "/api/v1/conversations/conv-1" && method === "GET") {
        return new Response(
          JSON.stringify({
            id: "conv-1",
            user_id: "user-1",
            title: "Edge Thread",
            model: "gemma4:e2b",
            is_pinned: false,
            created_at: "2026-12-02T10:00:00Z",
            updated_at: "2026-12-02T10:00:00Z",
          }),
          { status: 200 },
        );
      }
      if (url.startsWith("/api/v1/conversations/conv-1/messages?") && method === "GET") {
        return new Response(
          JSON.stringify({ items: messages, total: messages.length, limit: 100, offset: 0 }),
          { status: 200 },
        );
      }
      if (url.endsWith("/feedback") && method === "PATCH") {
        return new Response(JSON.stringify({ detail: "Feedback save failed" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    renderChat();
    const copyBtn = await screen.findByRole("button", { name: "Copy message" });
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(useUiStore.getState().snackbar).toEqual({
      open: true,
      message: "Unable to copy message",
      severity: "error",
    });

    await user.click(screen.getByRole("button", { name: "Edit and resend" }));
    const editor = screen.getByLabelText("Edit message");
    await user.keyboard("{Escape}");
    expect(editor).not.toBeInTheDocument();

    const upBtn = screen.getByRole("button", { name: "Thumbs up" });
    await user.click(upBtn);
    await waitFor(() => {
      expect(upBtn).toHaveAttribute("aria-pressed", "false");
      expect(useUiStore.getState().snackbar).toEqual({
        open: true,
        message: "Feedback save failed",
        severity: "error",
      });
    });
  });
});
