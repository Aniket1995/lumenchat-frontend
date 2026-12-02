/**
 * Responsive workspace top bar with sidebar toggle, conversation title/model badge,
 * optimistic theme toggle, settings trigger, and user logout menu.
 */

import { useState, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import AccountCircleIcon from "@mui/icons-material/AccountCircle";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import LightModeIcon from "@mui/icons-material/LightMode";
import LogoutIcon from "@mui/icons-material/Logout";
import MenuIcon from "@mui/icons-material/Menu";
import MenuOpenIcon from "@mui/icons-material/MenuOpen";
import SettingsIcon from "@mui/icons-material/Settings";
import {
  Box,
  Chip,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { logoutUser } from "../../api/auth";
import { updateSettings } from "../../api/settings";
import { useUiStore } from "../../stores/uiStore";
import type { SettingsOut, ThemeMode, UserOut } from "../../types/api";
import { extractErrorMessage } from "../../utils/authFormHelpers";

/** Props accepted by `TopBar`. */
export interface TopBarProps {
  title: string;
  modelName?: string;
}

/**
 * Top navigation header bar rendered above the active chat thread.
 */
export function TopBar({ title, modelName }: TopBarProps) {
  const theme = useTheme();
  const mdUp = useMediaQuery(theme.breakpoints.up("md"));
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const desktopSidebarOpen = useUiStore((state) => state.desktopSidebarOpen);
  const setDesktopSidebarOpen = useUiStore((state) => state.setDesktopSidebarOpen);
  const mobileSidebarOpen = useUiStore((state) => state.mobileSidebarOpen);
  const setMobileSidebarOpen = useUiStore((state) => state.setMobileSidebarOpen);
  const setSettingsOpen = useUiStore((state) => state.setSettingsOpen);
  const workspaceThemeMode = useUiStore((state) => state.workspaceThemeMode);
  const setWorkspaceThemeMode = useUiStore((state) => state.setWorkspaceThemeMode);
  const showSnackbar = useUiStore((state) => state.showSnackbar);

  const [accountAnchor, setAccountAnchor] = useState<HTMLElement | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const me = queryClient.getQueryData<UserOut>(["me"]);
  const settings = queryClient.getQueryData<SettingsOut>(["settings"]);
  const effectiveMode: ThemeMode = workspaceThemeMode ?? settings?.theme_mode ?? "dark";
  const isDark = effectiveMode === "dark";

  const themeMutation = useMutation({
    mutationFn: (nextMode: ThemeMode) => updateSettings({ theme_mode: nextMode }),
    onMutate: (nextMode) => {
      const previousSettings = queryClient.getQueryData<SettingsOut>(["settings"]);
      const previousMode = workspaceThemeMode ?? previousSettings?.theme_mode ?? "dark";

      // WHY: Optimistically update both the Zustand theme store and the TanStack
      // Query settings cache so the UI responds instantaneously and rolls back cleanly on error.
      setWorkspaceThemeMode(nextMode);
      if (previousSettings) {
        queryClient.setQueryData<SettingsOut>(["settings"], {
          ...previousSettings,
          theme_mode: nextMode,
        });
      }

      return { previousMode, previousSettings };
    },
    onError: (error, _nextMode, context) => {
      if (context) {
        setWorkspaceThemeMode(context.previousMode);
        if (context.previousSettings) {
          queryClient.setQueryData(["settings"], context.previousSettings);
        }
      }
      showSnackbar(
        extractErrorMessage(error, "Unable to save theme preference."),
        "error",
      );
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(["settings"], updated);
      setWorkspaceThemeMode(updated.theme_mode);
    },
  });

  const handleToggleSidebar = () => {
    if (mdUp) {
      setDesktopSidebarOpen(!desktopSidebarOpen);
    } else {
      setMobileSidebarOpen(!mobileSidebarOpen);
    }
  };

  const handleToggleTheme = () => {
    const nextMode: ThemeMode = isDark ? "light" : "dark";
    themeMutation.mutate(nextMode);
  };

  const handleOpenAccountMenu = (event: MouseEvent<HTMLButtonElement>) => {
    setAccountAnchor(event.currentTarget);
  };

  const handleLogout = async () => {
    setAccountAnchor(null);
    setIsLoggingOut(true);
    await logoutUser(() => navigate("/login", { replace: true }));
    setIsLoggingOut(false);
  };

  const showBrandInTopBar = !mdUp || !desktopSidebarOpen;

  return (
    <Box
      component="header"
      sx={{
        height: 56,
        px: { xs: 1.25, sm: 2 },
        borderBottom: 1,
        borderColor: "divider",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 1.5,
        bgcolor: "background.default",
        flexShrink: 0,
      }}
    >
      <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0, flex: 1 }}>
        <Tooltip title={mdUp ? "Toggle sidebar" : "Open menu"}>
          <IconButton
            size="small"
            aria-label={mdUp ? "Toggle sidebar" : "Open navigation drawer"}
            onClick={handleToggleSidebar}
          >
            {mdUp && desktopSidebarOpen ? (
              <MenuOpenIcon fontSize="small" />
            ) : (
              <MenuIcon fontSize="small" />
            )}
          </IconButton>
        </Tooltip>

        {showBrandInTopBar && (
          <Typography
            variant="subtitle2"
            fontWeight={700}
            sx={{ flexShrink: 0, display: { xs: "none", sm: "inline" } }}
          >
            LumenChat
          </Typography>
        )}

        <Typography variant="subtitle2" fontWeight={600} noWrap sx={{ minWidth: 0 }}>
          {title}
        </Typography>

        {modelName && (
          <Chip
            label={modelName}
            size="small"
            variant="outlined"
            sx={{
              height: 22,
              fontSize: "0.72rem",
              display: { xs: "none", sm: "inline-flex" },
            }}
          />
        )}
      </Stack>

      <Stack direction="row" alignItems="center" spacing={0.5} sx={{ flexShrink: 0 }}>
        <Tooltip title={isDark ? "Switch to light mode" : "Switch to dark mode"}>
          <IconButton
            size="small"
            aria-label="Toggle color theme"
            onClick={handleToggleTheme}
            disabled={themeMutation.isPending}
          >
            {isDark ? <LightModeIcon fontSize="small" /> : <DarkModeIcon fontSize="small" />}
          </IconButton>
        </Tooltip>

        <Tooltip title="Workspace settings">
          <IconButton
            size="small"
            aria-label="Open settings"
            onClick={() => setSettingsOpen(true)}
          >
            <SettingsIcon fontSize="small" />
          </IconButton>
        </Tooltip>

        <Tooltip title={me?.username ?? "Account"}>
          <IconButton
            size="small"
            aria-label="Account menu"
            onClick={handleOpenAccountMenu}
          >
            <AccountCircleIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>

      <Menu
        anchorEl={accountAnchor}
        open={Boolean(accountAnchor)}
        onClose={() => setAccountAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <Box sx={{ px: 2, py: 1, minWidth: 190 }}>
          <Typography variant="subtitle2" noWrap>
            {me?.username ?? "User"}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
            {me?.email ?? ""}
          </Typography>
        </Box>
        <Divider />
        <MenuItem onClick={() => void handleLogout()} disabled={isLoggingOut}>
          <ListItemIcon>
            <LogoutIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{isLoggingOut ? "Signing out..." : "Logout"}</ListItemText>
        </MenuItem>
      </Menu>
    </Box>
  );
}
