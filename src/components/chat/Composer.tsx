/**
 * Sticky bottom chat prompt composer with model badge, interactive Thinking
 * mode toggle pill, multiline `Enter` / `Shift+Enter` dispatch, and Stop button
 * during active SSE streaming.
 */

import type { KeyboardEvent } from "react";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import PsychologyIcon from "@mui/icons-material/Psychology";
import StopIcon from "@mui/icons-material/Stop";
import {
  Box,
  Chip,
  CircularProgress,
  IconButton,
  InputBase,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";

/** Props accepted by `Composer`. */
export interface ComposerProps {
  draft: string;
  onDraftChange: (value: string) => void;
  modelName: string;
  enableThinking: boolean;
  onToggleThinking?: () => void;
  isTogglingThinking?: boolean;
  onSend?: () => void;
  onStop?: () => void;
  isStreaming?: boolean;
  isPending?: boolean;
}

/**
 * Sticky bottom input container centered at `maxWidth: 820px`.
 */
export function Composer({
  draft,
  onDraftChange,
  modelName,
  enableThinking,
  onToggleThinking,
  isTogglingThinking = false,
  onSend,
  onStop,
  isStreaming = false,
  isPending = false,
}: ComposerProps) {
  const canSubmit =
    Boolean(onSend) && draft.trim().length > 0 && !isStreaming && !isPending;

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // WHY: Guard against `isComposing` so IME composition confirmation (e.g., CJK)
    // does not prematurely submit the prompt on Enter, and ignore Enter while
    // streaming or awaiting a synchronous turn.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (canSubmit && onSend) {
        onSend();
      }
    }
  };

  return (
    <Box
      sx={{
        width: "100%",
        px: { xs: 1.5, sm: 3 },
        pb: { xs: 1.5, sm: 2.25 },
        pt: 1,
        bgcolor: "background.default",
        flexShrink: 0,
      }}
    >
      <Box
        sx={{
          width: "100%",
          maxWidth: 820,
          mx: "auto",
          bgcolor: "background.elevated",
          border: 1,
          borderColor: "divider",
          borderRadius: 3.5,
          px: 2,
          pt: 1.5,
          pb: 1.25,
          transition: "border-color 150ms ease, box-shadow 150ms ease",
          "&:focus-within": {
            borderColor: "primary.main",
            boxShadow: (theme) =>
              `0 0 0 2px ${
                theme.palette.mode === "dark"
                  ? "rgba(16, 163, 127, 0.22)"
                  : "rgba(16, 163, 127, 0.16)"
              }`,
          },
        }}
      >
        <InputBase
          multiline
          minRows={1}
          maxRows={6}
          fullWidth
          placeholder="Message LumenChat..."
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={handleKeyDown}
          inputProps={{
            "aria-label": "Message LumenChat",
          }}
          sx={{
            fontSize: "0.95rem",
            lineHeight: 1.55,
            color: "text.primary",
          }}
        />

        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          spacing={1}
          sx={{ mt: 1.25 }}
        >
          <Stack direction="row" alignItems="center" spacing={1} sx={{ flexWrap: "wrap" }}>
            <Chip
              label={modelName}
              size="small"
              variant="outlined"
              sx={{ height: 24, fontSize: "0.75rem" }}
            />
            <Tooltip
              title={
                enableThinking
                  ? "Disable model thinking mode"
                  : "Enable model thinking mode"
              }
            >
              <span>
                <Chip
                  icon={<PsychologyIcon sx={{ fontSize: 16 }} />}
                  label={enableThinking ? "Thinking: On" : "Thinking: Off"}
                  size="small"
                  color={enableThinking ? "secondary" : "default"}
                  variant={enableThinking ? "filled" : "outlined"}
                  onClick={onToggleThinking}
                  clickable={Boolean(onToggleThinking) && !isTogglingThinking}
                  disabled={isTogglingThinking}
                  aria-pressed={enableThinking}
                  sx={{ height: 24, fontSize: "0.75rem" }}
                />
              </span>
            </Tooltip>
          </Stack>

          <Stack direction="row" alignItems="center" spacing={1}>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: { xs: "none", sm: "inline" } }}
            >
              Shift+Enter for newline
            </Typography>

            {isStreaming ? (
              <Tooltip title="Stop generating">
                <IconButton
                  size="small"
                  color="error"
                  aria-label="Stop generating"
                  onClick={() => onStop?.()}
                  sx={{
                    bgcolor: "error.main",
                    color: "error.contrastText",
                    width: 34,
                    height: 34,
                    "&:hover": {
                      bgcolor: "error.dark",
                    },
                  }}
                >
                  <StopIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            ) : (
              <Tooltip title={isPending ? "Sending..." : "Send message (Enter)"}>
                <span>
                  <IconButton
                    size="small"
                    color="primary"
                    aria-label="Send message"
                    disabled={!canSubmit}
                    onClick={() => onSend?.()}
                    sx={{
                      bgcolor: canSubmit ? "primary.main" : "action.disabledBackground",
                      color: canSubmit ? "primary.contrastText" : "text.disabled",
                      width: 34,
                      height: 34,
                      "&:hover": {
                        bgcolor: canSubmit ? "primary.dark" : "action.disabledBackground",
                      },
                    }}
                  >
                    {isPending ? (
                      <CircularProgress size={16} color="inherit" />
                    ) : (
                      <ArrowUpwardIcon fontSize="small" />
                    )}
                  </IconButton>
                </span>
              </Tooltip>
            )}
          </Stack>
        </Stack>
      </Box>
    </Box>
  );
}
