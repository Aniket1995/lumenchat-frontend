/**
 * Empty chat welcome hero and 4 clickable starter prompt cards for `/chat`.
 */

import AnalyticsOutlinedIcon from "@mui/icons-material/AnalyticsOutlined";
import ArchitectureOutlinedIcon from "@mui/icons-material/ArchitectureOutlined";
import BugReportOutlinedIcon from "@mui/icons-material/BugReportOutlined";
import CodeOutlinedIcon from "@mui/icons-material/CodeOutlined";
import { Box, Card, CardActionArea, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";
import { LumenBrandMark } from "../common/LumenBrandMark";

interface StarterPrompt {
  id: string;
  title: string;
  description: string;
  prompt: string;
  icon: ReactNode;
}

const STARTER_PROMPTS: readonly StarterPrompt[] = [
  {
    id: "architecture",
    title: "Architecture Summary",
    description: "Outline a scalable microservices architecture with trade-offs.",
    prompt:
      "Summarize the key trade-offs between a modular monolith and event-driven microservices for a multi-tenant AI chat platform.",
    icon: <ArchitectureOutlinedIcon fontSize="small" color="primary" />,
  },
  {
    id: "code-review",
    title: "Code Review & Refactor",
    description: "Spot concurrency bugs and suggest cleaner TypeScript patterns.",
    prompt:
      "Review my async fetch retry wrapper for race conditions, AbortController cleanup, and strict TypeScript typing improvements.",
    icon: <CodeOutlinedIcon fontSize="small" color="secondary" />,
  },
  {
    id: "data-chart",
    title: "Data Chart & Metrics",
    description: "Visualize latency percentiles and throughput across services.",
    prompt:
      "Compare p50, p95, and p99 inference latency across three model configurations and summarize the bottlenecks in a clear table.",
    icon: <AnalyticsOutlinedIcon fontSize="small" color="primary" />,
  },
  {
    id: "debugging",
    title: "Debugging Checklist",
    description: "Step-by-step triage for SSE streaming or auth token failures.",
    prompt:
      "Give me a systematic debugging checklist for diagnosing buffered SSE frames behind Nginx and intermittent HTTP 401 token errors.",
    icon: <BugReportOutlinedIcon fontSize="small" color="secondary" />,
  },
];

/** Props accepted by `EmptyStatePrompts`. */
export interface EmptyStatePromptsProps {
  onSelectPrompt: (prompt: string) => void;
}

/**
 * Centered LumenChat welcome hero with starter prompt cards populating the Composer.
 */
export function EmptyStatePrompts({ onSelectPrompt }: EmptyStatePromptsProps) {
  return (
    <Box
      sx={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        maxWidth: 820,
        mx: "auto",
        px: { xs: 2, sm: 3 },
        py: 4,
      }}
    >
      <Stack alignItems="center" spacing={1.5} sx={{ mb: 4, textAlign: "center" }}>
        <LumenBrandMark size={48} iconSize="medium" />
        <Typography variant="h5" component="h1">
          Welcome to LumenChat
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 480 }}>
          Ask anything, explore system designs, analyze metrics, or pick a starter prompt
          below to begin.
        </Typography>
      </Stack>

      <Box
        sx={{
          width: "100%",
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
          gap: 1.5,
        }}
      >
        {STARTER_PROMPTS.map((item) => (
          <Card
            key={item.id}
            elevation={0}
            sx={{
              bgcolor: "background.paper",
              transition: "border-color 150ms ease, transform 150ms ease",
              "&:hover": {
                borderColor: "primary.main",
                transform: "translateY(-1px)",
              },
            }}
          >
            <CardActionArea
              onClick={() => onSelectPrompt(item.prompt)}
              sx={{ p: 2, height: "100%", alignItems: "flex-start" }}
            >
              <Stack spacing={0.75}>
                <Stack direction="row" alignItems="center" spacing={1}>
                  {item.icon}
                  <Typography variant="subtitle2" fontWeight={600}>
                    {item.title}
                  </Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.45 }}>
                  {item.description}
                </Typography>
              </Stack>
            </CardActionArea>
          </Card>
        ))}
      </Box>
    </Box>
  );
}
