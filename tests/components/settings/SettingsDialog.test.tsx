import { ThemeProvider } from "@mui/material";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../../../src/api/queryClient";
import { SettingsDialog } from "../../../src/components/settings/SettingsDialog";
import { useAuthStore } from "../../../src/stores/authStore";
import { useUiStore } from "../../../src/stores/uiStore";
import { buildLumenTheme } from "../../../src/theme/palette";

function renderSettingsDialog() {
  const theme = buildLumenTheme("dark");
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <SettingsDialog />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("SettingsDialog", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    window.localStorage.clear();
    useAuthStore.getState().setToken("jwt-token");
    useUiStore.getState().setWorkspaceThemeMode("dark");
    useUiStore.getState().closeSnackbar();
    useUiStore.getState().setSettingsOpen(true);
    queryClient.clear();
  });

  afterEach(() => {
    useUiStore.getState().setSettingsOpen(false);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders Mock LLM badge, model sizes/unavailable chip, clears system_prompt to null, and saves", async () => {
    const user = userEvent.setup();
    let capturedPatchBody: Record<string, unknown> | null = null;

    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/v1/settings") && method === "GET") {
        return new Response(
          JSON.stringify({
            id: "set-1",
            user_id: "user-1",
            theme_mode: "dark",
            default_model: "gemma4:e2b",
            system_prompt: "Be concise.",
            temperature: 0.7,
            stream_responses: true,
            enable_thinking: false,
            updated_at: "2026-12-01T00:00:00Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.endsWith("/api/v1/models") && method === "GET") {
        return new Response(
          JSON.stringify({
            provider: "mock",
            default_model: "gemma4:e2b",
            models: [
              {
                name: "gemma4:e2b",
                size_bytes: Math.round(4.6 * 1024 ** 3),
                available: true,
              },
              {
                name: "llama3.2:latest",
                size_bytes: Math.round(2.0 * 1024 ** 3),
                available: false,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.endsWith("/api/v1/settings") && method === "PATCH") {
        capturedPatchBody = JSON.parse(String(init?.body ?? "{}")) as Record<
          string,
          unknown
        >;
        return new Response(
          JSON.stringify({
            id: "set-1",
            user_id: "user-1",
            theme_mode: "light",
            default_model: "gemma4:e2b",
            system_prompt: null,
            temperature: 0.7,
            stream_responses: true,
            enable_thinking: false,
            updated_at: "2026-12-02T00:00:00Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderSettingsDialog();

    await waitFor(() => {
      expect(screen.getByText("Mock LLM")).toBeInTheDocument();
    });

    expect(screen.getByText("0.7")).toBeInTheDocument();
    const promptInput = screen.getByLabelText(/system prompt/i) as HTMLTextAreaElement;
    expect(promptInput.value).toBe("Be concise.");

    // Open model dropdown and inspect size GB & Unavailable chip
    await user.click(screen.getByRole("combobox", { name: /default model/i }));
    const listbox = await screen.findByRole("listbox");
    expect(within(listbox).getByText("4.6 GB")).toBeInTheDocument();
    expect(within(listbox).getByText("2.0 GB")).toBeInTheDocument();
    expect(within(listbox).getByText("Unavailable")).toBeInTheDocument();
    await user.click(within(listbox).getByText("gemma4:e2b"));

    // Toggle theme mode to Light and clear system prompt
    await user.click(screen.getByRole("button", { name: /light theme/i }));
    await user.clear(promptInput);
    expect(screen.getByText("0 / 4000")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(capturedPatchBody).toEqual({
        theme_mode: "light",
        system_prompt: null,
      });
    });

    expect(useUiStore.getState().settingsOpen).toBe(false);
    expect(useUiStore.getState().workspaceThemeMode).toBe("light");
    expect(useUiStore.getState().snackbar).toMatchObject({
      open: true,
      message: "Settings saved",
      severity: "success",
    });
  });

  it("displays an inline error Alert if PATCH /api/v1/settings fails", async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/v1/settings") && method === "GET") {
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
            updated_at: "2026-12-01T00:00:00Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.endsWith("/api/v1/models") && method === "GET") {
        return new Response(
          JSON.stringify({
            provider: "ollama",
            default_model: "gemma4:e2b",
            models: [{ name: "gemma4:e2b", size_bytes: null, available: true }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.endsWith("/api/v1/settings") && method === "PATCH") {
        return new Response(
          JSON.stringify({
            detail: "Invalid model specified",
            code: "validation_error",
            request_id: "req-422",
          }),
          { status: 422, headers: { "Content-Type": "application/json" } },
        );
      }

      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    renderSettingsDialog();

    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: /default model/i })).toHaveTextContent(
        "gemma4:e2b",
      );
      expect(screen.getByRole("button", { name: /^save$/i })).toBeEnabled();
    });

    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Invalid model specified");
    });
    expect(useUiStore.getState().settingsOpen).toBe(true);
  });
});
