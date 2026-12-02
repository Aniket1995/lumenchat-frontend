import { useState } from "react";
import { ThemeProvider } from "@mui/material";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Composer } from "../../../src/components/chat/Composer";
import {
  MAX_ATTACHMENT_BYTES,
  useDraftAttachments,
} from "../../../src/hooks/useDraftAttachments";
import { useAuthStore } from "../../../src/stores/authStore";
import { buildLumenTheme } from "../../../src/theme/palette";
import type { AttachmentOut } from "../../../src/types/chat";

function ComposerAttachmentHarness({
  onSend = vi.fn(),
}: {
  onSend?: (payload: { draft: string; attachmentIds: string[] }) => void;
}) {
  const [draft, setDraft] = useState("");
  const {
    draftAttachments,
    addFiles,
    removeDraftAttachment,
    readyAttachmentIds,
    validationError,
    clearValidationError,
  } = useDraftAttachments();

  return (
    <ThemeProvider theme={buildLumenTheme("dark")}>
      <Composer
        draft={draft}
        onDraftChange={setDraft}
        modelName="gemma4:e2b"
        enableThinking={false}
        attachments={draftAttachments}
        onFilesSelected={addFiles}
        onRemoveAttachment={removeDraftAttachment}
        attachmentError={validationError}
        onDismissAttachmentError={clearValidationError}
        onSend={() => onSend({ draft, attachmentIds: readyAttachmentIds })}
      />
    </ThemeProvider>
  );
}

describe("F4.1 Composer Attachments (Picker, Paste, Drop, Validation & Remove)", () => {
  const fetchMock = vi.fn<typeof fetch>();
  const createObjectUrlMock = vi.fn<(obj: Blob | MediaSource) => string>();
  const revokeObjectUrlMock = vi.fn<(url: string) => void>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    useAuthStore.getState().setToken("jwt-composer-test");
    let seq = 0;
    createObjectUrlMock.mockImplementation(() => `blob:preview-${++seq}`);
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: createObjectUrlMock,
      revokeObjectURL: revokeObjectUrlMock,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("uploads via file picker, disables Send while uploading, and allows attachment-only submit", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();

    let resolveUpload: ((res: Response) => void) | null = null;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolveUpload = resolve;
        }),
    );

    render(<ComposerAttachmentHarness onSend={onSend} />);

    const fileInput = screen.getByTestId("composer-file-input") as HTMLInputElement;
    const pngFile = new File(["png"], "arch.png", { type: "image/png" });
    await user.upload(fileInput, pngFile);

    expect(await screen.findByLabelText("Uploading arch.png")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();

    const uploadedImage: AttachmentOut = {
      id: "att-img-1",
      kind: "image",
      filename: "arch.png",
      mime_type: "image/png",
      size_bytes: 512,
      width: 640,
      height: 480,
      page_count: null,
      extracted_char_count: 0,
      is_scanned: false,
      created_at: "2026-12-02T12:00:00Z",
    };

    resolveUpload!(
      new Response(JSON.stringify(uploadedImage), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }),
    );

    await waitFor(() => {
      expect(screen.queryByLabelText("Uploading arch.png")).not.toBeInTheDocument();
    });

    const previewImg = screen.getByAltText("arch.png") as HTMLImageElement;
    expect(previewImg.src).toContain("blob:preview-1");

    // Attachment-only prompt: draft is empty, yet Send must be enabled
    const sendButton = screen.getByRole("button", { name: "Send message" });
    expect(sendButton).toBeEnabled();
    await user.click(sendButton);

    expect(onSend).toHaveBeenCalledWith({
      draft: "",
      attachmentIds: ["att-img-1"],
    });
  });

  it("uploads pasted clipboard images and renders scanned PDF warning on drop", async () => {
    const pastedMeta: AttachmentOut = {
      id: "att-paste-1",
      kind: "image",
      filename: "clipboard.png",
      mime_type: "image/png",
      size_bytes: 1024,
      width: 300,
      height: 200,
      page_count: null,
      extracted_char_count: 0,
      is_scanned: false,
      created_at: "2026-12-02T12:00:00Z",
    };
    const droppedPdfMeta: AttachmentOut = {
      id: "att-drop-pdf",
      kind: "pdf",
      filename: "scan.pdf",
      mime_type: "application/pdf",
      size_bytes: 4096,
      width: null,
      height: null,
      page_count: 2,
      extracted_char_count: 0,
      is_scanned: true,
      created_at: "2026-12-02T12:00:01Z",
    };

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(pastedMeta), { status: 201 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(droppedPdfMeta), { status: 201 }),
      );

    render(<ComposerAttachmentHarness />);

    const textarea = screen.getByLabelText("Message LumenChat");
    const pastedFile = new File(["img"], "clipboard.png", { type: "image/png" });
    fireEvent.paste(textarea, {
      clipboardData: {
        items: [
          {
            kind: "file",
            type: "image/png",
            getAsFile: () => pastedFile,
          },
        ],
        files: [pastedFile],
      },
    });

    await waitFor(() => {
      expect(screen.getByAltText("clipboard.png")).toBeInTheDocument();
    });

    const dropzone = screen.getByTestId("composer-dropzone");
    fireEvent.dragOver(dropzone, { dataTransfer: { files: [] } });
    expect(screen.getByTestId("composer-drop-overlay")).toBeInTheDocument();

    const pdfFile = new File(["%PDF-1.4"], "scan.pdf", {
      type: "application/pdf",
    });
    fireEvent.drop(dropzone, {
      dataTransfer: { files: [pdfFile] },
    });

    expect(await screen.findByText("scan.pdf")).toBeInTheDocument();
    expect(screen.getByText(/2 pages/)).toBeInTheDocument();
    expect(screen.getByText("Scanned / no text")).toBeInTheDocument();
  });

  it("enforces client-side >10 MB, unsupported type, and >4 attachment limits", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(async (_url, init) => {
      const form = init?.body as FormData;
      const uploaded = form.get("file") as File;
      const response: AttachmentOut = {
        id: `att-${uploaded.name}`,
        kind: "image",
        filename: uploaded.name,
        mime_type: "image/png",
        size_bytes: uploaded.size,
        width: 100,
        height: 100,
        page_count: null,
        extracted_char_count: 0,
        is_scanned: false,
        created_at: "2026-12-02T12:00:00Z",
      };
      return new Response(JSON.stringify(response), { status: 201 });
    });

    render(<ComposerAttachmentHarness />);
    const fileInput = screen.getByTestId("composer-file-input") as HTMLInputElement;

    // 1. Unsupported type
    const badTextFile = new File(["hello"], "notes.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [badTextFile] } });
    expect(
      await screen.findByText(/Unsupported file type for "notes\.txt"/i),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    // 2. Oversized > 10 MB
    const bigFile = new File(["x"], "huge.png", { type: "image/png" });
    Object.defineProperty(bigFile, "size", {
      value: MAX_ATTACHMENT_BYTES + 1,
    });
    fireEvent.change(fileInput, { target: { files: [bigFile] } });
    expect(
      await screen.findByText(/"huge\.png" exceeds the 10 MB size limit\./i),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    // 3. > 4 attachments
    const fiveFiles = [1, 2, 3, 4, 5].map(
      (idx) => new File(["png"], `img-${idx}.png`, { type: "image/png" }),
    );
    await user.upload(fileInput, fiveFiles);

    expect(
      await screen.findByText(/You can attach up to 4 files per message\./i),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(4);
    });
  });

  it("removes a ready draft attachment via DELETE /api/v1/attachments/{id} and revokes preview URL", async () => {
    const user = userEvent.setup();
    const uploaded: AttachmentOut = {
      id: "att-del-1",
      kind: "image",
      filename: "remove-me.png",
      mime_type: "image/png",
      size_bytes: 256,
      width: 120,
      height: 120,
      page_count: null,
      extracted_char_count: 0,
      is_scanned: false,
      created_at: "2026-12-02T12:00:00Z",
    };

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(uploaded), { status: 201 }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    render(<ComposerAttachmentHarness />);

    const fileInput = screen.getByTestId("composer-file-input") as HTMLInputElement;
    await user.upload(
      fileInput,
      new File(["png"], "remove-me.png", { type: "image/png" }),
    );

    const removeBtn = await screen.findByRole("button", {
      name: "Remove remove-me.png",
    });
    await waitFor(() => {
      expect(
        screen.queryByLabelText("Uploading remove-me.png"),
      ).not.toBeInTheDocument();
    });

    await user.click(removeBtn);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/v1/attachments/att-del-1",
        expect.objectContaining({ method: "DELETE" }),
      );
    });
    expect(revokeObjectUrlMock).toHaveBeenCalledWith("blob:preview-1");
    expect(screen.queryByAltText("remove-me.png")).not.toBeInTheDocument();
  });
});
