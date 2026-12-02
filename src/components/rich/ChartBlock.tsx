/**
 * Interactive Recharts card rendering `bar`, `line`, `area`, and `pie`
 * payloads with runtime schema validation and JSON `CodeBlock` fallback.
 */

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Box, Paper, Typography, useTheme } from "@mui/material";
import type { ChartPayload } from "../../types/rich";
import { CodeBlock } from "./CodeBlock";

const SUPPORTED_CHART_TYPES = new Set(["bar", "line", "area", "pie"]);

const DEFAULT_SERIES_COLORS = [
  "#10a37f",
  "#6366f1",
  "#f59e0b",
  "#ec4899",
  "#06b6d4",
  "#8b5cf6",
] as const;

function resolveSeriesColor(seriesColor: string | undefined, index: number): string {
  if (seriesColor && seriesColor.trim().length > 0) {
    return seriesColor;
  }
  return DEFAULT_SERIES_COLORS[index % DEFAULT_SERIES_COLORS.length] ?? "#10a37f";
}

/**
 * Runtime type guard validating `ChartPayload` fields before passing data
 * into Recharts.
 *
 * // WHY: Streamed or persisted `chart` blocks from LLM output can arrive with
 * // empty `data`, missing `series`, or an unsupported `chart_type`; falling
 * // back to formatted JSON prevents Recharts runtime exceptions.
 */
export function isValidChartPayload(payload: unknown): payload is ChartPayload {
  if (typeof payload !== "object" || payload === null) {
    return false;
  }
  const record = payload as Record<string, unknown>;
  if (
    typeof record.chart_type !== "string" ||
    !SUPPORTED_CHART_TYPES.has(record.chart_type)
  ) {
    return false;
  }
  if (typeof record.title !== "string" || record.title.trim().length === 0) {
    return false;
  }
  if (typeof record.x_key !== "string" || record.x_key.trim().length === 0) {
    return false;
  }
  if (!Array.isArray(record.series) || record.series.length === 0) {
    return false;
  }
  for (const item of record.series) {
    if (typeof item !== "object" || item === null) {
      return false;
    }
    const seriesItem = item as Record<string, unknown>;
    if (
      typeof seriesItem.key !== "string" ||
      seriesItem.key.trim().length === 0 ||
      typeof seriesItem.label !== "string" ||
      seriesItem.label.trim().length === 0
    ) {
      return false;
    }
  }
  if (!Array.isArray(record.data) || record.data.length === 0) {
    return false;
  }
  for (const row of record.data) {
    if (typeof row !== "object" || row === null || Array.isArray(row)) {
      return false;
    }
  }
  return true;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

/**
 * Normalize minor LLM row-key drift inside `ChartPayload.data` and reject
 * payloads that still lack any plotable numeric data point.
 *
 * // WHY: Small local models (e.g. `gemma4:e2b`) occasionally emit schema field
 * // names inside each data row (such as `{ x_key: "Redis", data: 15 }`)
 * // instead of `{ [payload.x_key]: "Redis", [series[0].key]: 15 }`, which
 * // otherwise causes Recharts to render an empty grid with zero bars.
 */
export function normalizeChartPayload(payload: unknown): ChartPayload | null {
  if (!isValidChartPayload(payload)) {
    return null;
  }

  const primarySeriesKey = payload.series[0]?.key;
  let hasPlotablePoint = false;

  const normalizedData = payload.data.map((row) => {
    const nextRow: Record<string, unknown> = { ...row };

    if (nextRow[payload.x_key] === undefined) {
      const fallbackCategory =
        typeof row.x_key === "string"
          ? row.x_key
          : typeof row.label === "string"
            ? row.label
            : typeof row.name === "string"
              ? row.name
              : undefined;
      if (fallbackCategory !== undefined) {
        nextRow[payload.x_key] = fallbackCategory;
      }
    }

    let rowHasSeriesValue = false;
    for (const s of payload.series) {
      const numeric = toFiniteNumber(nextRow[s.key]);
      if (numeric !== null) {
        nextRow[s.key] = numeric;
        rowHasSeriesValue = true;
      }
    }

    if (!rowHasSeriesValue && primarySeriesKey) {
      const fallbackVal = toFiniteNumber(row.data ?? row.value ?? row.y);
      if (fallbackVal !== null) {
        nextRow[primarySeriesKey] = fallbackVal;
        rowHasSeriesValue = true;
      }
    }

    if (rowHasSeriesValue) {
      hasPlotablePoint = true;
    }
    return nextRow;
  });

  if (!hasPlotablePoint) {
    return null;
  }

  return {
    ...payload,
    data: normalizedData,
  };
}

/** Props accepted by `ChartBlock`. */
export interface ChartBlockProps {
  payload: ChartPayload | unknown;
}

/**
 * Render a themed Recharts visualization card or a JSON `CodeBlock` fallback
 * when `payload` is malformed or empty.
 */
export function ChartBlock({ payload }: ChartBlockProps) {
  const theme = useTheme();
  const normalizedPayload = normalizeChartPayload(payload);

  if (!normalizedPayload) {
    const fallbackJson = JSON.stringify(payload, null, 2) ?? "null";
    return <CodeBlock language="json" codeText={fallbackJson} />;
  }

  const axisColor = theme.palette.text.secondary;
  const gridStroke = theme.palette.divider;
  const tooltipContentStyle = {
    backgroundColor: theme.palette.background.paper,
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: 8,
    color: theme.palette.text.primary,
    fontSize: 12,
  };
  const tooltipLabelStyle = {
    color: theme.palette.text.primary,
    fontWeight: 600,
    marginBottom: 4,
  };
  const legendWrapperStyle = {
    color: theme.palette.text.secondary,
    fontSize: 12,
  };

  const renderChart = () => {
    switch (normalizedPayload.chart_type) {
      case "bar":
        return (
          <BarChart
            data={normalizedPayload.data}
            margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
            <XAxis
              dataKey={normalizedPayload.x_key}
              stroke={axisColor}
              tick={{ fill: axisColor, fontSize: 12 }}
            />
            <YAxis stroke={axisColor} tick={{ fill: axisColor, fontSize: 12 }} />
            <Tooltip
              contentStyle={tooltipContentStyle}
              labelStyle={tooltipLabelStyle}
            />
            <Legend wrapperStyle={legendWrapperStyle} />
            {normalizedPayload.series.map((s, idx) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.label}
                fill={resolveSeriesColor(s.color, idx)}
                radius={[4, 4, 0, 0]}
              />
            ))}
          </BarChart>
        );

      case "line":
        return (
          <LineChart
            data={normalizedPayload.data}
            margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
            <XAxis
              dataKey={normalizedPayload.x_key}
              stroke={axisColor}
              tick={{ fill: axisColor, fontSize: 12 }}
            />
            <YAxis stroke={axisColor} tick={{ fill: axisColor, fontSize: 12 }} />
            <Tooltip
              contentStyle={tooltipContentStyle}
              labelStyle={tooltipLabelStyle}
            />
            <Legend wrapperStyle={legendWrapperStyle} />
            {normalizedPayload.series.map((s, idx) => (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={resolveSeriesColor(s.color, idx)}
                strokeWidth={2}
                dot={{ r: 3 }}
                activeDot={{ r: 5 }}
              />
            ))}
          </LineChart>
        );

      case "area":
        return (
          <AreaChart
            data={normalizedPayload.data}
            margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
            <XAxis
              dataKey={normalizedPayload.x_key}
              stroke={axisColor}
              tick={{ fill: axisColor, fontSize: 12 }}
            />
            <YAxis stroke={axisColor} tick={{ fill: axisColor, fontSize: 12 }} />
            <Tooltip
              contentStyle={tooltipContentStyle}
              labelStyle={tooltipLabelStyle}
            />
            <Legend wrapperStyle={legendWrapperStyle} />
            {normalizedPayload.series.map((s, idx) => {
              const color = resolveSeriesColor(s.color, idx);
              return (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={color}
                  fill={color}
                  fillOpacity={0.22}
                  strokeWidth={2}
                />
              );
            })}
          </AreaChart>
        );

      case "pie": {
        const primarySeries = normalizedPayload.series[0];
        if (!primarySeries) {
          return <></>;
        }
        return (
          <PieChart>
            <Tooltip
              contentStyle={tooltipContentStyle}
              labelStyle={tooltipLabelStyle}
            />
            <Legend wrapperStyle={legendWrapperStyle} />
            <Pie
              data={normalizedPayload.data}
              dataKey={primarySeries.key}
              nameKey={normalizedPayload.x_key}
              cx="50%"
              cy="50%"
              outerRadius={95}
              label={{ fill: axisColor, fontSize: 12 }}
            >
              {normalizedPayload.data.map((_entry, idx) => (
                <Cell
                  key={`pie-cell-${idx}`}
                  fill={resolveSeriesColor(normalizedPayload.series[idx]?.color, idx)}
                />
              ))}
            </Pie>
          </PieChart>
        );
      }
    }
  };

  return (
    <Paper
      variant="outlined"
      data-testid="chart-block"
      sx={{
        p: 2,
        borderRadius: 2,
        bgcolor: "background.paper",
      }}
    >
      <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1.5 }}>
        {normalizedPayload.title}
      </Typography>
      <Box sx={{ width: "100%", height: 300 }}>
        <ResponsiveContainer width="100%" height={300}>
          {renderChart()}
        </ResponsiveContainer>
      </Box>
    </Paper>
  );
}
