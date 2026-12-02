import { cloneElement, isValidElement, type ReactElement } from "react";
import { ThemeProvider } from "@mui/material";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  ChartBlock,
  isValidChartPayload,
  normalizeChartPayload,
} from "../../../src/components/rich/ChartBlock";
import { buildLumenTheme } from "../../../src/theme/palette";
import type { ChartPayload } from "../../../src/types/rich";

vi.mock("recharts", async () => {
  const actual = await vi.importActual<typeof import("recharts")>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactElement }) => (
      <div data-testid="mock-responsive-container" style={{ width: 600, height: 300 }}>
        {isValidElement(children)
          ? cloneElement(children as ReactElement<{ width?: number; height?: number }>, {
              width: 600,
              height: 300,
            })
          : children}
      </div>
    ),
  };
});

function renderChart(payload: unknown, mode: "dark" | "light" = "dark") {
  return render(
    <ThemeProvider theme={buildLumenTheme(mode)}>
      <ChartBlock payload={payload} />
    </ThemeProvider>,
  );
}

const SAMPLE_DATA = [
  { service: "FastAPI", p50: 12, p95: 28 },
  { service: "Redis", p50: 2, p95: 6 },
  { service: "Postgres", p50: 8, p95: 19 },
];

const SAMPLE_SERIES = [
  { key: "p50", label: "p50 (ms)", color: "#10a37f" },
  { key: "p95", label: "p95 (ms)", color: "#6366f1" },
];

describe("ChartBlock", () => {
  it.each<ChartPayload["chart_type"]>(["bar", "line", "area", "pie"])(
    "renders Recharts %s chart with title and SVG surface",
    (chartType) => {
      const payload: ChartPayload = {
        chart_type: chartType,
        title: `Latency (${chartType})`,
        x_key: "service",
        series: chartType === "pie" ? [SAMPLE_SERIES[0]!] : SAMPLE_SERIES,
        data: SAMPLE_DATA,
      };

      const { container } = renderChart(payload);

      expect(screen.getByTestId("chart-block")).toBeInTheDocument();
      expect(screen.getByText(`Latency (${chartType})`)).toBeInTheDocument();
      expect(container.querySelector(".recharts-wrapper svg")).not.toBeNull();
    },
  );

  it("validates payloads with isValidChartPayload and falls back to JSON CodeBlock when malformed or empty", () => {
    expect(
      isValidChartPayload({
        chart_type: "bar",
        title: "Valid",
        x_key: "service",
        series: SAMPLE_SERIES,
        data: SAMPLE_DATA,
      }),
    ).toBe(true);

    expect(isValidChartPayload(null)).toBe(false);
    expect(
      isValidChartPayload({
        chart_type: "radar",
        title: "Unsupported",
        x_key: "service",
        series: SAMPLE_SERIES,
        data: SAMPLE_DATA,
      }),
    ).toBe(false);

    const malformed = {
      chart_type: "bar",
      title: "Empty Data Chart",
      x_key: "service",
      series: SAMPLE_SERIES,
      data: [],
    };
    renderChart(malformed, "light");

    expect(screen.queryByTestId("chart-block")).not.toBeInTheDocument();
    expect(screen.getByTestId("code-block")).toBeInTheDocument();
    expect(screen.getByText("json")).toBeInTheDocument();
    expect(screen.getByText(/Empty Data Chart/)).toBeInTheDocument();
  });

  it("normalizes LLM row-key drift (x_key/data) and falls back to JSON when no numeric series points exist", () => {
    const drifted = {
      chart_type: "bar" as const,
      title: "Sample Latency Comparison",
      x_key: "Model",
      series: [{ key: "Latency (ms)", label: "Latency (ms)", color: "#ff9900" }],
      data: [
        { x_key: "FastAPI", data: 50 },
        { x_key: "Redis", data: "15" },
      ],
    };

    const normalized = normalizeChartPayload(drifted);
    expect(normalized?.data).toEqual([
      { x_key: "FastAPI", data: 50, Model: "FastAPI", "Latency (ms)": 50 },
      { x_key: "Redis", data: "15", Model: "Redis", "Latency (ms)": 15 },
    ]);

    renderChart(drifted);
    expect(screen.getByTestId("chart-block")).toBeInTheDocument();
    expect(screen.getByText("Sample Latency Comparison")).toBeInTheDocument();

    renderChart({
      chart_type: "bar",
      title: "Unplotable Chart",
      x_key: "Model",
      series: [{ key: "Latency (ms)", label: "Latency (ms)" }],
      data: [{ Model: "FastAPI" }],
    });
    expect(screen.getByText(/Unplotable Chart/)).toBeInTheDocument();
    expect(screen.getByTestId("code-block")).toBeInTheDocument();
  });

  it("unpacks nested per-row series arrays emitted by local LLMs into flat Recharts rows", () => {
    const nestedPayload = {
      chart_type: "bar",
      title: "Monolith vs Microservices",
      x_key: "Metric",
      data: [
        {
          x_key: "Development Speed",
          series: [
            { key: "Modular Monolith", label: "Fast" },
            { key: "Microservices", label: "Slow" },
          ],
          data: [10, 3],
        },
        {
          x_key: "Scalability",
          series: [
            { key: "Modular Monolith", label: "Moderate" },
            { key: "Microservices", label: "High" },
          ],
          data: [5, 9],
        },
      ],
    };

    const normalized = normalizeChartPayload(nestedPayload);
    expect(normalized?.series.map((s) => s.key)).toEqual([
      "Modular Monolith",
      "Microservices",
    ]);
    expect(normalized?.data).toEqual([
      { Metric: "Development Speed", "Modular Monolith": 10, Microservices: 3 },
      { Metric: "Scalability", "Modular Monolith": 5, Microservices: 9 },
    ]);

    renderChart(nestedPayload);
    expect(screen.getByTestId("chart-block")).toBeInTheDocument();
    expect(screen.getByText("Monolith vs Microservices")).toBeInTheDocument();
  });
});
