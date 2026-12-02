/**
 * Interactive message action toolbars for persisted user and assistant turns:
 * Copy Markdown, Regenerate response, Thumbs Up / Thumbs Down feedback, and
 * Edit & Resend trigger.
 */

import { useEffect, useRef, useState } from "react";
import CheckIcon from "@mui/icons-material/Check";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import RefreshIcon from "@mui/icons-material/Refresh";
import ThumbDownAltIcon from "@mui/icons-material/ThumbDownAlt";
import ThumbDownOffAltIcon from "@mui/icons-material/ThumbDownOffAlt";
import ThumbUpAltIcon from "@mui/icons-material/ThumbUpAlt";
import ThumbUpOffAltIcon from "@mui/icons-material/ThumbUpOffAlt";
import { IconButton, Stack, Tooltip } from "@mui/material";
import { useUiStore } from "../../stores/uiStore";
import type { FeedbackValue, MessageOut } from "../../types/chat";

/** Props accepted by `MessageActions`. */
export interface MessageActionsProps {
  role: "user" | "assistant";
  message: MessageOut;
  actionsDisabled?: boolean;
  isEditing?: boolean;
  onRegenerate?: (messageId: string) => void;
  onFeedback?: (messageId: string, feedback: FeedbackValue) => void;
  onStartEdit?: (message: MessageOut) => void;
}

const ICON_BUTTON_SX = {
  p: 0.65,
  color: "text.secondary",
  "&:hover": {
    color: "text.primary",
    bgcolor: "action.hover",
  },
} as const;

/**
 * Compact action row rendered beneath persisted user prompts and assistant Zone 3.
 */
export function MessageActions({
  role,
  message,
  actionsDisabled = false,
  isEditing = false,
  onRegenerate,
  onFeedback,
  onStartEdit,
}: MessageActionsProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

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
        await navigator.clipboard.writeText(message.content);
      } else {
        throw new Error("Clipboard API unavailable");
      }
      setCopied(true);
      useUiStore.getState().showSnackbar("Message copied", "success");

      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 2000);
    } catch {
      useUiStore.getState().showSnackbar("Unable to copy message", "error");
    }
  };

  if (role === "user") {
    const editDisabled = actionsDisabled || isEditing;
    return (
      <Stack
        direction="row"
        spacing={0.5}
        justifyContent="flex-end"
        alignItems="center"
        sx={{ mt: 0.5 }}
      >
        <Tooltip title={copied ? "Copied" : "Copy prompt"}>
          <IconButton
            size="small"
            aria-label="Copy prompt"
            onClick={() => void handleCopy()}
            sx={{
              ...ICON_BUTTON_SX,
              color: copied ? "primary.main" : "text.secondary",
            }}
          >
            {copied ? (
              <CheckIcon sx={{ fontSize: 16 }} />
            ) : (
              <ContentCopyIcon sx={{ fontSize: 16 }} />
            )}
          </IconButton>
        </Tooltip>

        <Tooltip title="Edit and resend">
          {/* WHY: Span wrapper preserves tooltip anchors without MUI warnings when disabled. */}
          <span>
            <IconButton
              size="small"
              aria-label="Edit and resend"
              disabled={editDisabled}
              onClick={() => onStartEdit?.(message)}
              sx={ICON_BUTTON_SX}
            >
              <EditOutlinedIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </span>
        </Tooltip>
      </Stack>
    );
  }

  const isUpActive = message.feedback === "up";
  const isDownActive = message.feedback === "down";

  return (
    <Stack
      direction="row"
      spacing={0.5}
      alignItems="center"
      sx={{ mt: 0.75 }}
    >
      <Tooltip title={copied ? "Copied" : "Copy message"}>
        <IconButton
          size="small"
          aria-label="Copy message"
          onClick={() => void handleCopy()}
          sx={{
            ...ICON_BUTTON_SX,
            color: copied ? "primary.main" : "text.secondary",
          }}
        >
          {copied ? (
            <CheckIcon sx={{ fontSize: 16 }} />
          ) : (
            <ContentCopyIcon sx={{ fontSize: 16 }} />
          )}
        </IconButton>
      </Tooltip>

      <Tooltip title="Regenerate response">
        <span>
          <IconButton
            size="small"
            aria-label="Regenerate response"
            disabled={actionsDisabled}
            onClick={() => onRegenerate?.(message.id)}
            sx={ICON_BUTTON_SX}
          >
            <RefreshIcon sx={{ fontSize: 17 }} />
          </IconButton>
        </span>
      </Tooltip>

      <Tooltip title="Thumbs up">
        <IconButton
          size="small"
          aria-label="Thumbs up"
          aria-pressed={isUpActive}
          color={isUpActive ? "primary" : "default"}
          onClick={() => onFeedback?.(message.id, "up")}
          sx={{
            p: 0.65,
            color: isUpActive ? "primary.main" : "text.secondary",
            "&:hover": {
              color: isUpActive ? "primary.main" : "text.primary",
              bgcolor: "action.hover",
            },
          }}
        >
          {isUpActive ? (
            <ThumbUpAltIcon sx={{ fontSize: 16 }} />
          ) : (
            <ThumbUpOffAltIcon sx={{ fontSize: 16 }} />
          )}
        </IconButton>
      </Tooltip>

      <Tooltip title="Thumbs down">
        <IconButton
          size="small"
          aria-label="Thumbs down"
          aria-pressed={isDownActive}
          color={isDownActive ? "error" : "default"}
          onClick={() => onFeedback?.(message.id, "down")}
          sx={{
            p: 0.65,
            color: isDownActive ? "error.main" : "text.secondary",
            "&:hover": {
              color: isDownActive ? "error.main" : "text.primary",
              bgcolor: "action.hover",
            },
          }}
        >
          {isDownActive ? (
            <ThumbDownAltIcon sx={{ fontSize: 16 }} />
          ) : (
            <ThumbDownOffAltIcon sx={{ fontSize: 16 }} />
          )}
        </IconButton>
      </Tooltip>
    </Stack>
  );
}
