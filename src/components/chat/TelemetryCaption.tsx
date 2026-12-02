/**
 * Muted telemetry and stop-status caption rendered beneath Zone 2 assistant responses.
 *
 * Displays `TTFT`, `tokens/sec`, `cache_status`, and a clear "Generation stopped"
 * badge when a user stops generation before any content is produced.
 */

import StopCircleOutlinedIcon from "@mui/icons-material/StopCircleOutlined";
import { Chip, Stack, Typography } from "@mui/material";
import type { SSETokenUsage } from "../../types/rich";

/** Props accepted by `TelemetryCaption`. */
export interface TelemetryCaptionProps {
  usage?: SSETokenUsage | Record<string, unknown> | null;
  isStopped?: boolean;
  isEmptyContent?: boolean;
}

interface ParsedUsage {
  ttft_ms: number;
  tokens_per_sec: number;
  cache_status: string;
}

function parseTokenUsage(
  usage: SSETokenUsage | Record<string, unknown> | null | undefined,
): ParsedUsage | null {
  if (!usage || typeof usage !== "object") {
    return null;
  }

  const record = usage as Record<string, unknown>;
  if (
    typeof record.ttft_ms !== "number" ||
    typeof record.tokens_per_sec !== "number" ||
    typeof record.cache_status !== "string"
  ) {
    return null;
  }

  return {
    ttft_ms: record.ttft_ms,
    tokens_per_sec: record.tokens_per_sec,
    cache_status: record.cache_status,
  };
}

/**
 * Render generation-stopped indicators and latency/throughput telemetry.
 */
export function TelemetryCaption({
  usage = null,
  isStopped = false,
  isEmptyContent = false,
}: TelemetryCaptionProps) {
  const parsed = parseTokenUsage(usage);

  if (!isStopped && !parsed) {
    return null;
  }

  return (
    <Stack
      direction="row"
      alignItems="center"
      spacing={1}
      sx={{ mt: 1, flexWrap: "wrap", rowGap: 0.5 }}
    >
      {isStopped && isEmptyContent && (
        <Chip
          icon={<StopCircleOutlinedIcon sx={{ fontSize: 15 }} />}
          label="Generation stopped"
          size="small"
          variant="outlined"
          sx={{
            height: 24,
            fontSize: "0.74rem",
            color: "text.secondary",
            borderColor: "divider",
          }}
        />
      )}

      {isStopped && !isEmptyContent && (
        <Typography variant="caption" color="text.secondary" fontStyle="italic">
          Stopped
        </Typography>
      )}

      {parsed && (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ fontSize: "0.74rem", letterSpacing: "0.01em" }}
        >
          {`TTFT: ${parsed.ttft_ms}ms · ${parsed.tokens_per_sec.toFixed(1)} tok/s · Cache: ${parsed.cache_status}`}
        </Typography>
      )}
    </Stack>
  );
}
