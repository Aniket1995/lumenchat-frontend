import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@mui/material";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../../../src/api/queryClient";
import { LoginForm } from "../../../src/components/auth/LoginForm";
import { RegisterForm } from "../../../src/components/auth/RegisterForm";
import { useAuthStore } from "../../../src/stores/authStore";
import { buildLumenTheme } from "../../../src/theme/palette";

function renderWithProviders(initialEntry: "/login" | "/register") {
  const theme = buildLumenTheme("dark");
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/login" element={<LoginForm />} />
            <Route path="/register" element={<RegisterForm />} />
            <Route path="/chat" element={<div>Chat Workspace Mock</div>} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("LoginForm & RegisterForm", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    window.localStorage.clear();
    useAuthStore.getState().clearToken();
    queryClient.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("validates login email/password before sending network requests", async () => {
    const user = userEvent.setup();
    renderWithProviders("/login");

    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(screen.getByText("Email is required.")).toBeInTheDocument();
    expect(screen.getByText("Password is required.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/email address/i), "not-an-email");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fills demo account credentials and shows inline 401 error without redirecting", async () => {
    const user = userEvent.setup();
    renderWithProviders("/login");

    await user.click(screen.getByRole("button", { name: /fill demo account/i }));

    const emailInput = screen.getByLabelText(/email address/i) as HTMLInputElement;
    const passwordInput = screen.getByLabelText(/^password/i) as HTMLInputElement;
    expect(emailInput.value).toBe("demo@example.com");
    expect(passwordInput.value).toBe("DemoPass123!");

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          detail: "Invalid email or password",
          code: "invalid_credentials",
          request_id: "req-401",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );

    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Invalid email or password");
    });
    expect(screen.queryByText("Chat Workspace Mock")).not.toBeInTheDocument();
    expect(useAuthStore.getState().token).toBeNull();
  });

  it("navigates to /chat and stores token on successful login", async () => {
    const user = userEvent.setup();
    renderWithProviders("/login");

    await user.click(screen.getByRole("button", { name: /fill demo account/i }));

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          access_token: "fresh-jwt",
          token_type: "bearer",
          user: {
            id: "user-1",
            email: "demo@example.com",
            username: "Demo User",
            created_at: "2026-12-01T00:00:00Z",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText("Chat Workspace Mock")).toBeInTheDocument();
    });
    expect(useAuthStore.getState().token).toBe("fresh-jwt");
  });

  it("validates register password mismatch and renders 409 duplicate email error", async () => {
    const user = userEvent.setup();
    renderWithProviders("/register");

    await user.type(screen.getByLabelText(/username/i), "Alice");
    await user.type(screen.getByLabelText(/email address/i), "alice@example.com");
    await user.type(screen.getByLabelText(/^password/i), "StrongPass123!");
    await user.type(screen.getByLabelText(/^confirm password/i), "DifferentPass123!");

    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText(/^confirm password/i));
    await user.type(screen.getByLabelText(/^confirm password/i), "StrongPass123!");

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          detail: "An account with this email already exists",
          code: "email_conflict",
          request_id: "req-409",
        }),
        { status: 409, headers: { "Content-Type": "application/json" } },
      ),
    );

    await user.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "An account with this email already exists",
      );
    });
    expect(screen.queryByText("Chat Workspace Mock")).not.toBeInTheDocument();
  });
});
