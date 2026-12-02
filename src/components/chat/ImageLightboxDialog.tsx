/**
 * Full-resolution lightbox dialog for inspecting and downloading an image
 * attachment backed by an authenticated Blob ObjectURL.
 */

import CloseIcon from "@mui/icons-material/Close";
import DownloadIcon from "@mui/icons-material/Download";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import { triggerObjectUrlDownload } from "../../utils/blobDownload";

/** Props accepted by `ImageLightboxDialog`. */
export interface ImageLightboxDialogProps {
  open: boolean;
  onClose: () => void;
  objectUrl: string | null;
  filename: string;
  width?: number | null;
  height?: number | null;
}

/**
 * Render an enlarged modal view of an authenticated image attachment with
 * dimension metadata and a safe Blob download button.
 */
export function ImageLightboxDialog({
  open,
  onClose,
  objectUrl,
  filename,
  width = null,
  height = null,
}: ImageLightboxDialogProps) {
  const hasDimensions =
    typeof width === "number" &&
    width > 0 &&
    typeof height === "number" &&
    height > 0;
  const caption = hasDimensions ? `${filename} · ${width} × ${height}` : filename;

  const handleDownload = () => {
    if (!objectUrl) {
      return;
    }
    triggerObjectUrlDownload(objectUrl, filename, "attachment-image");
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      aria-labelledby="image-lightbox-title"
    >
      <DialogTitle
        id="image-lightbox-title"
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 2,
          py: 1.5,
          pr: 1.5,
        }}
      >
        <Typography variant="subtitle1" fontWeight={600} noWrap>
          {filename}
        </Typography>
        <IconButton aria-label="Close" size="small" onClick={onClose}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ p: 2, bgcolor: "background.default" }}>
        <Stack spacing={1.25} alignItems="center">
          {objectUrl && (
            <Box
              component="img"
              src={objectUrl}
              alt={filename}
              sx={{
                maxWidth: "100%",
                maxHeight: "75vh",
                objectFit: "contain",
                borderRadius: 1.5,
                display: "block",
              }}
            />
          )}
          <Typography variant="caption" color="text.secondary">
            {caption}
          </Typography>
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button
          variant="outlined"
          size="small"
          startIcon={<DownloadIcon />}
          disabled={!objectUrl}
          onClick={handleDownload}
        >
          Download
        </Button>
      </DialogActions>
    </Dialog>
  );
}
