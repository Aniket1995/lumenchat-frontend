import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "@mui/material";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "../../../src/api/queryClient";
import { AuthAttachmentImage } from "../../../src/components/chat/AuthAttachmentImage";
import { UserMessageBubble } from "../../../src/components/chat/UserMessageBubble";
import { ChatPage } from "../../../src/pages/ChatPage";
import { useAuthStore } from "../../../src/stores/authStore";
import { useChatStreamStore } from "../../../src/stores/chatStreamStore";
import { useUiStore } from "../../../src/stores/uiStore";
import { buildLumenTheme } from "../../../src/theme/palette";
import type { SettingsOut } from "../../../src/types/api";
import type {
  AttachmentOut,
  AttachmentTextOut,
  MessageOut,
} from "../../../src/types/chat";

function makeImageAttachment(overrides: Partial<AttachmentOut> = {}): AttachmentOut {
  return {
    id: "att-img-1",
    kind: "image",
    filename: "diagram.png",
    mime_type: "image/png",
    size_bytes: 2048,
    width: 1280,
    height: 720,
    page_count: null,
    extracted_char_count: 0,
    is_scanned: false,
    created_at: "2026-12-02T12:00:00Z",
    ...overrides,
  };
}

function makePdfAttachment(overrides: Partial<AttachmentOut> = {}): AttachmentOut {
  return {
    id: "att-pdf-1",
    kind: "pdf",
    filename: "architecture.pdf",
    mime_type: "application/pdf",
    size_bytes: 4096,
    width: null,
    height: null,
    page_count: 4,
    extracted_char_count: 1500,
    is_scanned: false,
    created_at: "2026-12-02T12:00:00Z",
    ...overrides,
  };
}

function makeUserMessage(overrides: Partial<MessageOut> = {}): MessageOut {
  return {
    id: "msg-u1",
    conversation_id: "conv-1",
    sequence: 1,
    role: "user",
    content: "Please review these files.",
    thinking: null,
    rich_blocks: null,
    feedback: null,
    is_stopped: false,
    token_usage: null,
    created_at: "2026-12-02T12:00:00Z",
    ...overrides,
  };
}

const SETTINGS: SettingsOut = {
  id: "set-1",
  user_id: "user-1",
  theme_mode: "dark",
  default_model: "gemma4:e2b",
  system_prompt: null,
  temperature: 0.7,
  stream_responses: true,
  enable_thinking: false,
  updated_at: "2026-12-02T10:00:00Z",
};

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider theme={buildLumenTheme("dark")}>{ui}</ThemeProvider>);
}

function renderChatPage(initialRoute = "/chat/conv-1") {
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={buildLumenTheme("dark")}>
        <MemoryRouter initialEntries={[initialRoute]}>
          <Routes>
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/chat/:conversationId" element={<ChatPage />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("F4.2 Message Attachments, Previews, Modals & Edit Retention", () => {
  const fetchMock = vi.fn<typeof fetch>();
  const createObjectUrlMock = vi.fn<(obj: Blob | MediaSource) => string>();
  const revokeObjectUrlMock = vi.fn<(url: string) => void>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    window.localStorage.clear();
    useAuthStore.getState().setToken("jwt-attachments-test");
    useUiStore.getState().closeSnackbar();
    useChatStreamStore.getState().resetAll();
    queryClient.clear();

    let urlSeq = 0;
    createObjectUrlMock.mockImplementation(() => `blob:att-preview-${++urlSeq}`);
    revokeObjectUrlMock.mockReset();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: createObjectUrlMock,
      revokeObjectURL: revokeObjectUrlMock,
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("AuthAttachmentImage fetches Blob with Bearer header, revokes ObjectURL on unmount, and opens ImageLightboxDialog", async () => {
    const user = userEvent.setup();
    const imgAtt = makeImageAttachment();
    let resolveBlob: ((res: Response) => void) | null = null;

    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolveBlob = resolve;
        }),
    );

    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);

    const { unmount } = renderWithTheme(<AuthAttachmentImage attachment={imgAtt} />);

    // Loading skeleton shown before Blob resolves
    expect(screen.getByLabelText("Loading diagram.png")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/attachments/att-img-1/content",
      expect.objectContaining({
        headers: expect.any(Headers),
      }),
    );
    const callHeaders = fetchMock.mock.calls[0]?.[1]?.headers as Headers;
    expect(callHeaders.get("Authorization")).toBe("Bearer jwt-attachments-test");

    resolveBlob!(
      new Response(new Blob(["png-bytes"], { type: "image/png" }), {
        status: 200,
        headers: { "Content-Disposition": 'inline; filename="diagram.png"' },
      }),
    );

    const thumbnail = (await screen.findByAltText("diagram.png")) as HTMLImageElement;
    expect(thumbnail.src).toContain("blob:att-preview-1");

    // Click opens ImageLightboxDialog with caption and Download button
    await user.click(thumbnail);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("diagram.png · 1280 × 720")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Download" }));
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    unmount();
    expect(revokeObjectUrlMock).toHaveBeenCalledWith("blob:att-preview-1");
  });

  it("opens PdfPreviewDialog on PDF chip click, displays extracted text, handles scanned warning, and triggers Download PDF", async () => {
    const user = userEvent.setup();
    const normalPdf = makePdfAttachment();
    const scannedPdf = makePdfAttachment({
      id: "att-pdf-scanned",
      filename: "scan.pdf",
      page_count: 2,
      extracted_char_count: 0,
      is_scanned: true,
    });

    const textResponse: AttachmentTextOut = {
      id: normalPdf.id,
      filename: normalPdf.filename,
      page_count: 4,
      extracted_char_count: 1500,
      is_scanned: false,
      extracted_text: "Section 1: Cluster Architecture\nHigh availability nodes.",
    };

    const scannedTextResponse: AttachmentTextOut = {
      id: scannedPdf.id,
      filename: scannedPdf.filename,
      page_count: 2,
      extracted_char_count: 0,
      is_scanned: true,
      extracted_text: "",
    };

    fetchMock.mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/v1/attachments/att-pdf-1/text") {
        return new Response(JSON.stringify(textResponse), { status: 200 });
      }
      if (url === "/api/v1/attachments/att-pdf-scanned/text") {
        return new Response(JSON.stringify(scannedTextResponse), { status: 200 });
      }
      if (url === "/api/v1/attachments/att-pdf-1/content") {
        return new Response(new Blob(["%PDF-1.4"], { type: "application/pdf" }), {
          status: 200,
          headers: { "Content-Disposition": 'attachment; filename="architecture.pdf"' },
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);

    const msg = makeUserMessage({
      attachments: [normalPdf, scannedPdf],
    });

    renderWithTheme(<UserMessageBubble content={msg.content} message={msg} />);

    await user.click(screen.getByText("architecture.pdf · 4 pages"));
    expect(await screen.findByTestId("pdf-extracted-text")).toHaveTextContent(
      "Section 1: Cluster Architecture",
    );
    expect(screen.getByText("4 pages · 1,500 characters")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Download PDF" }));
    await waitFor(() => expect(anchorClickSpy).toHaveBeenCalledTimes(1));
    expect(revokeObjectUrlMock).toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // Click scanned PDF chip -> displays warning alert
    await user.click(screen.getByText("scan.pdf · 2 pages"));
    expect(
      await screen.findByText(
        "No selectable text was found in this PDF (likely scanned or image-only).",
      ),
    ).toBeInTheDocument();
  });

  it("renders attachment-only UserMessageBubble without empty text node and handles Edit & Resend attachment retention", async () => {
    const user = userEvent.setup();
    const imgAtt = makeImageAttachment();
    const pdfAtt = makePdfAttachment();

    fetchMock.mockResolvedValue(
      new Response(new Blob(["img"], { type: "image/png" }), { status: 200 }),
    );

    const msg = makeUserMessage({
      content: "",
      attachments: [imgAtt, pdfAtt],
    });

    const onSaveEdit = vi.fn();

    const { container, rerender } = renderWithTheme(
      <UserMessageBubble content={msg.content} message={msg} onSaveEdit={onSaveEdit} />,
    );

    expect(await screen.findByAltText("diagram.png")).toBeInTheDocument();
    expect(screen.getByText("architecture.pdf · 4 pages")).toBeInTheDocument();
    // No empty <p> Typography rendered when content is empty with attachments
    expect(container.querySelectorAll("p")).toHaveLength(0);

    // Enter edit mode: both retained chips visible, Save & Resend enabled even with empty text
    rerender(
      <ThemeProvider theme={buildLumenTheme("dark")}>
        <UserMessageBubble
          content={msg.content}
          message={msg}
          isEditing
          onSaveEdit={onSaveEdit}
        />
      </ThemeProvider>,
    );

    expect(screen.getByTestId("edit-retained-attachments")).toBeInTheDocument();
    const saveBtn = screen.getByRole("button", { name: "Save & Resend" });
    expect(saveBtn).toBeEnabled();

    // Remove the image attachment, keep the PDF
    await user.click(screen.getByRole("button", { name: "Remove diagram.png" }));
    expect(screen.queryByText("diagram.png")).not.toBeInTheDocument();

    const editor = screen.getByLabelText("Edit message");
    await user.type(editor, "Focus on page 2");
    await user.click(saveBtn);

    expect(onSaveEdit).toHaveBeenCalledWith("msg-u1", "Focus on page 2", ["att-pdf-1"]);
  });

  it("uploads attachment in Composer, sends attachment_ids on Send, and shows optimistic attachment preview while streaming", async () => {
    const user = userEvent.setup();
    const uploadedAtt = makeImageAttachment({
      id: "att-live-1",
      filename: "live-shot.png",
    });

    let messagesList: MessageOut[] = [];
    let sendPayloadBody: Record<string, unknown> | null = null;
    let deleteCalled = false;
    let resolveStreamResponse: ((res: Response) => void) | null = null;

    fetchMock.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";

      if (url === "/api/v1/settings" && method === "GET") {
        return new Response(JSON.stringify(SETTINGS), { status: 200 });
      }
      if (url.startsWith("/api/v1/conversations?") && method === "GET") {
        return new Response(
          JSON.stringify({ items: [], total: 0, limit: 20, offset: 0 }),
          { status: 200 },
        );
      }
      if (url === "/api/v1/conversations/conv-1" && method === "GET") {
        return new Response(
          JSON.stringify({
            id: "conv-1",
            user_id: "user-1",
            title: "Attachment Thread",
            model: "gemma4:e2b",
            is_pinned: false,
            created_at: "2026-12-02T10:00:00Z",
            updated_at: "2026-12-02T10:00:00Z",
          }),
          { status: 200 },
        );
      }
      if (url.startsWith("/api/v1/conversations/conv-1/messages?") && method === "GET") {
        return new Response(
          JSON.stringify({
            items: messagesList,
            total: messagesList.length,
            limit: 100,
            offset: 0,
          }),
          { status: 200 },
        );
      }
      if (url === "/api/v1/attachments" && method === "POST") {
        return new Response(JSON.stringify(uploadedAtt), { status: 201 });
      }
      if (url === "/api/v1/attachments/att-live-1" && method === "DELETE") {
        deleteCalled = true;
        return new Response(null, { status: 204 });
      }
      if (url === "/api/v1/attachments/att-live-1/content" && method === "GET") {
        return new Response(new Blob(["live-png"], { type: "image/png" }), {
          status: 200,
        });
      }
      if (url === "/api/v1/conversations/conv-1/messages/stream" && method === "POST") {
        sendPayloadBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
        return new Promise<Response>((resolve) => {
          resolveStreamResponse = resolve;
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    renderChatPage("/chat/conv-1");
    const input = await screen.findByLabelText("Message LumenChat");
    const fileInput = screen.getByTestId("composer-file-input") as HTMLInputElement;
    const file = new File(["live-png"], "live-shot.png", { type: "image/png" });

    await user.upload(fileInput, file);
    await waitFor(() => {
      expect(screen.getByTestId("attachment-draft-strip")).toBeInTheDocument();
    });

    await user.type(input, "Analyze this screenshot{Enter}");

    await waitFor(() => {
      expect(sendPayloadBody).not.toBeNull();
    });
    expect(sendPayloadBody).toMatchObject({
      content: "Analyze this screenshot",
      attachment_ids: ["att-live-1"],
    });
    // Draft strip cleared without deleting the submitted attachment from server
    expect(deleteCalled).toBe(false);
    expect(screen.queryByTestId("attachment-draft-strip")).not.toBeInTheDocument();

    // Optimistic PendingUserMessage renders both text and AuthAttachmentImage while streaming
    expect(screen.getByText("Analyze this screenshot")).toBeInTheDocument();
    expect(await screen.findByAltText("live-shot.png")).toBeInTheDocument();

    // Finish SSE stream cleanly
    messagesList = [
      makeUserMessage({
        id: "u-live",
        sequence: 1,
        content: "Analyze this screenshot",
        attachments: [uploadedAtt],
      }),
      {
        id: "a-live",
        conversation_id: "conv-1",
        sequence: 2,
        role: "assistant",
        content: "Looks great!",
        thinking: null,
        rich_blocks: null,
        feedback: null,
        is_stopped: false,
        token_usage: null,
        created_at: "2026-12-02T12:00:05Z",
      },
    ];

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        ctrl.enqueue(
          encoder.encode(
            [
              'event: meta\ndata: {"conversation_id":"conv-1","conversation_title":"Attachment Thread","user_message_id":"u-live","assistant_message_id":"a-live","model":"gemma4:e2b"}\n\n',
              'event: token\ndata: {"delta":"Looks great!"}\n\n',
              'event: done\ndata: {"message_id":"a-live","is_stopped":false,"usage":null}\n\n',
            ].join(""),
          ),
        );
        ctrl.close();
      },
    });

    await act(async () => {
      resolveStreamResponse!(
        new Response(stream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        }),
      );
    });

    expect(await screen.findByText("Looks great!")).toBeInTheDocument();
  });
});
