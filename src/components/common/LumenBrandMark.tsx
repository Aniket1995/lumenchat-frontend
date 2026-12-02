/**
 * Reusable LumenChat gradient emblem icon mark.
 */

import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import { Box } from "@mui/material";

/** Props accepted by `LumenBrandMark`. */
export interface LumenBrandMarkProps {
  size?: number;
  iconSize?: "small" | "medium";
}

/**
 * Gradient LumenChat sparkle badge shared across sidebar, empty state, and hydration gate.
 */
export function LumenBrandMark({ size = 32, iconSize = "small" }: LumenBrandMarkProps) {
  return (
    <Box
      aria-hidden="true"
      sx={{
        width: size,
        height: size,
        borderRadius: Math.max(8, Math.round(size * 0.28)) + "px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        background: "linear-gradient(135deg, #10a37f 0%, #6366f1 100%)",
        color: "#ffffff",
      }}
    >
      <AutoAwesomeIcon fontSize={iconSize} />
    </Box>
  );
}
