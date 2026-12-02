/**
 * Root LumenChat application wiring QueryClient, MUI Charcoal ThemeProvider,
 * global Snackbar/rate-limit notices, and React Router v6 routes.
 */

import { useEffect, useMemo } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Alert, Box, CssBaseline, Snackbar, ThemeProvider } from "@mui/material";
import { registerUnauthorizedNavigator } from "./api/client";
import { queryClient } from "./api/queryClient";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { ChatPage } from "./pages/ChatPage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { useAuthStore } from "./stores/authStore";
import { useUiStore } from "./stores/uiStore";
import { buildLumenTheme } from "./theme/palette";

function RouterUnauthorizedBridge() {
  const navigate = useNavigate();

  useEffect(() => {
    registerUnauthorizedNavigator(() => navigate("/login", { replace: true }));
    return () => {
      registerUnauthorizedNavigator(null);
    };
  }, [navigate]);

  return null;
}

function GlobalFeedbackOverlays() {
  const snackbar = useUiStore((state) => state.snackbar);
  const closeSnackbar = useUiStore((state) => state.closeSnackbar);
  const rateLimitNotice = useUiStore((state) => state.rateLimitNotice);
  const clearRateLimitNotice = useUiStore((state) => state.clearRateLimitNotice);

  return (
    <>
      {rateLimitNotice && (
        <Box
          sx={{
            position: "fixed",
            top: 12,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: (theme) => theme.zIndex.snackbar + 1,
            width: "calc(100% - 32px)",
            maxWidth: 520,
          }}
        >
          <Alert severity="warning" onClose={clearRateLimitNotice} variant="filled">
            {rateLimitNotice.detail} (Retry in {rateLimitNotice.retryAfterSec}s)
          </Alert>
        </Box>
      )}

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4500}
        onClose={closeSnackbar}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          onClose={closeSnackbar}
          severity={snackbar.severity}
          variant="filled"
          sx={{ width: "100%" }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </>
  );
}

/**
 * Top-level LumenChat React application component.
 */
export function App() {
  const token = useAuthStore((state) => state.token);
  const authThemeMode = useUiStore((state) => state.authThemeMode);
  const workspaceThemeMode = useUiStore((state) => state.workspaceThemeMode);

  // WHY: Unauthenticated routes (`/login`, `/register`) render using `authThemeMode`
  // (defaulting to dark Charcoal), whereas authenticated workspace routes adopt
  // `workspaceThemeMode` once `ProtectedRoute` hydrates `settings.theme_mode`.
  const effectiveThemeMode = token ? (workspaceThemeMode ?? authThemeMode) : authThemeMode;
  const theme = useMemo(() => buildLumenTheme(effectiveThemeMode), [effectiveThemeMode]);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <BrowserRouter>
          <RouterUnauthorizedBridge />
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/chat/:conversationId" element={<ChatPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/chat" replace />} />
          </Routes>
          <GlobalFeedbackOverlays />
        </BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
