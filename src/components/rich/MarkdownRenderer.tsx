/**
 * GFM Markdown renderer powered by `react-markdown`, `remark-gfm`,
 * `rehype-highlight`, and `rehype-sanitize` with strict XSS/URL allowlisting
 * and Material UI v6 Dark/Light themed components.
 */

import { isValidElement, useMemo, type ComponentProps, type ReactNode } from "react";
import ReactMarkdown, { type Components, type UrlTransform } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeSanitize, {
  defaultSchema,
  type Options as SanitizeSchema,
} from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import {
  Box,
  Divider,
  Link,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  useTheme,
} from "@mui/material";
import "../../theme/highlightTheme.css";
import { isSafeImageUrl, isSafeLinkUrl } from "../../utils/safeUrls";
import { CodeBlock } from "./CodeBlock";

/**
 * Extended `rehype-sanitize` schema allowing GFM tables, task checkboxes,
 * and `hljs*` / `language-*` syntax classes while stripping unsafe tags/schemes.
 *
 * // WHY: `rehype-highlight` runs prior to `rehype-sanitize` so highlighted
 * // `<span class="hljs-*">` tokens are preserved while raw `<svg>`, `<script>`,
 * // `<style>`, `<iframe>`, `on*` handlers, and unsafe URLs are strictly stripped.
 */
const MARKDOWN_SANITIZE_SCHEMA: SanitizeSchema = {
  ...defaultSchema,
  tagNames: (defaultSchema.tagNames ?? []).filter(
    (tag) =>
      tag !== "script" &&
      tag !== "style" &&
      tag !== "svg" &&
      tag !== "iframe",
  ),
  strip: ["script", "style", "svg", "iframe"],
  attributes: {
    ...defaultSchema.attributes,
    code: [["className", /^language-./, /^hljs/]],
    span: [["className", /^hljs/]],
    th: [...(defaultSchema.attributes?.th ?? []), "align"],
    td: [...(defaultSchema.attributes?.td ?? []), "align"],
    input: [["type", "checkbox"], ["disabled", true], "checked"],
  },
  protocols: {
    ...defaultSchema.protocols,
    href: ["https", "mailto"],
    src: ["https", "data"],
  },
};

const REMARK_PLUGINS: ComponentProps<typeof ReactMarkdown>["remarkPlugins"] = [
  remarkGfm,
];
const REHYPE_PLUGINS: ComponentProps<typeof ReactMarkdown>["rehypePlugins"] = [
  [rehypeHighlight, { plainText: ["text", "txt", "chart", "mermaid"] }],
  [rehypeSanitize, MARKDOWN_SANITIZE_SCHEMA],
];

const markdownUrlTransform: UrlTransform = (url, key, node) => {
  if (key === "src" || node.tagName === "img") {
    return isSafeImageUrl(url) ? url : "";
  }
  return isSafeLinkUrl(url) ? url : "";
};

function extractTextContent(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractTextContent).join("");
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractTextContent(node.props.children);
  }
  return "";
}

function extractLanguageFromClassName(className?: string): string | undefined {
  if (!className) {
    return undefined;
  }
  const match = /language-([a-zA-Z0-9_+-]+)/.exec(className);
  return match?.[1];
}

function normalizeTableAlign(
  align?: string,
): "left" | "center" | "right" | "justify" | undefined {
  if (
    align === "left" ||
    align === "center" ||
    align === "right" ||
    align === "justify"
  ) {
    return align;
  }
  return undefined;
}

/** Props accepted by `MarkdownRenderer`. */
export interface MarkdownRendererProps {
  content: string;
}

/**
 * Render sanitized GFM Markdown with syntax-highlighted `CodeBlock` cards,
 * horizontally scrollable MUI tables, task lists, and safe images/links.
 */
export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const components = useMemo<Components>(
    () => ({
      h1: ({ children }) => (
        <Typography variant="h5" component="h1" sx={{ mt: 2, mb: 1, fontWeight: 700 }}>
          {children}
        </Typography>
      ),
      h2: ({ children }) => (
        <Typography variant="h6" component="h2" sx={{ mt: 2, mb: 0.75, fontWeight: 700 }}>
          {children}
        </Typography>
      ),
      h3: ({ children }) => (
        <Typography
          variant="subtitle1"
          component="h3"
          sx={{ mt: 1.75, mb: 0.5, fontWeight: 700 }}
        >
          {children}
        </Typography>
      ),
      h4: ({ children }) => (
        <Typography
          variant="subtitle2"
          component="h4"
          sx={{ mt: 1.5, mb: 0.5, fontWeight: 700 }}
        >
          {children}
        </Typography>
      ),
      p: ({ children }) => (
        <Typography
          variant="body1"
          component="p"
          sx={{ my: 1, lineHeight: 1.65, wordBreak: "break-word" }}
        >
          {children}
        </Typography>
      ),
      a: ({ href, children }) => {
        if (!href || !isSafeLinkUrl(href)) {
          return <span>{children}</span>;
        }
        return (
          <Link
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            underline="hover"
            color="primary.main"
          >
            {children}
          </Link>
        );
      },
      img: ({ src, alt }) => {
        if (!src || !isSafeImageUrl(src)) {
          return null;
        }
        return (
          <Box
            component="img"
            src={src}
            alt={alt ?? ""}
            loading="lazy"
            sx={{
              maxWidth: "100%",
              height: "auto",
              borderRadius: 1.5,
              border: 1,
              borderColor: "divider",
              display: "block",
              my: 1.25,
            }}
          />
        );
      },
      blockquote: ({ children }) => (
        <Box
          component="blockquote"
          sx={{
            m: 0,
            my: 1.5,
            pl: 2,
            pr: 1.5,
            py: 0.5,
            borderLeft: 3,
            borderColor: "primary.main",
            color: "text.secondary",
            bgcolor: isDark
              ? "rgba(16, 163, 127, 0.08)"
              : "rgba(16, 163, 127, 0.06)",
            borderRadius: "0 8px 8px 0",
          }}
        >
          {children}
        </Box>
      ),
      ul: ({ children, className }) => {
        const isTaskList = className?.includes("contains-task-list");
        return (
          <Box
            component="ul"
            className={className}
            sx={{
              my: 1,
              pl: isTaskList ? 1 : 3,
              listStyleType: isTaskList ? "none" : "disc",
              "& li": { my: 0.35, lineHeight: 1.6 },
            }}
          >
            {children}
          </Box>
        );
      },
      ol: ({ children }) => (
        <Box
          component="ol"
          sx={{
            my: 1,
            pl: 3,
            "& li": { my: 0.35, lineHeight: 1.6 },
          }}
        >
          {children}
        </Box>
      ),
      input: ({ type, checked }) => {
        if (type !== "checkbox") {
          return null;
        }
        return (
          <input
            type="checkbox"
            checked={Boolean(checked)}
            disabled
            readOnly
            style={{
              accentColor: theme.palette.primary.main,
              marginRight: 8,
              verticalAlign: "middle",
            }}
          />
        );
      },
      hr: () => <Divider sx={{ my: 2 }} />,
      table: ({ children }) => (
        <TableContainer
          component={Paper}
          variant="outlined"
          sx={{
            overflowX: "auto",
            my: 1.5,
            borderRadius: 2,
            bgcolor: "background.paper",
          }}
        >
          <Table size="small">{children}</Table>
        </TableContainer>
      ),
      thead: ({ children }) => <TableHead>{children}</TableHead>,
      tbody: ({ children }) => <TableBody>{children}</TableBody>,
      tr: ({ children }) => <TableRow>{children}</TableRow>,
      th: ({ children, align }) => (
        <TableCell
          component="th"
          align={normalizeTableAlign(align)}
          sx={{
            fontWeight: 600,
            whiteSpace: "nowrap",
            bgcolor: isDark
              ? "rgba(255, 255, 255, 0.04)"
              : "rgba(17, 24, 39, 0.04)",
          }}
        >
          {children}
        </TableCell>
      ),
      td: ({ children, align }) => (
        <TableCell align={normalizeTableAlign(align)}>{children}</TableCell>
      ),
      pre: ({ children }) => {
        const childElement = isValidElement<{
          className?: string;
          children?: ReactNode;
        }>(children)
          ? children
          : null;
        const language = extractLanguageFromClassName(childElement?.props.className);
        const rawText = extractTextContent(children).replace(/\n$/, "");
        const codeContent = childElement ? childElement.props.children : children;
        return (
          <CodeBlock language={language} codeText={rawText}>
            {codeContent}
          </CodeBlock>
        );
      },
      code: ({ className, children }) => {
        const isFencedBlock = Boolean(
          className?.includes("language-") || className?.includes("hljs"),
        );
        if (isFencedBlock) {
          return <code className={className}>{children}</code>;
        }
        return (
          <Box
            component="code"
            sx={{
              px: 0.65,
              py: 0.15,
              mx: 0.15,
              borderRadius: 1,
              fontSize: "0.84em",
              fontFamily:
                'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
              bgcolor: isDark
                ? "rgba(255, 255, 255, 0.08)"
                : "rgba(17, 24, 39, 0.07)",
              color: "text.primary",
              wordBreak: "break-word",
            }}
          >
            {children}
          </Box>
        );
      },
    }),
    [isDark, theme.palette.primary.main],
  );

  return (
    <Box
      data-color-mode={theme.palette.mode}
      sx={{
        color: "text.primary",
        fontSize: "0.95rem",
        "& > *:first-of-type": { mt: 0 },
        "& > *:last-child": { mb: 0 },
      }}
    >
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={REHYPE_PLUGINS}
        urlTransform={markdownUrlTransform}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </Box>
  );
}
