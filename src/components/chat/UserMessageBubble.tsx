/**
 * Right-aligned user prompt bubble rendering text and multimodal attachments
 * (authenticated image thumbnails + clickable PDF chips), and supporting inline
 * edit-and-resend with attachment retention.
 */

import { useEffect, useState, type KeyboardEvent } from "react";
import CloseIcon from "@mui/icons-material/Close";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import {
  Box,
  Button,
  Chip,
  IconButton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import type { AttachmentOut, MessageOut } from "../../types/chat";
import { AuthAttachmentImage } from "./AuthAttachmentImage";
import { MessageActions } from "./MessageActions";
import { PdfPreviewDialog } from "./PdfPreviewDialog";

const EMPTY_ATTACHMENTS: readonly AttachmentOut[] = [];

/** Props accepted by `UserMessageBubble`. */
export interface UserMessageBubbleProps {
  content: string;
  attachments?: readonly AttachmentOut[];
  message?: MessageOut;
  isEditing?: boolean;
  actionsDisabled?: boolean;
  onStartEdit?: (message: MessageOut) => void;
  onCancelEdit?: () => void;
  onSaveEdit?: (
    messageId: string,
    editedContent: string,
    attachmentIds?: string[],
  ) => void;
}

function formatPdfChipLabel(pdf: AttachmentOut): string {
  if (pdf.page_count === null || pdf.page_count === undefined) {
    return pdf.filename;
  }
  const unit = pdf.page_count === 1 ? "page" : "pages";
  return `${pdf.filename} · ${pdf.page_count} ${unit}`;
}

/**
 * Right-aligned elevated bubble rendering a user prompt with image/PDF
 * attachments, optional inline edit-and-resend mode, and Copy / Edit actions.
 */
export function UserMessageBubble({
  content,
  attachments,
  message,
  isEditing = false,
  actionsDisabled = false,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
}: UserMessageBubbleProps) {
  const resolvedAttachments = attachments ?? message?.attachments ?? EMPTY_ATTACHMENTS;

  const [editDraft, setEditDraft] = useState(content);
  const [retainedAttachments, setRetainedAttachments] = useState<AttachmentOut[]>(() => [
    ...resolvedAttachments,
  ]);
  const [previewPdf, setPreviewPdf] = useState<AttachmentOut | null>(null);

  useEffect(() => {
    if (isEditing) {
      setEditDraft(content);
      setRetainedAttachments([...(attachments ?? message?.attachments ?? EMPTY_ATTACHMENTS)]);
    }
    // WHY: Re-seed edit state only when entering edit mode or switching target
    // message so parent stream updates cannot discard in-progress edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditing, message?.id]);

  const trimmedEdit = editDraft.trim();
  const canSave =
    Boolean(message && onSaveEdit) &&
    (trimmedEdit.length > 0 || retainedAttachments.length > 0) &&
    !actionsDisabled;

  const handleSave = () => {
    if (canSave && message && onSaveEdit) {
      onSaveEdit(
        message.id,
        trimmedEdit,
        retainedAttachments.map((att) => att.id),
      );
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onCancelEdit?.();
      return;
    }
    // WHY: Match Composer Enter behavior while guarding IME composition so
    // non-Latin input confirmation does not prematurely submit the edit.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      handleSave();
    }
  };

  if (isEditing && message) {
    return (
      <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
        <Box
          sx={{
            width: { xs: "100%", sm: "78%" },
            bgcolor: "background.elevated",
            border: 1,
            borderColor: "primary.main",
            borderRadius: 3,
            p: 1.5,
          }}
        >
          {retainedAttachments.length > 0 && (
            <Box
              data-testid="edit-retained-attachments"
              sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, mb: 1.25 }}
            >
              {retainedAttachments.map((att) => (
                <Chip
                  key={att.id}
                  size="small"
                  variant="outlined"
                  icon={
                    att.kind === "pdf" ? (
                      <PictureAsPdfIcon fontSize="small" />
                    ) : (
                      <ImageOutlinedIcon fontSize="small" />
                    )
                  }
                  label={att.filename}
                  onDelete={() =>
                    setRetainedAttachments((prev) =>
                      prev.filter((item) => item.id !== att.id),
                    )
                  }
                  deleteIcon={
                    <IconButton
                      size="small"
                      aria-label={`Remove ${att.filename}`}
                      sx={{ p: 0.25 }}
                    >
                      <CloseIcon sx={{ fontSize: 14 }} />
                    </IconButton>
                  }
                />
              ))}
            </Box>
          )}

          <TextField
            multiline
            minRows={2}
            maxRows={8}
            fullWidth
            size="small"
            autoFocus
            value={editDraft}
            onChange={(e) => setEditDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            slotProps={{
              htmlInput: {
                "aria-label": "Edit message",
              },
            }}
          />
          <Stack
            direction="row"
            spacing={1}
            justifyContent="flex-end"
            sx={{ mt: 1.25 }}
          >
            <Button
              size="small"
              variant="text"
              color="inherit"
              onClick={onCancelEdit}
            >
              Cancel
            </Button>
            <Button
              size="small"
              variant="contained"
              color="primary"
              disabled={!canSave}
              onClick={handleSave}
            >
              Save &amp; Resend
            </Button>
          </Stack>
        </Box>
      </Box>
    );
  }

  const imageAttachments = resolvedAttachments.filter((att) => att.kind === "image");
  const pdfAttachments = resolvedAttachments.filter((att) => att.kind === "pdf");
  const hasText = content.trim().length > 0;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
      <Box
        sx={{
          maxWidth: { xs: "90%", sm: "78%" },
          bgcolor: "background.elevated",
          border: 1,
          borderColor: "divider",
          borderRadius: 3,
          px: 2,
          py: 1.25,
        }}
      >
        <Stack spacing={1}>
          {imageAttachments.length > 0 && (
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
              {imageAttachments.map((att) => (
                <AuthAttachmentImage key={att.id} attachment={att} maxHeight={220} />
              ))}
            </Box>
          )}

          {pdfAttachments.length > 0 && (
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
              {pdfAttachments.map((pdf) => {
                const chip = (
                  <Chip
                    key={pdf.id}
                    size="small"
                    variant="outlined"
                    clickable
                    color={pdf.is_scanned ? "warning" : "default"}
                    icon={<PictureAsPdfIcon fontSize="small" />}
                    onClick={() => setPreviewPdf(pdf)}
                    label={
                      <Stack direction="row" alignItems="center" spacing={0.75}>
                        <span>{formatPdfChipLabel(pdf)}</span>
                        {pdf.is_scanned && (
                          <Box
                            component="span"
                            aria-label="Scanned PDF warning"
                            sx={{
                              width: 7,
                              height: 7,
                              borderRadius: "50%",
                              bgcolor: "warning.main",
                              display: "inline-block",
                            }}
                          />
                        )}
                      </Stack>
                    }
                  />
                );
                return pdf.is_scanned ? (
                  <Tooltip
                    key={pdf.id}
                    title="Scanned PDF (no selectable text)"
                    placement="top"
                  >
                    {chip}
                  </Tooltip>
                ) : (
                  chip
                );
              })}
            </Box>
          )}

          {(hasText || resolvedAttachments.length === 0) && (
            <Typography
              variant="body1"
              sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word", lineHeight: 1.6 }}
            >
              {content}
            </Typography>
          )}
        </Stack>
      </Box>

      {message && (
        <MessageActions
          role="user"
          message={message}
          actionsDisabled={actionsDisabled}
          isEditing={isEditing}
          onStartEdit={onStartEdit}
        />
      )}

      <PdfPreviewDialog
        open={previewPdf !== null}
        onClose={() => setPreviewPdf(null)}
        attachment={previewPdf}
      />
    </Box>
  );
}
