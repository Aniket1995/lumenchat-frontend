/**
 * REST client wrappers for `/api/v1/attachments` upload, deletion, binary download,
 * and PDF extracted-text inspection.
 */

import type { AttachmentOut, AttachmentTextOut } from "../types/chat";
import {
  apiDownloadBlob,
  apiRequest,
  apiUploadFile,
  type BlobDownloadResult,
} from "./client";

/**
 * Upload an image or PDF file as `multipart/form-data` (`file` field) to `/api/v1/attachments`.
 */
export async function uploadAttachment(
  file: File,
  signal?: AbortSignal,
): Promise<AttachmentOut> {
  const formData = new FormData();
  formData.append("file", file);
  return apiUploadFile<AttachmentOut>("/api/v1/attachments", formData, signal);
}

/**
 * Delete an unlinked or draft attachment by ID via `DELETE /api/v1/attachments/{id}`.
 */
export async function deleteAttachment(attachmentId: string): Promise<void> {
  await apiRequest<void>(
    `/api/v1/attachments/${encodeURIComponent(attachmentId)}`,
    { method: "DELETE" },
  );
}

/**
 * Download an attachment's binary content (`GET /api/v1/attachments/{id}/content`)
 * using the authenticated Bearer client.
 */
export async function fetchAttachmentBlob(
  attachmentId: string,
  signal?: AbortSignal,
): Promise<BlobDownloadResult> {
  return apiDownloadBlob(
    `/api/v1/attachments/${encodeURIComponent(attachmentId)}/content`,
    { signal },
  );
}

/**
 * Fetch extracted plain text and page metadata for an uploaded PDF attachment.
 */
export async function fetchAttachmentText(
  attachmentId: string,
  signal?: AbortSignal,
): Promise<AttachmentTextOut> {
  return apiRequest<AttachmentTextOut>(
    `/api/v1/attachments/${encodeURIComponent(attachmentId)}/text`,
    { signal },
  );
}
