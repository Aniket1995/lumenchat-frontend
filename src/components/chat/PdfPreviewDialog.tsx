/**
 * Modal dialog displaying extracted PDF text, page/character counts, scanned
 * PDF warnings, and an authenticated `"Download PDF"` action.
 */

import { useEffect, useState } from "react";
import CloseIcon from "@mui/icons-material/Close";
import DownloadIcon from "@mui/icons-material/Download";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import { fetchAttachmentBlob, fetchAttachmentText } from "../../api/attachments";
import type { AttachmentOut, AttachmentTextOut } from "../../types/chat";
import { extractErrorMessage } from "../../utils/authFormHelpers";
import { triggerBlobDownload } from "../../utils/blobDownload";

/** Props accepted by `PdfPreviewDialog`. */
export interface PdfPreviewDialogProps {
  open: boolean;
  onClose: () => void;
  attachment: AttachmentOut | null;
}

/**
 * Inspect extracted PDF text (`GET /api/v1/attachments/{id}/text`) and allow
 * downloading the original PDF via authenticated Blob fetch.
 */
export function PdfPreviewDialog({
  open,
  onClose,
  attachment,
}: PdfPreviewDialogProps) {
  const [textPayload, setTextPayload] = useState<AttachmentTextOut | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !attachment) {
      setTextPayload(null);
      setIsLoading(false);
      setLoadError(null);
      setDownloadError(null);
      return;
    }

    const controller = new AbortController();
    let isActive = true;

    setTextPayload(null);
    setIsLoading(true);
    setLoadError(null);
    setDownloadError(null);

    void fetchAttachmentText(attachment.id, controller.signal)
      .then((data) => {
        if (!isActive || controller.signal.aborted) {
          return;
        }
        setTextPayload(data);
        setIsLoading(false);
      })
      .catch((error: unknown) => {
        if (!isActive || controller.signal.aborted) {
          return;
        }
        setLoadError(extractErrorMessage(error, "Unable to load PDF text preview."));
        setIsLoading(false);
      });

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [attachment, open]);

  const handleDownloadPdf = async () => {
    if (!attachment || isDownloading) {
      return;
    }
    setIsDownloading(true);
    setDownloadError(null);
    try {
      const { blob, filename } = await fetchAttachmentBlob(attachment.id);
      triggerBlobDownload(blob, filename ?? attachment.filename, "document.pdf");
    } catch (error: unknown) {
      setDownloadError(extractErrorMessage(error, "Unable to download PDF."));
    } finally {
      setIsDownloading(false);
    }
  };

  const pageCount = textPayload?.page_count ?? attachment?.page_count ?? null;
  const charCount =
    textPayload?.extracted_char_count ?? attachment?.extracted_char_count ?? 0;
  const isScanned = textPayload?.is_scanned ?? attachment?.is_scanned ?? false;
  const filename = textPayload?.filename ?? attachment?.filename ?? "Document";

  const metadataLine =
    pageCount !== null
      ? `${pageCount} ${pageCount === 1 ? "page" : "pages"} · ${charCount.toLocaleString()} characters`
      : `${charCount.toLocaleString()} characters`;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      aria-labelledby="pdf-preview-title"
    >
      <DialogTitle
        id="pdf-preview-title"
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1.5,
          pr: 1.5,
        }}
      >
        <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
          <PictureAsPdfIcon color="primary" fontSize="small" />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" fontWeight={600} noWrap>
              {filename}
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block">
              {metadataLine}
            </Typography>
          </Box>
        </Stack>
        <IconButton aria-label="Close dialog" size="small" onClick={onClose}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        <Stack spacing={1.5}>
          {downloadError && <Alert severity="error">{downloadError}</Alert>}

          {isLoading && (
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="center"
              spacing={1.25}
              sx={{ py: 5 }}
            >
              <CircularProgress size={22} aria-label="Loading PDF text" />
              <Typography variant="body2" color="text.secondary">
                Loading extracted text...
              </Typography>
            </Stack>
          )}

          {!isLoading && loadError && <Alert severity="error">{loadError}</Alert>}

          {!isLoading && !loadError && isScanned && (
            <Alert severity="warning">
              No selectable text was found in this PDF (likely scanned or image-only).
            </Alert>
          )}

          {!isLoading && !loadError && textPayload && !isScanned && (
            <Paper
              variant="outlined"
              data-testid="pdf-extracted-text"
              sx={{
                p: 2,
                maxHeight: 420,
                overflowY: "auto",
                bgcolor: "background.default",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                fontFamily: "monospace",
                fontSize: "0.84rem",
                lineHeight: 1.55,
              }}
            >
              {textPayload.extracted_text.trim().length > 0
                ? textPayload.extracted_text
                : "No extracted text available."}
            </Paper>
          )}
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5, justifyContent: "space-between" }}>
        <Button
          variant="outlined"
          size="small"
          startIcon={
            isDownloading ? <CircularProgress size={14} /> : <DownloadIcon />
          }
          disabled={!attachment || isDownloading}
          onClick={() => void handleDownloadPdf()}
        >
          Download PDF
        </Button>
        <Button variant="text" size="small" color="inherit" onClick={onClose}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
