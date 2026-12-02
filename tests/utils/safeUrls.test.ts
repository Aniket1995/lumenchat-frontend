import { describe, expect, it } from "vitest";
import { isSafeImageUrl, isSafeLinkUrl } from "../../src/utils/safeUrls";

describe("safeUrls", () => {
  describe("isSafeImageUrl", () => {
    it("allows https, safe /assets/ paths, and raster base64 data URIs", () => {
      expect(isSafeImageUrl("https://cdn.example.com/diagram.png")).toBe(true);
      expect(isSafeImageUrl("  https://example.com/a/b.webp?v=1  ")).toBe(true);
      expect(isSafeImageUrl("/assets/diagram.png")).toBe(true);
      expect(isSafeImageUrl("/assets/nested/chart.webp")).toBe(true);
      expect(isSafeImageUrl("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
      expect(isSafeImageUrl("DATA:IMAGE/JPEG;BASE64,/9j/4AAQ")).toBe(true);
      expect(isSafeImageUrl("data:image/webp;base64,UklGRh4=")).toBe(true);
    });

    it("rejects empty, whitespace, control characters, traversal, and unsafe schemes", () => {
      expect(isSafeImageUrl("")).toBe(false);
      expect(isSafeImageUrl("   ")).toBe(false);
      expect(isSafeImageUrl("https://example.com/a b.png")).toBe(false);
      expect(isSafeImageUrl("https://example.com/\x07bad.png")).toBe(false);
      expect(isSafeImageUrl("http://example.com/plain.png")).toBe(false);
      expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
      expect(isSafeImageUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
      expect(isSafeImageUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
      expect(isSafeImageUrl("/assets/")).toBe(false);
      expect(isSafeImageUrl("/assets/../etc/passwd")).toBe(false);
      expect(isSafeImageUrl("//evil.example.com/img.png")).toBe(false);
      expect(isSafeImageUrl("/other/img.png")).toBe(false);
    });
  });

  describe("isSafeLinkUrl", () => {
    it("allows https, mailto, anchors, and non-traversal relative paths", () => {
      expect(isSafeLinkUrl("https://lumenchat.dev/docs")).toBe(true);
      expect(isSafeLinkUrl("mailto:demo@example.com")).toBe(true);
      expect(isSafeLinkUrl("#architecture")).toBe(true);
      expect(isSafeLinkUrl("/chat/123")).toBe(true);
    });

    it("rejects javascript, http, data, protocol-relative, and traversal links", () => {
      expect(isSafeLinkUrl("javascript:alert(1)")).toBe(false);
      expect(isSafeLinkUrl("http://example.com")).toBe(false);
      expect(isSafeLinkUrl("data:text/html,xss")).toBe(false);
      expect(isSafeLinkUrl("//evil.example.com")).toBe(false);
      expect(isSafeLinkUrl("/chat/../admin")).toBe(false);
    });
  });
});
