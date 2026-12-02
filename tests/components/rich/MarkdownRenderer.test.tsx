import { ThemeProvider } from "@mui/material";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MarkdownRenderer } from "../../../src/components/rich/MarkdownRenderer";
import { useUiStore } from "../../../src/stores/uiStore";
import { buildLumenTheme } from "../../../src/theme/palette";

function renderMarkdown(content: string, mode: "dark" | "light" = "dark") {
  return render(
    <ThemeProvider theme={buildLumenTheme(mode)}>
      <MarkdownRenderer content={content} />
    </ThemeProvider>,
  );
}

describe("MarkdownRenderer & CodeBlock", () => {
  beforeEach(() => {
    useUiStore.getState().closeSnackbar();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("renders GFM tables inside a scrollable container, task checklists, blockquotes, and strikethrough", () => {
    const md = [
      "> Architectural note",
      "",
      "| Service | Latency |",
      "| :--- | ---: |",
      "| FastAPI | 12ms |",
      "| Redis | 2ms |",
      "",
      "- [x] Completed step",
      "- [ ] Pending step",
      "",
      "~~Deprecated endpoint~~",
    ].join("\n");

    const { container } = renderMarkdown(md);

    const table = screen.getByRole("table");
    expect(table).toBeInTheDocument();
    expect(screen.getByText("FastAPI")).toBeInTheDocument();
    expect(screen.getByText("12ms")).toBeInTheDocument();

    const tableContainer = table.closest(".MuiTableContainer-root");
    expect(tableContainer).not.toBeNull();
    expect(tableContainer).toHaveStyle({ overflowX: "auto" });

    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(2);
    expect(checkboxes[0]).toBeChecked();
    expect(checkboxes[0]).toBeDisabled();
    expect(checkboxes[1]).not.toBeChecked();

    expect(container.querySelector("blockquote")).toHaveTextContent(
      "Architectural note",
    );
    expect(container.querySelector("del")).toHaveTextContent("Deprecated endpoint");
  });

  it("renders syntax-highlighted CodeBlock with Copy Code feedback, Snackbar, and light/dark mode attribute", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const md = [
      "```python",
      "def greet(name: str) -> str:",
      '    return f"Hello {name}"',
      "```",
    ].join("\n");

    const { container, rerender } = renderMarkdown(md, "dark");

    const colorRoot = container.querySelector('[data-color-mode="dark"]');
    expect(colorRoot).not.toBeNull();
    expect(screen.getByText("python")).toBeInTheDocument();
    expect(container.querySelector(".hljs-keyword")).not.toBeNull();

    vi.useFakeTimers();
    const copyBtn = screen.getByRole("button", { name: "Copy Code" });
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(writeTextMock).toHaveBeenCalledWith(
      'def greet(name: str) -> str:\n    return f"Hello {name}"',
    );
    expect(screen.getByText("Copied")).toBeInTheDocument();
    expect(useUiStore.getState().snackbar).toEqual({
      open: true,
      message: "Code copied to clipboard",
      severity: "success",
    });

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText("Copy Code")).toBeInTheDocument();

    vi.useRealTimers();
    rerender(
      <ThemeProvider theme={buildLumenTheme("light")}>
        <MarkdownRenderer content={md} />
      </ThemeProvider>,
    );
    await waitFor(() => {
      expect(container.querySelector('[data-color-mode="light"]')).not.toBeNull();
    });
  });

  it("allows safe images and links while stripping unsafe schemes and raw HTML XSS vectors", () => {
    const md = [
      "![Safe HTTPS](https://cdn.example.com/chart.png)",
      "![Safe Asset](/assets/diagram.png)",
      "![Safe Data](data:image/png;base64,iVBORw0KGgo=)",
      "![Bad JS](javascript:alert(1))",
      "![Bad HTTP](http://insecure.example.com/pic.png)",
      "![Bad SVG](data:image/svg+xml;base64,PHN2Zz4=)",
      "![Bad HTML](data:text/html,<script>alert(1)</script>)",
      "",
      "[Safe Link](https://lumenchat.dev)",
      "[Unsafe JS Link](javascript:alert(1))",
      "[Unsafe HTTP Link](http://example.com)",
      "",
      '<script>alert("xss")</script>',
      '<svg onload="alert(1)"><rect width="10" height="10" /></svg>',
      '<iframe src="https://evil.example.com"></iframe>',
      "<style>body { display: none; }</style>",
    ].join("\n");

    const { container } = renderMarkdown(md);

    const renderedImages = container.querySelectorAll("img");
    expect(renderedImages).toHaveLength(3);
    expect(renderedImages[0]).toHaveAttribute(
      "src",
      "https://cdn.example.com/chart.png",
    );
    expect(renderedImages[1]).toHaveAttribute("src", "/assets/diagram.png");
    expect(renderedImages[2]).toHaveAttribute(
      "src",
      "data:image/png;base64,iVBORw0KGgo=",
    );

    const safeLink = screen.getByRole("link", { name: "Safe Link" });
    expect(safeLink).toHaveAttribute("href", "https://lumenchat.dev");
    expect(safeLink).toHaveAttribute("target", "_blank");
    expect(safeLink).toHaveAttribute("rel", "noopener noreferrer");

    expect(
      screen.queryByRole("link", { name: "Unsafe JS Link" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Unsafe HTTP Link" }),
    ).not.toBeInTheDocument();

    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("svg")).toBeNull();
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("style")).toBeNull();
  });
});
