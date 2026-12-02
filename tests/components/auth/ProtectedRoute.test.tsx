import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@mui/material";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../../../src/api/queryClient";
import { ProtectedRoute } from "../../../src/components/auth/ProtectedRoute";
import { useAuthStore } from "../../../src/stores/authStore";
import { useUiStore } from "../../../src/stores/uiStore";
import { buildLumenTheme } from "../../../src/theme/palette";

function renderProtectedTree() {
  const theme = buildLumenTheme("dark");
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <MemoryRouter initialEntries={["/chat"]}>
          <Routes>
            <Route path="/login" element={<div>Login Screen</div>} />
            <Route element={<ProtectedRoute />}>
              <Route path="/chat" element={<div>Protected Workspace</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("ProtectedRoute", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    window.localStorage.clear();
    useAuthStore.getState().clearToken();
    useUiStore.getState().setWorkspaceThemeMode(null);
    queryClient.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("redirects immediately to /login when no token is present", () => {
    renderProtectedTree();

    expect(screen.getByText("Login Screen")).toBeInTheDocument();
    expect(screen.queryByText("Protected Workspace")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("renders hydration spinner while loading and syncs workspaceThemeMode on success", async () => {
    useAuthStore.getState().setToken("valid-jwt");

    let resolveMe!: (res: Response) => void;
    let resolveSettings!: (res: Response) => void;
    const mePromise = new Promise<Response>((resolve) => {
      resolveMe = resolve;
    });
    const settingsPromise = new Promise<Response>((resolve) => {
      resolveSettings = resolve;
    });

    fetchMock.mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/v1/auth/me")) {
        return mePromise;
      }
      if (url.endsWith("/api/v1/settings")) {
        return settingsPromise;
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    renderProtectedTree();

    expect(screen.getByText("Loading your LumenChat workspace...")).toBeInTheDocument();
    expect(screen.queryByText("Protected Workspace")).not.toBeInTheDocument();

    resolveMe(
      new Response(
        JSON.stringify({
          id: "user-1",
          email: "demo@example.com",
          username: "Demo User",
          created_at: "2026-12-01T00:00:00Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    resolveSettings(
      new Response(
        JSON.stringify({
          id: "settings-1",
          user_id: "user-1",
          theme_mode: "light",
          default_model: "gemma4:e2b",
          system_prompt: null,
          temperature: 0.7,
          stream_responses: true,
          enable_thinking: false,
          updated_at: "2026-12-01T00:00:00Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await waitFor(() => {
      expect(screen.getByText("Protected Workspace")).toBeInTheDocument();
    });
    expect(useUiStore.getState().workspaceThemeMode).toBe("light");
  });

  it("shows Retry and Logout buttons on non-401 error and retries cleanly", async () => {
    const user = userEvent.setup();
    useAuthStore.getState().setToken("valid-jwt");

    let meAttempts = 0;
    fetchMock.mockImplementation((input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/v1/auth/me")) {
        meAttempts += 1;
        if (meAttempts <= 2) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                detail: "Temporary backend error",
                code: "server_error",
                request_id: "req-500",
              }),
              { status: 500, headers: { "Content-Type": "application/json" } },
            ),
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: "user-1",
              email: "demo@example.com",
              username: "Demo User",
              created_at: "2026-12-01T00:00:00Z",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      if (url.endsWith("/api/v1/settings")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: "settings-1",
              user_id: "user-1",
              theme_mode: "dark",
              default_model: "gemma4:e2b",
              system_prompt: null,
              temperature: 0.7,
              stream_responses: true,
              enable_thinking: false,
              updated_at: "2026-12-01T00:00:00Z",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    renderProtectedTree();

    await waitFor(
      () => {
        expect(screen.getByRole("alert")).toHaveTextContent("Temporary backend error");
      },
      { timeout: 3000 },
    );

    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /logout/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText("Protected Workspace")).toBeInTheDocument();
    });
  });
});
