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
import type { MessageOut, PaginatedMessages } from "../../../src/types/chat";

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

function makeSseResponse(frames: string): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(ctrl) {
      ctrl.enqueue(encoder.encode(frames));
      ctrl.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

function renderChat(route = "/chat/conv-1") {
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={buildLumenTheme("dark")}>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/chat/:conversationId" element={<ChatPage />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

const BASE_SETTINGS: SettingsOut = {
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

describe("F2.3 Interactive Message Actions", () => {
  const fetchMock = vi.fn<typeof fetch>();

  function seedBackendState(options?: {
    streamResponses?: boolean;
    initialMessages?: MessageOut[];
    onPost?: (url: string, body: unknown, method: string) => Promise<Response> | Response;
  }) {
    let settings: SettingsOut = { ...BASE_SETTINGS, stream_responses: options?.streamResponses ?? true };
    let messages: MessageOut[] = options?.initialMessages ?? [
      makeMessage({ id: "u1", sequence: 1, role: "user", content: "**User** `prompt` 1" }),
      makeMessage({ id: "a1", sequence: 2, role: "assistant", content: "**Bold** reply 1" }),
      makeMessage({ id: "u2", sequence: 3, role: "user", content: "Turn two prompt" }),
      makeMessage({ id: "a2", sequence: 4, role: "assistant", content: "Turn two reply" }),
    ];

    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      const parsedBody =
        typeof init?.body === "string" && init.body.length > 0 ? (JSON.parse(init.body) as unknown) : undefined;

      if (url === "/api/v1/settings" && method === "GET") {
        return new Response(JSON.stringify(settings), { status: 200 });
      }
      if (url.startsWith("/api/v1/conversations?") && method === "GET") {
        return new Response(JSON.stringify({ items: [], total: 0, limit: 20, offset: 0 }), { status: 200 });
      }
      if (url === "/api/v1/conversations/conv-1" && method === "GET") {
        return new Response(
          JSON.stringify({
            id: "conv-1",
            user_id: "user-1",
            title: "Actions Thread",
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
      if (options?.onPost && (method === "POST" || method === "PATCH")) {
        return options.onPost(url, parsedBody, method);
      }
      return new Response("Not Found", { status: 404 });
    });

    return {
      setMessages: (next: MessageOut[]) => {
        messages = next;
      },
      getMessages: () => messages,
      setSettings: (next: SettingsOut) => {
        settings = next;
      },
    };
  }

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    window.localStorage.clear();
    useAuthStore.getState().setToken("jwt-token");
    useUiStore.getState().closeSnackbar();
    useChatStreamStore.getState().resetAll();
    queryClient.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("copies raw Markdown on assistant and user messages and shows Snackbar", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });
    seedBackendState({
      initialMessages: [
        makeMessage({ id: "u1", sequence: 1, role: "user", content: "**User** `prompt` 1" }),
        makeMessage({ id: "a1", sequence: 2, role: "assistant", content: "## Heading\n- `code`" }),
      ],
    });

    renderChat();
    const copyAssistantBtn = await screen.findByRole("button", { name: "Copy message" });
    const copyUserBtn = screen.getByRole("button", { name: "Copy prompt" });

    await act(async () => {
      fireEvent.click(copyAssistantBtn);
      await Promise.resolve();
    });
    expect(writeTextMock).toHaveBeenCalledWith("## Heading\n- `code`");
    expect(useUiStore.getState().snackbar).toEqual({
      open: true,
      message: "Message copied",
      severity: "success",
    });

    await act(async () => {
      fireEvent.click(copyUserBtn);
      await Promise.resolve();
    });
    expect(writeTextMock).toHaveBeenCalledWith("**User** `prompt` 1");
  });

  it("regenerates assistant reply in SSE mode and truncates downstream turns", async () => {
    const user = userEvent.setup();
    let regenUrl = "";
    const state = seedBackendState({
      streamResponses: true,
      onPost: (url) => {
        regenUrl = url;
        state.setMessages([
          makeMessage({ id: "u1", sequence: 1, role: "user", content: "**User** `prompt` 1" }),
          makeMessage({ id: "a1-new", sequence: 2, role: "assistant", content: "Fresh SSE reply" }),
        ]);
        return makeSseResponse(
          [
            'event: meta\ndata: {"conversation_id":"conv-1","conversation_title":"Actions Thread","user_message_id":"u1","assistant_message_id":"a1-new","model":"gemma4:e2b"}\n\n',
            'event: token\ndata: {"delta":"Fresh SSE reply"}\n\n',
            'event: done\ndata: {"message_id":"a1-new","is_stopped":false,"usage":{"prompt_tokens":10,"eval_tokens":6,"ttft_ms":40,"tokens_per_sec":80,"cache_status":"miss"}}\n\n',
          ].join(""),
        );
      },
    });

    renderChat();
    await screen.findByText("Turn two reply");
    await user.click(screen.getAllByRole("button", { name: "Regenerate response" })[0]!);

    await waitFor(() => {
      expect(regenUrl).toBe("/api/v1/conversations/conv-1/messages/a1/regenerate/stream");
      expect(screen.getByText("Fresh SSE reply")).toBeInTheDocument();
    });
    expect(screen.queryByText("Turn two reply")).not.toBeInTheDocument();
    expect(screen.queryByText("Turn two prompt")).not.toBeInTheDocument();
  });

  it("regenerates assistant reply in Sync mode (stream_responses=false) with loading skeleton", async () => {
    const user = userEvent.setup();
    let resolveSync: ((res: Response) => void) | null = null;
    const state = seedBackendState({
      streamResponses: false,
      onPost: (url) => {
        if (url === "/api/v1/conversations/conv-1/messages/a1/regenerate") {
          return new Promise<Response>((resolve) => {
            resolveSync = resolve;
          });
        }
        return new Response("Not Found", { status: 404 });
      },
    });

    renderChat();
    await screen.findByText("Turn two reply");
    await user.click(screen.getAllByRole("button", { name: "Regenerate response" })[0]!);

    expect(await screen.findByTestId("sync-loading-bubble")).toBeInTheDocument();
    expect(screen.queryByText("Turn two reply")).not.toBeInTheDocument();

    const replacement = makeMessage({ id: "a1-sync", sequence: 2, role: "assistant", content: "Sync regenerated reply" });
    state.setMessages([state.getMessages()[0]!, replacement]);

    await act(async () => {
      resolveSync?.(
        new Response(
          JSON.stringify({
            conversation_title: "Actions Thread",
            user_message: state.getMessages()[0],
            assistant_message: replacement,
          }),
          { status: 200 },
        ),
      );
    });

    await waitFor(() => expect(screen.getByText("Sync regenerated reply")).toBeInTheDocument());
  });

  it("supports inline Edit & Resend with Cancel and Save & Resend truncation", async () => {
    const user = userEvent.setup();
    const postPayloads: Array<{ url: string; body: unknown }> = [];
    const state = seedBackendState({
      streamResponses: true,
      initialMessages: [
        makeMessage({ id: "u1", sequence: 1, role: "user", content: "Original prompt" }),
        makeMessage({ id: "a1", sequence: 2, role: "assistant", content: "Old reply 1" }),
        makeMessage({ id: "u2", sequence: 3, role: "user", content: "Turn two prompt" }),
        makeMessage({ id: "a2", sequence: 4, role: "assistant", content: "Turn two reply" }),
      ],
      onPost: (url, body) => {
        postPayloads.push({ url, body });
        state.setMessages([
          makeMessage({ id: "u1-new", sequence: 1, role: "user", content: "Edited prompt" }),
          makeMessage({ id: "a1-new", sequence: 2, role: "assistant", content: "Updated answer" }),
        ]);
        return makeSseResponse(
          [
            'event: meta\ndata: {"conversation_id":"conv-1","conversation_title":"Actions Thread","user_message_id":"u1-new","assistant_message_id":"a1-new","model":"gemma4:e2b"}\n\n',
            'event: token\ndata: {"delta":"Updated answer"}\n\n',
            'event: done\ndata: {"message_id":"a1-new","is_stopped":false,"usage":null}\n\n',
          ].join(""),
        );
      },
    });

    renderChat();
    await screen.findByText("Turn two reply");

    await user.click(screen.getAllByRole("button", { name: "Edit and resend" })[0]!);
    const editor = screen.getByLabelText("Edit message") as HTMLTextAreaElement;
    expect(editor.value).toBe("Original prompt");

    await user.clear(editor);
    await user.type(editor, "Discarded edit");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("Edit message")).not.toBeInTheDocument();
    expect(postPayloads).toHaveLength(0);

    await user.click(screen.getAllByRole("button", { name: "Edit and resend" })[0]!);
    const reopened = screen.getByLabelText("Edit message");
    await user.clear(reopened);
    await user.type(reopened, "Edited prompt");
    await user.click(screen.getByRole("button", { name: "Save & Resend" }));

    await waitFor(() => expect(screen.getByText("Updated answer")).toBeInTheDocument());
    expect(postPayloads).toEqual([
      {
        url: "/api/v1/conversations/conv-1/messages/stream",
        body: { content: "Edited prompt", model: "gemma4:e2b", edit_message_id: "u1" },
      },
    ]);
    expect(screen.queryByText("Turn two reply")).not.toBeInTheDocument();
  });

  it("toggles feedback up -> null -> down via PATCH and updates cache & aria-pressed", async () => {
    const user = userEvent.setup();
    const feedbackCalls: Array<unknown> = [];
    seedBackendState({
      initialMessages: [
        makeMessage({ id: "u1", sequence: 1, role: "user", content: "Prompt" }),
        makeMessage({ id: "a1", sequence: 2, role: "assistant", content: "Assistant answer" }),
      ],
      onPost: (url, body, method) => {
        if (url === "/api/v1/conversations/conv-1/messages/a1/feedback" && method === "PATCH") {
          feedbackCalls.push(body);
          const payload = body as { feedback: "up" | "down" | null };
          return new Response(
            JSON.stringify(
              makeMessage({
                id: "a1",
                sequence: 2,
                role: "assistant",
                content: "Assistant answer",
                feedback: payload.feedback,
              }),
            ),
            { status: 200 },
          );
        }
        return new Response("Not Found", { status: 404 });
      },
    });

    renderChat();
    const upBtn = await screen.findByRole("button", { name: "Thumbs up" });
    const downBtn = screen.getByRole("button", { name: "Thumbs down" });

    expect(upBtn).toHaveAttribute("aria-pressed", "false");
    await user.click(upBtn);
    await waitFor(() => expect(upBtn).toHaveAttribute("aria-pressed", "true"));

    await user.click(upBtn);
    await waitFor(() => expect(upBtn).toHaveAttribute("aria-pressed", "false"));

    await user.click(downBtn);
    await waitFor(() => expect(downBtn).toHaveAttribute("aria-pressed", "true"));

    expect(feedbackCalls).toEqual([{ feedback: "up" }, { feedback: null }, { feedback: "down" }]);
    const cached = queryClient.getQueryData<PaginatedMessages>(["messages", "conv-1"]);
    expect(cached?.items.find((m) => m.id === "a1")?.feedback).toBe("down");
  });

  it("disables Regenerate and Edit & Resend while streaming or pending sync", async () => {
    seedBackendState({
      initialMessages: [
        makeMessage({ id: "u1", sequence: 1, role: "user", content: "Prompt" }),
        makeMessage({ id: "a1", sequence: 2, role: "assistant", content: "Reply" }),
      ],
    });

    renderChat();
    expect(await screen.findByRole("button", { name: "Regenerate response" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Edit and resend" })).toBeEnabled();

    act(() => {
      useChatStreamStore.getState().beginStream("conv-1", "Next prompt");
    });
    expect(screen.getByRole("button", { name: "Regenerate response" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Edit and resend" })).toBeDisabled();

    act(() => {
      useChatStreamStore.getState().beginSyncTurn("conv-1", "Sync prompt");
    });
    expect(screen.getByRole("button", { name: "Regenerate response" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Edit and resend" })).toBeDisabled();
  });

  it("renders dismissible Alert with Retry on mid-stream SSE error and sync failure", async () => {
    const user = userEvent.setup();
    let sseAttempt = 0;
    const state = seedBackendState({
      streamResponses: true,
      initialMessages: [
        makeMessage({ id: "u1", sequence: 1, role: "user", content: "Prompt" }),
        makeMessage({ id: "a1", sequence: 2, role: "assistant", content: "Initial reply" }),
      ],
      onPost: (url) => {
        if (url.endsWith("/regenerate/stream")) {
          sseAttempt += 1;
          if (sseAttempt === 1) {
            return makeSseResponse(
              [
                'event: meta\ndata: {"conversation_id":"conv-1","conversation_title":"Actions Thread","user_message_id":"u1","assistant_message_id":"a1-err","model":"gemma4:e2b"}\n\n',
                'event: error\ndata: {"message":"Model stream interrupted","code":"stream_error"}\n\n',
              ].join(""),
            );
          }
          state.setMessages([
            makeMessage({ id: "u1", sequence: 1, role: "user", content: "Prompt" }),
            makeMessage({ id: "a1-recovered", sequence: 2, role: "assistant", content: "Recovered SSE reply" }),
          ]);
          return makeSseResponse(
            [
              'event: meta\ndata: {"conversation_id":"conv-1","conversation_title":"Actions Thread","user_message_id":"u1","assistant_message_id":"a1-recovered","model":"gemma4:e2b"}\n\n',
              'event: token\ndata: {"delta":"Recovered SSE reply"}\n\n',
              'event: done\ndata: {"message_id":"a1-recovered","is_stopped":false,"usage":null}\n\n',
            ].join(""),
          );
        }
        if (url === "/api/v1/conversations/conv-1/messages") {
          return new Response(JSON.stringify({ detail: "Sync upstream failure" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response("Not Found", { status: 404 });
      },
    });

    renderChat();
    await user.click(await screen.findByRole("button", { name: "Regenerate response" }));
    expect(await screen.findByText("Model stream interrupted")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByText("Recovered SSE reply")).toBeInTheDocument());
    expect(screen.queryByText("Model stream interrupted")).not.toBeInTheDocument();

    state.setSettings({ ...BASE_SETTINGS, stream_responses: false });
    await queryClient.invalidateQueries({ queryKey: ["settings"] });
    await waitFor(() => {
      expect(queryClient.getQueryData<SettingsOut>(["settings"])?.stream_responses).toBe(false);
    });

    await user.type(screen.getByLabelText("Message LumenChat"), "Sync failing prompt{Enter}");
    expect(await screen.findByText("Sync upstream failure")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("Sync upstream failure")).not.toBeInTheDocument();
  });
});
