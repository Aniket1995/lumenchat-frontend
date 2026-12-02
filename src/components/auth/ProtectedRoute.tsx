/**
 * Authentication hydration gate for protected workspace routes (`/chat`, `/chat/:id`).
 *
 * Ensures a JWT token exists, hydrates `["me"]` and `["settings"]` before rendering
 * any workspace UI, and syncs `workspaceThemeMode` with persisted user settings.
 */

import { useEffect, useState, type ReactNode } from "react";
import { Navigate, Outlet, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import LogoutIcon from "@mui/icons-material/Logout";
import RefreshIcon from "@mui/icons-material/Refresh";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Stack,
  Typography,
} from "@mui/material";
import { fetchCurrentUser, logoutUser } from "../../api/auth";
import { fetchSettings } from "../../api/settings";
import { useAuthStore } from "../../stores/authStore";
import { useUiStore } from "../../stores/uiStore";
import { extractErrorMessage } from "../../utils/authFormHelpers";
import { LumenBrandMark } from "../common/LumenBrandMark";

/** Props accepted by `ProtectedRoute`. */
export interface ProtectedRouteProps {
  children?: ReactNode;
}

/**
 * Route guard that prevents unauthenticated or unhydrated workspace flashes,
 * synchronizes workspace theme mode, and handles non-401 hydration errors cleanly.
 */
export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const navigate = useNavigate();
  const token = useAuthStore((state) => state.token);
  const setWorkspaceThemeMode = useUiStore((state) => state.setWorkspaceThemeMode);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const isAuthenticated = Boolean(token);

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: fetchCurrentUser,
    enabled: isAuthenticated,
  });

  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: fetchSettings,
    enabled: isAuthenticated,
  });

  useEffect(() => {
    // WHY: Sync the authenticated ThemeProvider mode from persisted `user_settings`
    // while leaving `authThemeMode` untouched for `/login` and `/register`.
    if (settingsQuery.data?.theme_mode) {
      setWorkspaceThemeMode(settingsQuery.data.theme_mode);
    }
  }, [settingsQuery.data?.theme_mode, setWorkspaceThemeMode]);

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  if (meQuery.isLoading || settingsQuery.isLoading) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 2,
          bgcolor: "background.default",
          px: 2,
        }}
      >
        <LumenBrandMark size={44} iconSize="medium" />
        <CircularProgress color="primary" size={32} aria-label="Loading workspace" />
        <Typography variant="body2" color="text.secondary">
          Loading your LumenChat workspace...
        </Typography>
      </Box>
    );
  }

  if (meQuery.isError || settingsQuery.isError) {
    const errorMessage = extractErrorMessage(
      meQuery.error ?? settingsQuery.error,
      "Unable to load your LumenChat workspace.",
    );

    const handleRetry = () => {
      if (meQuery.isError) {
        void meQuery.refetch();
      }
      if (settingsQuery.isError) {
        void settingsQuery.refetch();
      }
    };

    const handleLogout = async () => {
      setIsLoggingOut(true);
      await logoutUser(() => navigate("/login", { replace: true }));
      setIsLoggingOut(false);
    };

    return (
      <Box
        sx={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: "background.default",
          px: 2,
        }}
      >
        <Card sx={{ width: "100%", maxWidth: 440, bgcolor: "background.paper" }}>
          <CardContent sx={{ p: 3.5 }}>
            <Stack spacing={2.5}>
              <Stack direction="row" alignItems="center" spacing={1.25}>
                <LumenBrandMark size={34} />
                <Typography variant="h6">Workspace Unavailable</Typography>
              </Stack>

              <Alert severity="error" role="alert">
                {errorMessage}
              </Alert>

              <Stack direction="row" spacing={1.5} justifyContent="flex-end">
                <Button
                  variant="outlined"
                  color="inherit"
                  startIcon={<LogoutIcon />}
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                >
                  {isLoggingOut ? "Signing out..." : "Logout"}
                </Button>
                <Button
                  variant="contained"
                  color="primary"
                  startIcon={<RefreshIcon />}
                  onClick={handleRetry}
                  disabled={isLoggingOut}
                >
                  Retry
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      </Box>
    );
  }

  return <>{children ?? <Outlet />}</>;
}
