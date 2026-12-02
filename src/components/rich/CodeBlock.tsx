/**
 * Syntax-highlighted code block card with language header, horizontal scroll,
 * and one-click clipboard copy with transient visual & Snackbar feedback.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import CheckIcon from "@mui/icons-material/Check";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { Box, Button, Stack, Typography } from "@mui/material";
import { useUiStore } from "../../stores/uiStore";

/** Props accepted by `CodeBlock`. */
export interface CodeBlockProps {
  language?: string;
  codeText: string;
  children?: ReactNode;
}

/**
 * Bordered themed code card displaying a language label, Copy Code button,
 * and horizontally scrollable `<pre><code>` body.
 */
export function CodeBlock({ language, codeText, children }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);
  const displayLanguage = language?.trim() || "text";

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(codeText);
      } else {
        throw new Error("Clipboard API unavailable");
      }
      setCopied(true);
      useUiStore.getState().showSnackbar("Code copied to clipboard", "success");

      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 2000);
    } catch {
      useUiStore.getState().showSnackbar("Unable to copy code", "error");
    }
  };

  return (
    <Box
      data-testid="code-block"
      sx={{
        my: 1.5,
        border: 1,
        borderColor: "divider",
        borderRadius: 2,
        overflow: "hidden",
        bgcolor: (theme) =>
          theme.palette.mode === "dark" ? "#161b22" : "#f6f8fa",
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{
          px: 1.5,
          py: 0.65,
          borderBottom: 1,
          borderColor: "divider",
          bgcolor: (theme) =>
            theme.palette.mode === "dark"
              ? "rgba(255, 255, 255, 0.03)"
              : "rgba(17, 24, 39, 0.04)",
        }}
      >
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{
            fontFamily:
              'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
            fontWeight: 600,
            textTransform: "lowercase",
          }}
        >
          {displayLanguage}
        </Typography>

        <Button
          size="small"
          variant="text"
          color={copied ? "primary" : "inherit"}
          startIcon={
            copied ? (
              <CheckIcon sx={{ fontSize: 15 }} />
            ) : (
              <ContentCopyIcon sx={{ fontSize: 15 }} />
            )
          }
          onClick={() => void handleCopy()}
          aria-label={copied ? "Code copied" : "Copy Code"}
          sx={{
            minHeight: 26,
            py: 0.25,
            px: 1,
            fontSize: "0.75rem",
            color: copied ? "primary.main" : "text.secondary",
          }}
        >
          {copied ? "Copied" : "Copy Code"}
        </Button>
      </Stack>

      <Box
        component="pre"
        sx={{
          m: 0,
          p: 1.5,
          overflowX: "auto",
          fontSize: "0.84rem",
          lineHeight: 1.55,
          fontFamily:
            'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
        }}
      >
        <Box
          component="code"
          className={language ? `hljs language-${language}` : "hljs"}
          sx={{
            fontFamily: "inherit",
            bgcolor: "transparent",
            p: 0,
            display: "block",
            minWidth: "fit-content",
          }}
        >
          {children ?? codeText}
        </Box>
      </Box>
    </Box>
  );
}
