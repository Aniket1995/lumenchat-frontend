import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { ThemeProvider } from "@mui/material";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../../../src/api/queryClient";
import { Sidebar } from "../../../src/components/layout/Sidebar";
import { useAuthStore } from "../../../src/stores/authStore";
import { useUiStore } from "../../../src/stores/uiStore";
import { buildLumenTheme } from "../../../src/theme/palette";
import type { ConversationOut } from "../../../src/types/chat";

function LocationEcho() {
  const location = useLocation();
  return <span data-testid="current-path">{location.pathname}</span>;
}

function renderSidebar(initialRoute = "/chat/conv-1") {
  const theme = buildLumenTheme("dark");
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <MemoryRouter initialEntries={[initialRoute]}>
          <LocationEcho />
          <Routes>
            <Route path="/chat" element={<Sidebar />} />
            <Route path="/chat/:conversationId" element={<Sidebar />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("Sidebar", () => {
  const fetchMock = vi.fn<typeof fetch>();
  const nowIso = new Date().toISOString();
  const olderIso = new Date(Date.now() - 10 * 86_400_000).toISOString();

  const sampleConversations: ConversationOut[] = [
    {
      id: "conv-1",
      user_id: "user-1",
      title: "Platform Architecture Demo",
      model: "gemma4:e2b",
      is_pinned: true,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: "conv-2",
      user_id: "user-1",
      title: "Today Debugging Session",
      model: "gemma4:e2b",
      is_pinned: false,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: "conv-3",
      user_id: "user-1",
      title: "Legacy Migration Notes",
      model: "gemma4:e2b",
      is_pinned: false,
      created_at: olderIso,
      updated_at: olderIso,
    },
  ];

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    window.localStorage.clear();
    useAuthStore.getState().setToken("jwt-token");
    useUiStore.getState().closeSnackbar();
    queryClient.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders date-grouped conversations, supports debounced search, date filters, and empty search reset", async () => {
    const user = userEvent.setup();
    const requestedUrls: string[] = [];

    fetchMock.mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      requestedUrls.push(url);

      if (url.includes("q=nonexistent")) {
        return new Response(
          JSON.stringify({ items: [], total: 0, limit: 20, offset: 0 }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.includes("q=Platform")) {
        return new Response(
          JSON.stringify({
            items: [sampleConversations[0]],
            total: 1,
            limit: 20,
            offset: 0,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({
          items: sampleConversations,
          total: sampleConversations.length,
          limit: 20,
          offset: 0,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    renderSidebar();

    await waitFor(() => {
      expect(screen.getByText("Platform Architecture Demo")).toBeInTheDocument();
    });

    expect(screen.getByText("Pinned")).toBeInTheDocument();
    expect(screen.getByText("Today")).toBeInTheDocument();
    expect(screen.getByText("Older")).toBeInTheDocument();

    // Expand collapsible date filters
    await user.click(screen.getByRole("button", { name: /toggle date filters/i }));
    expect(screen.getByLabelText(/from date/i)).toBeVisible();
    expect(screen.getByLabelText(/to date/i)).toBeVisible();

    // Debounced keyword search -> empty result -> Clear filters
    const searchInput = screen.getByLabelText(/search chats/i);
    await user.type(searchInput, "nonexistent");

    await waitFor(
      () => {
        expect(screen.getByText("No matching conversations")).toBeInTheDocument();
      },
      { timeout: 1500 },
    );

    expect(requestedUrls.some((url) => url.includes("q=nonexistent"))).toBe(true);

    const clearButtons = screen.getAllByRole("button", { name: /clear filters/i });
    await user.click(clearButtons[clearButtons.length - 1]!);

    await waitFor(
      () => {
        expect(screen.getByText("Today Debugging Session")).toBeInTheDocument();
      },
      { timeout: 1500 },
    );
  });

  it("executes Pin, Rename, Export .md, and Delete actions cleanly", async () => {
    const user = userEvent.setup();
    let conversations = [...sampleConversations];

    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    const createObjectUrlMock = vi.fn().mockReturnValue("blob:mock-export-url");
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      value: createObjectUrlMock,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: revokeObjectUrlMock,
      configurable: true,
      writable: true,
    });
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url.startsWith("/api/v1/conversations?") && method === "GET") {
        return new Response(
          JSON.stringify({
            items: conversations,
            total: conversations.length,
            limit: 20,
            offset: 0,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url === "/api/v1/conversations/conv-2" && method === "PATCH") {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          is_pinned?: boolean;
          title?: string;
        };
        conversations = conversations.map((c) =>
          c.id === "conv-2"
            ? {
                ...c,
                ...(body.is_pinned !== undefined ? { is_pinned: body.is_pinned } : {}),
                ...(body.title !== undefined ? { title: body.title } : {}),
              }
            : c,
        );
        const updated = conversations.find((c) => c.id === "conv-2");
        return new Response(JSON.stringify(updated), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url === "/api/v1/conversations/conv-1/export?format=md" && method === "GET") {
        return new Response("# Exported Chat", {
          status: 200,
          headers: {
            "Content-Type": "text/markdown",
            "Content-Disposition": 'attachment; filename="platform-demo.md"',
          },
        });
      }

      if (url === "/api/v1/conversations/conv-1" && method === "DELETE") {
        conversations = conversations.filter((c) => c.id !== "conv-1");
        return new Response(null, { status: 204 });
      }

      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderSidebar("/chat/conv-1");

    await waitFor(() => {
      expect(screen.getByText("Today Debugging Session")).toBeInTheDocument();
    });

    // Pin conv-2
    await user.click(
      screen.getByRole("button", { name: "Actions for Today Debugging Session" }),
    );
    await user.click(screen.getByRole("menuitem", { name: /^pin$/i }));

    await waitFor(() => {
      expect(conversations.find((c) => c.id === "conv-2")?.is_pinned).toBe(true);
    });

    // Rename conv-2
    await user.click(
      screen.getByRole("button", { name: "Actions for Today Debugging Session" }),
    );
    await user.click(screen.getByRole("menuitem", { name: /rename/i }));
    const titleInput = screen.getByLabelText(/conversation title/i);
    await user.clear(titleInput);
    await user.type(titleInput, "Renamed Debugging Thread");
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(screen.getByText("Renamed Debugging Thread")).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // Export .md for conv-1
    await user.click(
      screen.getByRole("button", { name: "Actions for Platform Architecture Demo" }),
    );
    await user.click(screen.getByRole("menuitem", { name: /export \.md/i }));

    await waitFor(() => {
      expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectUrlMock).toHaveBeenCalledWith("blob:mock-export-url");
    });

    Object.defineProperty(URL, "createObjectURL", {
      value: originalCreateObjectUrl,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: originalRevokeObjectUrl,
      configurable: true,
      writable: true,
    });

    // Delete active conv-1 -> confirms dialog and removes item
    await user.click(
      screen.getByRole("button", { name: "Actions for Platform Architecture Demo" }),
    );
    await user.click(screen.getByRole("menuitem", { name: /^delete$/i }));
    await user.click(screen.getByRole("button", { name: /^delete$/i }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.queryByText("Platform Architecture Demo")).not.toBeInTheDocument();
      expect(screen.getByTestId("current-path")).toHaveTextContent(/^\/chat$/);
    });
  });
});
