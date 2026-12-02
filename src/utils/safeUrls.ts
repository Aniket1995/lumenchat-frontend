/**
 * URL allowlist validators for Markdown links, images, and `ImagePayload` blocks.
 *
 * Mirrors `backend/app/schemas/rich_block.py` (`is_safe_image_url`) 1:1.
 */

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i;

function hasWhitespaceOrControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 32 || /\s/.test(value.charAt(i))) {
      return true;
    }
  }
  return false;
}

/**
 * Return `true` only for allowlisted image URLs and raster data URIs.
 *
 * // WHY: Restricting Markdown and `ImagePayload` URLs to `https://`,
 * // local `/assets/` paths, and raster `data:image/(png|jpeg|webp);base64`
 * // URIs prevents `javascript:`, `data:text/html`, `data:image/svg+xml`,
 * // SSRF/scheme-smuggling, and plaintext `http://` injection vectors.
 */
export function isSafeImageUrl(url: string): boolean {
  if (typeof url !== "string") {
    return false;
  }
  const candidate = url.trim();
  if (!candidate || hasWhitespaceOrControlChar(candidate)) {
    return false;
  }

  if (candidate.startsWith("/assets/")) {
    // WHY: Reject protocol-relative paths ("//...") and path traversal ("..")
    // while allowing static asset paths such as "/assets/diagram.png".
    return (
      !candidate.startsWith("//") &&
      candidate.length > "/assets/".length &&
      !candidate.split("/").includes("..")
    );
  }

  if (candidate.toLowerCase().startsWith("data:")) {
    return SAFE_DATA_IMAGE_RE.test(candidate);
  }

  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "https:" && Boolean(parsed.host);
  } catch {
    return false;
  }
}

/**
 * Return `true` only for safe Markdown hyperlink targets (`https://`, `mailto:`,
 * `#fragment`, or single-slash relative paths without traversal).
 *
 * // WHY: Prevents `javascript:`, `data:text/html`, plaintext `http://`, and
 * // protocol-relative `//` open-redirect/XSS payloads in rendered links.
 */
export function isSafeLinkUrl(url: string): boolean {
  if (typeof url !== "string") {
    return false;
  }
  const candidate = url.trim();
  if (!candidate || hasWhitespaceOrControlChar(candidate)) {
    return false;
  }

  if (candidate.startsWith("#")) {
    return candidate.length > 1;
  }

  if (candidate.startsWith("/")) {
    return !candidate.startsWith("//") && !candidate.split("/").includes("..");
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "https:") {
      return Boolean(parsed.host);
    }
    if (parsed.protocol === "mailto:") {
      return parsed.pathname.length > 0;
    }
    return false;
  } catch {
    return false;
  }
}
