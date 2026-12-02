/**
 * Safe browser Blob and ObjectURL download helpers with filename sanitization.
 */

/**
 * Strip directory traversal segments and whitespace from a suggested filename.
 */
export function sanitizeDownloadFilename(
  filename: string | null | undefined,
  fallback = "download",
): string {
  if (!filename) {
    return fallback;
  }
  const baseName = filename.split(/[\\/]/).pop()?.trim();
  return baseName && baseName.length > 0 ? baseName : fallback;
}

/**
 * Trigger an off-DOM anchor download from an existing safe `blob:` ObjectURL
 * without revoking the caller-managed URL.
 */
export function triggerObjectUrlDownload(
  objectUrl: string,
  filename: string | null | undefined,
  fallbackName = "download",
): void {
  const safeName = sanitizeDownloadFilename(filename, fallbackName);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = safeName;
  anchor.style.display = "none";

  try {
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
  }
}

/**
 * Create a temporary ObjectURL for a `Blob`, trigger download, and revoke
 * the ObjectURL immediately in `finally` to avoid memory leaks.
 */
export function triggerBlobDownload(
  blob: Blob,
  filename: string | null | undefined,
  fallbackName = "download",
): void {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return;
  }
  const objectUrl = URL.createObjectURL(blob);
  try {
    triggerObjectUrlDownload(objectUrl, filename, fallbackName);
  } finally {
    if (typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
