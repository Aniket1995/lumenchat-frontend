/**
 * Rich image and inline SVG diagram renderer with `DOMPurify` SVG sanitization
 * and strict URL scheme allowlisting.
 */

import { useMemo } from "react";
import DOMPurify from "dompurify";
import { Box, Paper, Typography } from "@mui/material";
import type { ImagePayload } from "../../types/rich";
import { isSafeImageUrl } from "../../utils/safeUrls";

/** Props accepted by `ImageBlock`. */
export interface ImageBlockProps {
  payload: ImagePayload;
}

/**
 * Render a themed card containing a `DOMPurify`-sanitized inline SVG diagram
 * or an allowlisted raster image URL with optional caption.
 */
export function ImageBlock({ payload }: ImageBlockProps) {
  const rawSvg = payload.svg?.trim() ?? "";
  const rawUrl = payload.url?.trim() ?? "";

  const sanitizedSvg = useMemo(() => {
    if (!rawSvg) {
      return "";
    }
    // WHY: Inline SVG diagrams from LLM tool calls can embed `<script>`,
    // `<foreignObject>`, or inline `on*` event handlers; strip all active
    // execution vectors while keeping safe vector geometry intact.
    return DOMPurify.sanitize(rawSvg, {
      USE_PROFILES: { svg: true, svgFilters: false },
      FORBID_TAGS: ["script", "foreignObject"],
      FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover"],
    });
  }, [rawSvg]);

  const isUrlSafe = rawUrl.length > 0 && isSafeImageUrl(rawUrl);

  const renderGraphic = () => {
    if (rawSvg) {
      if (!sanitizedSvg.trim()) {
        return (
          <Typography variant="body2" color="text.secondary">
            Unable to render diagram
          </Typography>
        );
      }
      return (
        <Box
          role="img"
          aria-label={payload.alt}
          data-testid="image-block-svg"
          dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
          sx={{
            width: "100%",
            display: "flex",
            justifyContent: "center",
            "& svg": {
              maxWidth: "100%",
              height: "auto",
              display: "block",
            },
          }}
        />
      );
    }

    if (rawUrl) {
      if (!isUrlSafe) {
        return (
          <Typography variant="body2" color="text.secondary">
            Blocked unsafe image URL
          </Typography>
        );
      }
      return (
        <Box
          component="img"
          src={rawUrl}
          alt={payload.alt}
          loading="lazy"
          sx={{
            maxWidth: "100%",
            height: "auto",
            display: "block",
            borderRadius: 1.5,
            mx: "auto",
          }}
        />
      );
    }

    return (
      <Typography variant="body2" color="text.secondary">
        No image content available
      </Typography>
    );
  };

  return (
    <Paper
      variant="outlined"
      data-testid="image-block"
      sx={{
        p: 1.5,
        borderRadius: 2,
        bgcolor: "background.paper",
        overflow: "hidden",
      }}
    >
      {renderGraphic()}
      {payload.caption && payload.caption.trim().length > 0 && (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: "block", mt: 1, textAlign: "center" }}
        >
          {payload.caption}
        </Typography>
      )}
    </Paper>
  );
}
