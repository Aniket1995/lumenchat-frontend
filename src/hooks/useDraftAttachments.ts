/**
 * React hook managing client-side validation, preview object URLs, concurrent
 * multipart uploads, and cleanup for draft attachments in the chat Composer.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { deleteAttachment, uploadAttachment } from "../api/attachments";
import type {
  AttachmentKind,
  AttachmentOut,
  DraftAttachment,
} from "../types/chat";
import { extractErrorMessage } from "../utils/authFormHelpers";

/** Maximum attachments permitted on a single user message. */
export const MAX_ATTACHMENTS_PER_MESSAGE = 4;

/** Maximum single-attachment byte size (10 MB). */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

/** MIME types accepted by the backend attachment upload endpoint. */
export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
] as const;

/** HTML `accept` attribute matching `ALLOWED_ATTACHMENT_MIME_TYPES`. */
export const ATTACHMENT_FILE_ACCEPT = ALLOWED_ATTACHMENT_MIME_TYPES.join(",");

interface ResolvedFileMeta {
  kind: AttachmentKind;
  mimeType: string;
}

const MIME_TYPE_MAP: Record<string, ResolvedFileMeta> = {
  "image/png": { kind: "image", mimeType: "image/png" },
  "image/jpeg": { kind: "image", mimeType: "image/jpeg" },
  "image/jpg": { kind: "image", mimeType: "image/jpeg" },
  "image/webp": { kind: "image", mimeType: "image/webp" },
  "application/pdf": { kind: "pdf", mimeType: "application/pdf" },
};

const EXTENSION_MAP: Record<string, ResolvedFileMeta> = {
  ".png": { kind: "image", mimeType: "image/png" },
  ".jpg": { kind: "image", mimeType: "image/jpeg" },
  ".jpeg": { kind: "image", mimeType: "image/jpeg" },
  ".webp": { kind: "image", mimeType: "image/webp" },
  ".pdf": { kind: "pdf", mimeType: "application/pdf" },
};

/** Return value exposed by `useDraftAttachments`. */
export interface UseDraftAttachmentsResult {
  draftAttachments: DraftAttachment[];
  addFiles: (files: FileList | File[]) => void;
  removeDraftAttachment: (localId: string) => void;
  clearDraftAttachments: (deleteFromServer?: boolean) => void;
  readyAttachmentIds: string[];
  readyAttachmentOuts: AttachmentOut[];
  isUploading: boolean;
  validationError: string | null;
  clearValidationError: () => void;
}

function resolveAttachmentFileMeta(file: File): ResolvedFileMeta | null {
  const normalizedMime = file.type.trim().toLowerCase();
  if (normalizedMime && normalizedMime !== "application/octet-stream") {
    return MIME_TYPE_MAP[normalizedMime] ?? null;
  }

  // WHY: Drag-and-drop or OS file pickers sometimes omit `file.type` (or send
  // `application/octet-stream`); fall back to extension only when MIME is absent.
  const dotIdx = file.name.lastIndexOf(".");
  if (dotIdx < 0) {
    return null;
  }
  const ext = file.name.slice(dotIdx).toLowerCase();
  return EXTENSION_MAP[ext] ?? null;
}

function createLocalDraftId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function createImagePreviewUrl(file: File, kind: AttachmentKind): string | null {
  if (
    kind !== "image" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return null;
  }
  return URL.createObjectURL(file);
}

function revokePreviewUrl(url: string | null): void {
  if (
    url &&
    typeof URL !== "undefined" &&
    typeof URL.revokeObjectURL === "function"
  ) {
    URL.revokeObjectURL(url);
  }
}

/**
 * Manage draft attachment selection, validation, preview URLs, upload state,
 * and server cleanup before a message is dispatched.
 */
export function useDraftAttachments(): UseDraftAttachmentsResult {
  const [draftAttachments, setDraftAttachments] = useState<DraftAttachment[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  // WHY: Mirror state and in-flight AbortControllers in refs so rapid file drops,
  // removals mid-upload, and unmount cleanup never act on stale closures.
  const draftsRef = useRef<DraftAttachment[]>([]);
  const controllersRef = useRef<Map<string, AbortController>>(new Map());

  const updateDrafts = useCallback(
    (updater: (prev: DraftAttachment[]) => DraftAttachment[]) => {
      const next = updater(draftsRef.current);
      draftsRef.current = next;
      setDraftAttachments(next);
    },
    [],
  );

  useEffect(() => {
    const controllers = controllersRef.current;
    return () => {
      for (const controller of controllers.values()) {
        controller.abort();
      }
      controllers.clear();
      for (const draft of draftsRef.current) {
        revokePreviewUrl(draft.previewUrl);
      }
    };
  }, []);

  const clearValidationError = useCallback(() => {
    setValidationError(null);
  }, []);

  const startUpload = useCallback(
    (file: File, draft: DraftAttachment) => {
      const controller = new AbortController();
      controllersRef.current.set(draft.localId, controller);

      void uploadAttachment(file, controller.signal)
        .then((uploaded) => {
          controllersRef.current.delete(draft.localId);
          const stillPresent = draftsRef.current.some(
            (item) => item.localId === draft.localId,
          );
          if (!stillPresent) {
            // WHY: If the user removed the draft right as the upload resolved,
            // clean up the newly created server attachment instead of orphaning it.
            void deleteAttachment(uploaded.id).catch(() => undefined);
            return;
          }
          updateDrafts((prev) =>
            prev.map((item) =>
              item.localId === draft.localId
                ? { ...item, status: "ready", attachment: uploaded, error: undefined }
                : item,
            ),
          );
        })
        .catch((error: unknown) => {
          controllersRef.current.delete(draft.localId);
          if (controller.signal.aborted) {
            return;
          }
          const message = extractErrorMessage(error, "Upload failed.");
          updateDrafts((prev) =>
            prev.map((item) =>
              item.localId === draft.localId
                ? { ...item, status: "error", error: message }
                : item,
            ),
          );
        });
    },
    [updateDrafts],
  );

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      const incoming = Array.from(files);
      if (incoming.length === 0) {
        return;
      }

      const errors: string[] = [];
      const accepted: Array<{ file: File; draft: DraftAttachment }> = [];
      let remainingSlots = MAX_ATTACHMENTS_PER_MESSAGE - draftsRef.current.length;

      for (const file of incoming) {
        const meta = resolveAttachmentFileMeta(file);
        if (!meta) {
          errors.push(
            `Unsupported file type for "${file.name}". Allowed: PNG, JPEG, WebP, PDF.`,
          );
          continue;
        }
        if (file.size > MAX_ATTACHMENT_BYTES) {
          errors.push(`"${file.name}" exceeds the 10 MB size limit.`);
          continue;
        }
        if (remainingSlots <= 0) {
          errors.push(
            `You can attach up to ${MAX_ATTACHMENTS_PER_MESSAGE} files per message.`,
          );
          continue;
        }
        remainingSlots -= 1;
        accepted.push({
          file,
          draft: {
            localId: createLocalDraftId(),
            filename: file.name,
            mimeType: meta.mimeType,
            sizeBytes: file.size,
            kind: meta.kind,
            status: "uploading",
            previewUrl: createImagePreviewUrl(file, meta.kind),
          },
        });
      }

      setValidationError(errors[0] ?? null);

      if (accepted.length === 0) {
        return;
      }

      updateDrafts((prev) => [...prev, ...accepted.map((entry) => entry.draft)]);
      for (const entry of accepted) {
        startUpload(entry.file, entry.draft);
      }
    },
    [startUpload, updateDrafts],
  );

  const removeDraftAttachment = useCallback(
    (localId: string) => {
      const target = draftsRef.current.find((item) => item.localId === localId);
      if (!target) {
        return;
      }

      const controller = controllersRef.current.get(localId);
      if (controller) {
        controller.abort();
        controllersRef.current.delete(localId);
      }

      revokePreviewUrl(target.previewUrl);
      updateDrafts((prev) => prev.filter((item) => item.localId !== localId));

      if (target.status === "ready" && target.attachment) {
        void deleteAttachment(target.attachment.id).catch(() => undefined);
      }
    },
    [updateDrafts],
  );

  const clearDraftAttachments = useCallback(
    (deleteFromServer = false) => {
      for (const controller of controllersRef.current.values()) {
        controller.abort();
      }
      controllersRef.current.clear();

      for (const draft of draftsRef.current) {
        revokePreviewUrl(draft.previewUrl);
        if (deleteFromServer && draft.status === "ready" && draft.attachment) {
          void deleteAttachment(draft.attachment.id).catch(() => undefined);
        }
      }

      updateDrafts(() => []);
      setValidationError(null);
    },
    [updateDrafts],
  );

  const readyAttachmentOuts = useMemo(
    () =>
      draftAttachments
        .filter(
          (item): item is DraftAttachment & { attachment: AttachmentOut } =>
            item.status === "ready" && item.attachment !== undefined,
        )
        .map((item) => item.attachment),
    [draftAttachments],
  );

  const readyAttachmentIds = useMemo(
    () => readyAttachmentOuts.map((attachment) => attachment.id),
    [readyAttachmentOuts],
  );

  const isUploading = useMemo(
    () => draftAttachments.some((item) => item.status === "uploading"),
    [draftAttachments],
  );

  return {
    draftAttachments,
    addFiles,
    removeDraftAttachment,
    clearDraftAttachments,
    readyAttachmentIds,
    readyAttachmentOuts,
    isUploading,
    validationError,
    clearValidationError,
  };
}
