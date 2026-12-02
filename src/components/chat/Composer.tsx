/**
 * Sticky bottom chat prompt composer with attachment picker, drag-and-drop,
 * clipboard image paste, draft attachment strip, model badge, Thinking toggle,
 * multiline `Enter` / `Shift+Enter` dispatch, and Stop button during streaming.
 */

import {
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import PsychologyIcon from "@mui/icons-material/Psychology";
import StopIcon from "@mui/icons-material/Stop";
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  IconButton,
  InputBase,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import { ATTACHMENT_FILE_ACCEPT } from "../../hooks/useDraftAttachments";
import type { DraftAttachment } from "../../types/chat";
import { AttachmentDraftStrip } from "./AttachmentDraftStrip";

const PASTABLE_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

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
  attachments?: readonly DraftAttachment[];
  onFilesSelected?: (files: FileList | File[]) => void;
  onRemoveAttachment?: (localId: string) => void;
  attachmentError?: string | null;
  onDismissAttachmentError?: () => void;
}

function extractPastedImageFiles(event: ClipboardEvent<HTMLElement>): File[] {
  const clipboard = event.clipboardData;
  if (!clipboard) {
    return [];
  }

  const images: File[] = [];
  if (clipboard.items && clipboard.items.length > 0) {
    for (const item of Array.from(clipboard.items)) {
      if (
        item.kind === "file" &&
        PASTABLE_IMAGE_MIME_TYPES.has(item.type.toLowerCase())
      ) {
        const file = item.getAsFile();
        if (file) {
          images.push(file);
        }
      }
    }
  }

  if (images.length === 0 && clipboard.files && clipboard.files.length > 0) {
    for (const file of Array.from(clipboard.files)) {
      if (PASTABLE_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
        images.push(file);
      }
    }
  }

  return images;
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
  attachments = [],
  onFilesSelected,
  onRemoveAttachment,
  attachmentError = null,
  onDismissAttachmentError,
}: ComposerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);

  const readyAttachmentsCount = attachments.filter(
    (item) => item.status === "ready",
  ).length;
  const hasUploadingAttachments = attachments.some(
    (item) => item.status === "uploading",
  );
  const canAttach = Boolean(onFilesSelected) && !isStreaming && !isPending;
  const canSubmit =
    Boolean(onSend) &&
    (draft.trim().length > 0 || readyAttachmentsCount > 0) &&
    !hasUploadingAttachments &&
    !isStreaming &&
    !isPending;

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // WHY: Guard against `isComposing` so IME composition confirmation (e.g., CJK)
    // does not prematurely submit the prompt on Enter, and ignore Enter while
    // streaming, awaiting a synchronous turn, or uploading attachments.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (canSubmit && onSend) {
        onSend();
      }
    }
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0 && onFilesSelected) {
      onFilesSelected(files);
    }
    // WHY: Clear input value so re-selecting the exact same file fires `onChange`.
    event.target.value = "";
  };

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    if (!canAttach || !onFilesSelected) {
      return;
    }
    const pastedImages = extractPastedImageFiles(event);
    if (pastedImages.length > 0) {
      event.preventDefault();
      onFilesSelected(pastedImages);
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!canAttach) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "copy";
    }
    setIsDragActive(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDragActive(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragActive(false);
    if (!canAttach || !onFilesSelected) {
      return;
    }
    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      onFilesSelected(files);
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
        data-testid="composer-dropzone"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        sx={{
          position: "relative",
          width: "100%",
          maxWidth: 820,
          mx: "auto",
          bgcolor: "background.elevated",
          border: 1,
          borderStyle: isDragActive ? "dashed" : "solid",
          borderColor: isDragActive ? "primary.main" : "divider",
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
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ATTACHMENT_FILE_ACCEPT}
          onChange={handleFileInputChange}
          data-testid="composer-file-input"
          aria-hidden="true"
          tabIndex={-1}
          style={{ display: "none" }}
        />

        {isDragActive && (
          <Box
            data-testid="composer-drop-overlay"
            sx={{
              position: "absolute",
              inset: 0,
              zIndex: 2,
              borderRadius: 3.5,
              bgcolor: (theme) =>
                theme.palette.mode === "dark"
                  ? "rgba(16, 163, 127, 0.14)"
                  : "rgba(16, 163, 127, 0.10)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "none",
            }}
          >
            <Typography variant="body2" fontWeight={600} color="primary.main">
              Drop images or PDFs to attach
            </Typography>
          </Box>
        )}

        {attachmentError && (
          <Alert
            severity="warning"
            onClose={onDismissAttachmentError}
            sx={{ mb: 1.25, py: 0.25 }}
          >
            {attachmentError}
          </Alert>
        )}

        <AttachmentDraftStrip
          attachments={attachments}
          onRemove={onRemoveAttachment}
          disabled={isStreaming || isPending}
        />

        <InputBase
          multiline
          minRows={1}
          maxRows={6}
          fullWidth
          placeholder="Message LumenChat..."
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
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
            <Tooltip title="Attach images or PDFs (max 4, 10 MB each)">
              <span>
                <IconButton
                  size="small"
                  aria-label="Attach files"
                  disabled={!canAttach}
                  onClick={() => fileInputRef.current?.click()}
                  sx={{ width: 28, height: 28 }}
                >
                  <AttachFileIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </span>
            </Tooltip>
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
