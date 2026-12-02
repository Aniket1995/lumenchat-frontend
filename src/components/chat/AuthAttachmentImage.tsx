/**
 * Authenticated image attachment thumbnail that fetches binary content via the
 * Bearer HTTP client, manages its `ObjectURL` lifecycle, and opens a lightbox.
 */

import { useEffect, useState, type KeyboardEvent } from "react";
import BrokenImageOutlinedIcon from "@mui/icons-material/BrokenImageOutlined";
import { Box, Skeleton, Stack, Typography } from "@mui/material";
import { fetchAttachmentBlob } from "../../api/attachments";
import type { AttachmentOut } from "../../types/chat";
import { ImageLightboxDialog } from "./ImageLightboxDialog";

/** Props accepted by `AuthAttachmentImage`. */
export interface AuthAttachmentImageProps {
  attachment: AttachmentOut;
  maxHeight?: number;
}

/**
 * Fetch and display a persisted image attachment using an authenticated Blob
 * `ObjectURL` with loading skeleton, error fallback, and lightbox zoom.
 */
export function AuthAttachmentImage({
  attachment,
  maxHeight = 220,
}: AuthAttachmentImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let isActive = true;
    let createdObjectUrl: string | null = null;

    setObjectUrl(null);
    setIsLoading(true);
    setHasError(false);
    setLightboxOpen(false);

    void fetchAttachmentBlob(attachment.id, controller.signal)
      .then(({ blob }) => {
        if (!isActive || controller.signal.aborted) {
          return;
        }
        // WHY: `<img>` tags cannot attach the `Authorization: Bearer` header, so
        // binary bytes are fetched via `fetchAttachmentBlob` and bound to a local
        // ObjectURL that is revoked when the attachment changes or unmounts.
        if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
          setHasError(true);
          setIsLoading(false);
          return;
        }
        createdObjectUrl = URL.createObjectURL(blob);
        setObjectUrl(createdObjectUrl);
        setIsLoading(false);
      })
      .catch(() => {
        if (!isActive || controller.signal.aborted) {
          return;
        }
        setHasError(true);
        setIsLoading(false);
      });

    return () => {
      isActive = false;
      controller.abort();
      if (
        createdObjectUrl &&
        typeof URL !== "undefined" &&
        typeof URL.revokeObjectURL === "function"
      ) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [attachment.id]);

  const handleOpenKeyDown = (event: KeyboardEvent<HTMLImageElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setLightboxOpen(true);
    }
  };

  if (isLoading) {
    return (
      <Skeleton
        variant="rounded"
        width={200}
        height={Math.min(maxHeight, 150)}
        aria-label={`Loading ${attachment.filename}`}
        sx={{ borderRadius: 2 }}
      />
    );
  }

  if (hasError || !objectUrl) {
    return (
      <Stack
        direction="row"
        alignItems="center"
        spacing={1}
        data-testid={`attachment-image-error-${attachment.id}`}
        sx={{
          px: 1.5,
          py: 1,
          borderRadius: 2,
          border: 1,
          borderColor: "divider",
          bgcolor: "background.paper",
        }}
      >
        <BrokenImageOutlinedIcon fontSize="small" color="action" />
        <Typography variant="caption" color="text.secondary" noWrap>
          Failed to load {attachment.filename}
        </Typography>
      </Stack>
    );
  }

  return (
    <>
      <Box
        component="img"
        src={objectUrl}
        alt={attachment.filename}
        tabIndex={0}
        onClick={() => setLightboxOpen(true)}
        onKeyDown={handleOpenKeyDown}
        sx={{
          maxHeight,
          maxWidth: "100%",
          width: "auto",
          borderRadius: 2,
          objectFit: "cover",
          cursor: "pointer",
          display: "block",
          border: 1,
          borderColor: "divider",
        }}
      />

      <ImageLightboxDialog
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        objectUrl={objectUrl}
        filename={attachment.filename}
        width={attachment.width}
        height={attachment.height}
      />
    </>
  );
}
