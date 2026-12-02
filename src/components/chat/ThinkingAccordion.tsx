/**
 * Zone 1 Reasoning & Tool Execution container displayed separately above
 * assistant response text.
 *
 * Streams live pulsing "Thinking…" elapsed timing and ordered tool steps
 * (`Running` -> `Done · Xms`) during SSE generation, collapsing cleanly into
 * a toggleable summary header once response tokens arrive or on reload.
 */

import { useEffect, useState } from "react";
import BuildOutlinedIcon from "@mui/icons-material/BuildOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import PsychologyIcon from "@mui/icons-material/Psychology";
import {
  Box,
  Button,
  Chip,
  Collapse,
  Stack,
  Typography,
  keyframes,
} from "@mui/material";
import type { ToolStep } from "../../stores/chatStreamStore";

const pulseAnimation = keyframes`
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(0.82); }
`;

/** Props accepted by `ThinkingAccordion`. */
export interface ThinkingAccordionProps {
  thinkingText: string | null;
  toolSteps?: readonly ToolStep[];
  isThinkingActive?: boolean;
  startedAt?: number | null;
  durationMs?: number | null;
  defaultExpanded?: boolean;
}

function formatThinkingHeader(params: {
  isActive: boolean;
  liveElapsedMs: number | null;
  durationMs: number | null | undefined;
  toolCount: number;
}): string {
  const { isActive, liveElapsedMs, durationMs, toolCount } = params;

  if (isActive) {
    if (liveElapsedMs !== null) {
      return `Thinking… ${(liveElapsedMs / 1000).toFixed(1)}s`;
    }
    return "Thinking…";
  }

  const hasDuration = durationMs !== null && durationMs !== undefined;
  const durationPart = hasDuration ? `${(durationMs / 1000).toFixed(1)}s` : null;
  const actionPart =
    toolCount > 0 ? `${toolCount} ${toolCount === 1 ? "action" : "actions"}` : null;

  if (durationPart && actionPart) {
    return `Thought for ${durationPart} · ${actionPart}`;
  }
  if (durationPart) {
    return `Thought for ${durationPart}`;
  }
  if (actionPart) {
    return `Used ${toolCount} tool ${toolCount === 1 ? "action" : "actions"}`;
  }

  // WHY: Persisted `MessageOut` rows from reload or Sync turns carry `thinking`
  // without backend-persisted duration or tool step counts, so fall back cleanly.
  return "Thought process";
}

/**
 * Collapsible Zone 1 container rendering model reasoning text and tool steps.
 */
export function ThinkingAccordion({
  thinkingText,
  toolSteps = [],
  isThinkingActive = false,
  startedAt = null,
  durationMs = null,
  defaultExpanded,
}: ThinkingAccordionProps) {
  const hasRunningTool = toolSteps.some((step) => step.status === "running");
  const isActive = isThinkingActive || hasRunningTool;

  const [expanded, setExpanded] = useState<boolean>(defaultExpanded ?? isActive);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (defaultExpanded === undefined && isActive) {
      setExpanded(true);
    }
  }, [defaultExpanded, isActive]);

  useEffect(() => {
    if (!isActive || startedAt === null) {
      return;
    }
    setNowMs(Date.now());
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 100);
    return () => window.clearInterval(intervalId);
  }, [isActive, startedAt]);

  const liveElapsedMs =
    isActive && startedAt !== null ? Math.max(0, nowMs - startedAt) : null;

  const headerLabel = formatThinkingHeader({
    isActive,
    liveElapsedMs,
    durationMs,
    toolCount: toolSteps.length,
  });

  const hasBodyContent = Boolean(thinkingText && thinkingText.length > 0) || toolSteps.length > 0;

  return (
    <Box
      data-testid="thinking-accordion"
      aria-label="Model thinking and actions"
      sx={{
        mt: 0.75,
        mb: 1.25,
        border: 1,
        borderColor: isActive ? "secondary.main" : "divider",
        borderRadius: 2,
        bgcolor: "background.paper",
        px: 1.5,
        py: 0.75,
        transition: "border-color 150ms ease",
      }}
    >
      <Button
        size="small"
        color="inherit"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        startIcon={
          <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
            {isActive && (
              <Box
                component="span"
                data-testid="thinking-pulse-dot"
                sx={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  bgcolor: "secondary.main",
                  animation: `${pulseAnimation} 1.3s ease-in-out infinite`,
                }}
              />
            )}
            <PsychologyIcon fontSize="small" color="secondary" />
          </Box>
        }
        endIcon={expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
        sx={{
          px: 0.5,
          py: 0.25,
          fontSize: "0.8rem",
          fontWeight: 600,
          color: isActive ? "text.primary" : "text.secondary",
          justifyContent: "flex-start",
        }}
      >
        {headerLabel}
      </Button>

      <Collapse in={expanded}>
        {hasBodyContent && (
          <Stack spacing={1.25} sx={{ mt: 1, pb: 0.5 }}>
            {toolSteps.length > 0 && (
              <Stack direction="row" spacing={0.75} sx={{ flexWrap: "wrap", rowGap: 0.75 }}>
                {toolSteps.map((step) => {
                  const isDone = step.status === "done";
                  const chipLabel = isDone
                    ? step.latencyMs !== undefined
                      ? `${step.name} · ${step.latencyMs}ms`
                      : `${step.name} · Done`
                    : `${step.name} · Running`;

                  return (
                    <Chip
                      key={step.id}
                      size="small"
                      icon={
                        isDone ? (
                          <CheckCircleOutlineIcon sx={{ fontSize: 14 }} />
                        ) : (
                          <BuildOutlinedIcon sx={{ fontSize: 14 }} />
                        )
                      }
                      label={chipLabel}
                      color={isDone ? "success" : "secondary"}
                      variant="outlined"
                      sx={{ height: 24, fontSize: "0.74rem" }}
                    />
                  );
                })}
              </Stack>
            )}

            {thinkingText && thinkingText.length > 0 && (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                  fontSize: "0.85rem",
                  lineHeight: 1.55,
                  pl: 0.5,
                  borderLeft: 2,
                  borderColor: "divider",
                }}
              >
                {thinkingText}
              </Typography>
            )}
          </Stack>
        )}
      </Collapse>
    </Box>
  );
}
