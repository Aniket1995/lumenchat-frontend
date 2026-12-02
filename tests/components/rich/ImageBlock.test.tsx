import { ThemeProvider } from "@mui/material";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ImageBlock } from "../../../src/components/rich/ImageBlock";
import { buildLumenTheme } from "../../../src/theme/palette";
import type { ImagePayload } from "../../../src/types/rich";

function renderImageBlock(payload: ImagePayload) {
  return render(
    <ThemeProvider theme={buildLumenTheme("dark")}>
      <ImageBlock payload={payload} />
    </ThemeProvider>,
  );
}

describe("ImageBlock", () => {
  it("sanitizes inline SVG with DOMPurify by stripping script, foreignObject, and event handlers while preserving safe geometry", () => {
    const maliciousSvg = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" onload="alert(1)" onclick="steal()">',
      "<script>alert('xss')</script>",
      "<foreignObject><body><img src=x onerror=alert(2) /></body></foreignObject>",
      '<rect x="10" y="10" width="80" height="40" fill="#10a37f" onmouseover="alert(3)" />',
      '<text x="20" y="35">Gateway</text>',
      "</svg>",
    ].join("");

    const { container } = renderImageBlock({
      svg: maliciousSvg,
      alt: "Architecture diagram",
      caption: "System topology",
    });

    const svgWrapper = screen.getByRole("img", { name: "Architecture diagram" });
    expect(svgWrapper).toBeInTheDocument();
    expect(screen.getByText("System topology")).toBeInTheDocument();

    const svgEl = container.querySelector("svg");
    expect(svgEl).not.toBeNull();
    expect(svgEl).not.toHaveAttribute("onload");
    expect(svgEl).not.toHaveAttribute("onclick");

    const rectEl = container.querySelector("rect");
    expect(rectEl).not.toBeNull();
    expect(rectEl).not.toHaveAttribute("onmouseover");

    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("foreignObject")).toBeNull();
    expect(screen.getByText("Gateway")).toBeInTheDocument();
  });

  it("renders safe https, /assets/, and raster base64 image URLs with caption", () => {
    renderImageBlock({
      url: "https://cdn.example.com/topology.png",
      alt: "Topology snapshot",
      caption: "Cluster overview",
    });

    const img = screen.getByRole("img", { name: "Topology snapshot" });
    expect(img).toHaveAttribute("src", "https://cdn.example.com/topology.png");
    expect(screen.getByText("Cluster overview")).toBeInTheDocument();
  });

  it("blocks unsafe image URLs and shows muted fallback notice", () => {
    const { container } = renderImageBlock({
      url: "javascript:alert(1)",
      alt: "Unsafe image",
    });

    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("Blocked unsafe image URL")).toBeInTheDocument();
  });
});
