/**
 * Horizontal preview strip for draft image and PDF attachments rendered inside
 * the Composer above the prompt input.
 */

import CloseIcon from "@mui/icons-material/Close";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import {
  Box,
  CircularProgress,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import type { DraftAttachment } from "../../types/chat";

/** Props accepted by `AttachmentDraftStrip`. */
export interface AttachmentDraftStripProps {
  attachments: readonly DraftAttachment[];
  onRemove?: (localId: string) => void;
  disabled?: boolean;
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  }
  return `${(kb / 1024).toFixed(1)} MB`;
}

function ImageDraftTile({
  item,
  onRemove,
  disabled,
}: {
  item: DraftAttachment;
  onRemove?: (localId: string) => void;
  disabled: boolean;
}) {
  const isUploading = item.status === "uploading";
  const isError = item.status === "error";

  return (
    <Tooltip
      title={isError ? item.error ?? "Upload failed" : item.filename}
      placement="top"
    >
      <Box
        data-testid={`draft-attachment-${item.localId}`}
        sx={{
          position: "relative",
          width: 56,
          height: 56,
          borderRadius: 2,
          border: 1,
          borderColor: isError ? "error.main" : "divider",
          bgcolor: "background.paper",
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        {item.previewUrl ? (
          <Box
            component="img"
            src={item.previewUrl}
            alt={item.filename}
            sx={{
              width: 48,
              height: 48,
              borderRadius: 1.5,
              objectFit: "cover",
              opacity: isUploading ? 0.45 : 1,
            }}
          />
        ) : (
          <ImageOutlinedIcon
            fontSize="small"
            color={isError ? "error" : "action"}
            sx={{ opacity: isUploading ? 0.45 : 1 }}
          />
        )}

        {isUploading && (
          <Box
            sx={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              bgcolor: "rgba(0, 0, 0, 0.28)",
            }}
          >
            <CircularProgress
              size={20}
              color="inherit"
              aria-label={`Uploading ${item.filename}`}
              sx={{ color: "common.white" }}
            />
          </Box>
        )}

        {isError && (
          <Box
            sx={{
              position: "absolute",
              bottom: 2,
              left: 2,
              display: "flex",
              alignItems: "center",
              bgcolor: "error.main",
              color: "error.contrastText",
              borderRadius: "50%",
              p: 0.15,
            }}
          >
            <ErrorOutlineIcon sx={{ fontSize: 13 }} />
          </Box>
        )}

        {onRemove && (
          <IconButton
            size="small"
            aria-label={`Remove ${item.filename}`}
            disabled={disabled}
            onClick={() => onRemove(item.localId)}
            sx={{
              position: "absolute",
              top: 2,
              right: 2,
              width: 18,
              height: 18,
              bgcolor: "rgba(15, 17, 23, 0.78)",
              color: "common.white",
              "&:hover": { bgcolor: "rgba(15, 17, 23, 0.95)" },
            }}
          >
            <CloseIcon sx={{ fontSize: 12 }} />
          </IconButton>
        )}
      </Box>
    </Tooltip>
  );
}

function PdfDraftChip({
  item,
  onRemove,
  disabled,
}: {
  item: DraftAttachment;
  onRemove?: (localId: string) => void;
  disabled: boolean;
}) {
  const isUploading = item.status === "uploading";
  const isError = item.status === "error";
  const isScanned = Boolean(item.attachment?.is_scanned);
  const pageCount = item.attachment?.page_count;

  const metaSummary =
    pageCount !== null && pageCount !== undefined
      ? `${formatByteSize(item.sizeBytes)} · ${pageCount} ${pageCount === 1 ? "page" : "pages"}`
      : formatByteSize(item.sizeBytes);

  return (
    <Box
      data-testid={`draft-attachment-${item.localId}`}
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        px: 1.25,
        py: 0.75,
        borderRadius: 2,
        border: 1,
        borderColor: isError
          ? "error.main"
          : isScanned
            ? "warning.main"
            : "divider",
        bgcolor: "background.paper",
        maxWidth: 280,
      }}
    >
      {isUploading ? (
        <CircularProgress
          size={18}
          aria-label={`Uploading ${item.filename}`}
          sx={{ flexShrink: 0 }}
        />
      ) : (
        <PictureAsPdfIcon
          fontSize="small"
          color={isError ? "error" : "primary"}
          sx={{ flexShrink: 0 }}
        />
      )}

      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="caption" fontWeight={600} noWrap display="block">
          {item.filename}
        </Typography>
        <Typography variant="caption" color="text.secondary" noWrap display="block">
          {isError ? item.error ?? "Upload failed" : metaSummary}
        </Typography>
        {isScanned && !isError && (
          <Stack direction="row" alignItems="center" spacing={0.5} sx={{ mt: 0.25 }}>
            <WarningAmberIcon sx={{ fontSize: 13, color: "warning.main" }} />
            <Typography variant="caption" color="warning.main" fontWeight={500}>
              Scanned / no text
            </Typography>
          </Stack>
        )}
      </Box>

      {onRemove && (
        <IconButton
          size="small"
          aria-label={`Remove ${item.filename}`}
          disabled={disabled}
          onClick={() => onRemove(item.localId)}
          sx={{ flexShrink: 0, p: 0.25 }}
        >
          <CloseIcon sx={{ fontSize: 15 }} />
        </IconButton>
      )}
    </Box>
  );
}

/**
 * Render uploaded and in-progress image thumbnails and PDF chips above the Composer input.
 */
export function AttachmentDraftStrip({
  attachments,
  onRemove,
  disabled = false,
}: AttachmentDraftStripProps) {
  if (attachments.length === 0) {
    return null;
  }

  return (
    <Box
      data-testid="attachment-draft-strip"
      sx={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 1,
        mb: 1.25,
      }}
    >
      {attachments.map((item) =>
        item.kind === "image" ? (
          <ImageDraftTile
            key={item.localId}
            item={item}
            onRemove={onRemove}
            disabled={disabled}
          />
        ) : (
          <PdfDraftChip
            key={item.localId}
            item={item}
            onRemove={onRemove}
            disabled={disabled}
          />
        ),
      )}
    </Box>
  );
}
