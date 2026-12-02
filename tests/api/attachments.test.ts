import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteAttachment,
  fetchAttachmentBlob,
  fetchAttachmentText,
  uploadAttachment,
} from "../../src/api/attachments";
import { ApiClientError } from "../../src/api/client";
import { useAuthStore } from "../../src/stores/authStore";
import { useUiStore } from "../../src/stores/uiStore";
import type { AttachmentOut, AttachmentTextOut } from "../../src/types/chat";

function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
  });
}

describe("attachments API client", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    window.localStorage.clear();
    useAuthStore.getState().setToken("jwt-attach-123");
    useUiStore.getState().clearRateLimitNotice();
    useUiStore.getState().closeSnackbar();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("uploads multipart FormData with Bearer token and omits manual Content-Type", async () => {
    const mockAttachment: AttachmentOut = {
      id: "att-1",
      kind: "image",
      filename: "diagram.png",
      mime_type: "image/png",
      size_bytes: 2048,
      width: 800,
      height: 600,
      page_count: null,
      extracted_char_count: 0,
      is_scanned: false,
      created_at: "2026-12-02T12:00:00Z",
    };

    fetchMock.mockResolvedValueOnce(jsonResponse(mockAttachment, 201));

    const file = new File(["png-bytes"], "diagram.png", { type: "image/png" });
    const result = await uploadAttachment(file);

    expect(result).toEqual(mockAttachment);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/v1/attachments");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBeInstanceOf(FormData);
    expect((init?.body as FormData).get("file")).toBe(file);

    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBe("Bearer jwt-attach-123");
    // WHY: Leaving Content-Type unset allows fetch/browser to inject multipart boundary.
    expect(headers.has("Content-Type")).toBe(false);
  });

  it("throws typed ApiClientError on 422 and triggers cooldown notice on 429", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          detail: "Unsupported attachment format",
          code: "invalid_attachment",
          request_id: "req-422",
        },
        422,
      ),
    );

    const badFile = new File(["abc"], "bad.png", { type: "image/png" });
    await expect(uploadAttachment(badFile)).rejects.toMatchObject({
      status: 422,
      detail: "Unsupported attachment format",
      code: "invalid_attachment",
      requestId: "req-422",
    });

    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          detail: "Upload rate limit exceeded",
          code: "rate_limited",
          request_id: "req-429",
        },
        429,
        { "Retry-After": "12" },
      ),
    );

    await expect(uploadAttachment(badFile)).rejects.toBeInstanceOf(ApiClientError);
    expect(useUiStore.getState().rateLimitNotice).toEqual({
      retryAfterSec: 12,
      detail: "Upload rate limit exceeded",
    });
  });

  it("deletes an attachment via DELETE /api/v1/attachments/{id}", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(deleteAttachment("att/special-1")).resolves.toBeUndefined();

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/v1/attachments/att%2Fspecial-1");
    expect(init?.method).toBe("DELETE");
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer jwt-attach-123",
    );
  });

  it("downloads attachment binary Blob with sanitized filename", async () => {
    const payloadText = "pdf-binary";
    fetchMock.mockResolvedValueOnce(
      new Response(payloadText, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'attachment; filename="../report.pdf"',
        },
      }),
    );

    const downloaded = await fetchAttachmentBlob("att-pdf-1");

    expect(downloaded.filename).toBe("report.pdf");
    expect(downloaded.blob.size).toBe(payloadText.length);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/v1/attachments/att-pdf-1/content");
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer jwt-attach-123",
    );
  });

  it("fetches extracted PDF text via GET /api/v1/attachments/{id}/text", async () => {
    const payload: AttachmentTextOut = {
      id: "att-pdf-2",
      filename: "architecture.pdf",
      page_count: 3,
      extracted_char_count: 1420,
      is_scanned: false,
      extracted_text: "Page 1 content...",
    };
    fetchMock.mockResolvedValueOnce(jsonResponse(payload, 200));

    const result = await fetchAttachmentText("att-pdf-2");
    expect(result).toEqual(payload);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/v1/attachments/att-pdf-2/text");
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer jwt-attach-123",
    );
  });
});
