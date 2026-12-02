/**
 * Shared centered Charcoal authentication layout shell for `/login` and `/register`.
 */

import type { ReactNode } from "react";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import LightModeIcon from "@mui/icons-material/LightMode";
import {
  Box,
  Card,
  CardContent,
  IconButton,
  Tooltip,
  Typography,
  useTheme,
} from "@mui/material";
import { useUiStore } from "../../stores/uiStore";

/** Props accepted by `AuthShell`. */
export interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

/**
 * Centered responsive card container with LumenChat branding and theme toggle.
 */
export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  const theme = useTheme();
  const authThemeMode = useUiStore((state) => state.authThemeMode);
  const setAuthThemeMode = useUiStore((state) => state.setAuthThemeMode);
  const isDark = authThemeMode === "dark";

  const handleToggleTheme = () => {
    setAuthThemeMode(isDark ? "light" : "dark");
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        px: { xs: 2, sm: 3 },
        py: { xs: 4, sm: 6 },
        position: "relative",
        bgcolor: "background.default",
        backgroundImage: isDark
          ? "radial-gradient(circle at 50% 0%, rgba(16, 163, 127, 0.12), transparent 55%)"
          : "radial-gradient(circle at 50% 0%, rgba(16, 163, 127, 0.08), transparent 55%)",
      }}
    >
      <Box sx={{ position: "absolute", top: 16, right: 16 }}>
        <Tooltip title={isDark ? "Switch to light mode" : "Switch to dark mode"}>
          <IconButton
            aria-label="Toggle color theme"
            onClick={handleToggleTheme}
            sx={{
              border: `1px solid ${theme.palette.divider}`,
              bgcolor: "background.paper",
            }}
          >
            {isDark ? <LightModeIcon fontSize="small" /> : <DarkModeIcon fontSize="small" />}
          </IconButton>
        </Tooltip>
      </Box>

      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          mb: 3,
          textAlign: "center",
        }}
      >
        <Box
          sx={{
            width: 48,
            height: 48,
            borderRadius: "14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            mb: 1.5,
            background: "linear-gradient(135deg, #10a37f 0%, #6366f1 100%)",
            color: "#ffffff",
            boxShadow: "0 8px 24px rgba(16, 163, 127, 0.25)",
          }}
        >
          <AutoAwesomeIcon />
        </Box>
        <Typography variant="h5" component="h1" color="text.primary">
          LumenChat
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {subtitle}
        </Typography>
      </Box>

      <Card
        elevation={0}
        sx={{
          width: "100%",
          maxWidth: 430,
          bgcolor: "background.paper",
          boxShadow: isDark
            ? "0 20px 50px rgba(0, 0, 0, 0.45)"
            : "0 16px 40px rgba(15, 23, 42, 0.08)",
        }}
      >
        <CardContent sx={{ p: { xs: 3, sm: 4 }, "&:last-child": { pb: { xs: 3, sm: 4 } } }}>
          <Typography variant="h6" component="h2" sx={{ mb: 2.5, textAlign: "center" }}>
            {title}
          </Typography>
          {children}
        </CardContent>
      </Card>
    </Box>
  );
}
