/**
 * Custom MUI v6 Charcoal Light/Dark theme definitions for LumenChat.
 *
 * Provides ChatGPT-grade neutral charcoal surfaces (`#0f1117` canvas,
 * `#171717` sidebar, `#212121` elevated paper) and crisp light surfaces
 * (`#ffffff` canvas, `#f7f7f8` sidebar/paper) paired with teal (`#10a37f`)
 * and indigo (`#6366f1`) accents.
 */

import { createTheme, type Theme } from "@mui/material/styles";
import type { ThemeMode } from "../types/api";

declare module "@mui/material/styles" {
  interface TypeBackground {
    sidebar: string;
    elevated: string;
  }
}

/** Shared brand and palette constants exported for tests and theme consumers. */
export const LUMEN_PALETTE_TOKENS = {
  primary: "#10a37f",
  primaryHover: "#0e8e6e",
  secondary: "#6366f1",
  dark: {
    default: "#0f1117",
    sidebar: "#171717",
    paper: "#212121",
    elevated: "#262830",
    textPrimary: "#ececf1",
    textSecondary: "#9ca3af",
    divider: "rgba(255, 255, 255, 0.1)",
  },
  light: {
    default: "#ffffff",
    sidebar: "#f7f7f8",
    paper: "#f7f7f8",
    elevated: "#ffffff",
    textPrimary: "#111827",
    textSecondary: "#4b5563",
    divider: "rgba(17, 24, 39, 0.1)",
  },
} as const;

/**
 * Build the LumenChat Material UI v6 theme for the requested color mode.
 *
 * // WHY: Auth pages default to `"dark"` while authenticated workspaces sync
 * // dynamically with `user_settings.theme_mode` via `ThemeProvider`.
 */
export function buildLumenTheme(mode: ThemeMode): Theme {
  const isDark = mode === "dark";
  const surface = isDark ? LUMEN_PALETTE_TOKENS.dark : LUMEN_PALETTE_TOKENS.light;

  return createTheme({
    palette: {
      mode,
      primary: {
        main: LUMEN_PALETTE_TOKENS.primary,
        dark: LUMEN_PALETTE_TOKENS.primaryHover,
        contrastText: "#ffffff",
      },
      secondary: {
        main: LUMEN_PALETTE_TOKENS.secondary,
        contrastText: "#ffffff",
      },
      background: {
        default: surface.default,
        paper: surface.paper,
        sidebar: surface.sidebar,
        elevated: surface.elevated,
      },
      text: {
        primary: surface.textPrimary,
        secondary: surface.textSecondary,
      },
      divider: surface.divider,
    },
    shape: {
      borderRadius: 12,
    },
    typography: {
      fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      h4: {
        fontWeight: 700,
        letterSpacing: "-0.02em",
      },
      h5: {
        fontWeight: 700,
        letterSpacing: "-0.015em",
      },
      h6: {
        fontWeight: 600,
        letterSpacing: "-0.01em",
      },
      button: {
        textTransform: "none",
        fontWeight: 600,
      },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: surface.default,
            color: surface.textPrimary,
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
            borderRadius: 16,
            border: `1px solid ${surface.divider}`,
          },
        },
      },
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: {
            borderRadius: 10,
            paddingTop: 9,
            paddingBottom: 9,
            paddingLeft: 16,
            paddingRight: 16,
          },
          containedPrimary: {
            "&:hover": {
              backgroundColor: LUMEN_PALETTE_TOKENS.primaryHover,
            },
          },
        },
      },
      MuiTextField: {
        defaultProps: {
          variant: "outlined",
          size: "medium",
        },
      },
      MuiInputLabel: {
        styleOverrides: {
          root: {
            // WHY: Keep floating labels above the input surface in stacking order so
            // input fills or browser autofill layers never clip label descenders.
            zIndex: 1,
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            backgroundColor: "transparent",
            "& fieldset": {
              borderColor: surface.divider,
            },
            "&:hover fieldset": {
              borderColor: isDark ? "rgba(255, 255, 255, 0.24)" : "rgba(17, 24, 39, 0.28)",
            },
          },
          input: {
            // WHY: Chromium's User-Agent :-webkit-autofill stylesheet forces a blue
            // background with !important; inset box-shadow matching surface.paper plus
            // transition delay suppresses the blue fill on page-load autofill too.
            "&:-webkit-autofill, &:-webkit-autofill:hover, &:-webkit-autofill:focus, &:-webkit-autofill:active":
              {
                WebkitBoxShadow: `0 0 0 1000px ${surface.paper} inset`,
                WebkitTextFillColor: surface.textPrimary,
                caretColor: surface.textPrimary,
                borderRadius: 10,
                transition: "background-color 999999s ease-in-out 0s",
              },
          },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: 10,
          },
        },
      },
    },
  });
}
