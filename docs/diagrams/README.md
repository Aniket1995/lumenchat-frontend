# LumenChat Frontend Architecture Diagrams

Code-verified component, state-flow, upload/streaming, and error-recovery diagrams for **lumenchat-frontend**.  
Each diagram is provided as a GitHub-renderable **Draw.io editable SVG** (`*.drawio.svg`) alongside its **Mermaid source** (`*.mmd`).

## Quick Index

| ID | Diagram | Rendered SVG | Mermaid Source |
| :--- | :--- | :--- | :--- |
| **F1** | UI Component Hierarchy (Routes, AppShell, MessageList & Modals) | [View SVG](./F1-ui-component-hierarchy.mmd.drawio.svg) | [Source](./F1-ui-component-hierarchy.mmd) |
| **F2** | State Management Flow (TanStack Query, Zustand & Turn Orchestrator) | [View SVG](./F2-state-management-flow.drawio.svg) | [Source](./F2-state-management-flow.mmd) |
| **F3** | Upload Drafts, SSE vs Sync Streaming & Authenticated Blob Previews | [View SVG](./F3-upload-streaming-blob-sequence.drawio.svg) | [Source](./F3-upload-streaming-blob-sequence.mmd) |
| **F4** | HTTP 401/429 Handling, Snapshot Rollback & Abort Lifecycle | [View SVG](./F4-error-recovery-lifecycle.drawio.svg) | [Source](./F4-error-recovery-lifecycle.mmd) |

---

### F1 — UI Component Hierarchy
React Router v6 routes, `ProtectedRoute` hydration gate, `AppShell` (`TopBar`, `Sidebar`, `SettingsDialog`), `ChatPage` empty/loading/error/thread states, `MessageList`, 3-zone assistant layout, `UserMessageBubble` modals (`ImageLightboxDialog`, `PdfPreviewDialog`), rich renderers, and `Composer`.

> [Open full-size SVG](./F1-ui-component-hierarchy.mmd.drawio.svg) · [Mermaid source](./F1-ui-component-hierarchy.mmd)

![F1 UI Component Hierarchy](./F1-ui-component-hierarchy.mmd.drawio.svg)

---

### F2 — State Management & Data Flow
Separation across TanStack Query server caches, Zustand auth/UI stores (`useAuthStore`, `useUiStore`), turn orchestrator hooks (`useChatActions`, `executeChatTurn`), Zustand transient streaming buffers (`useChatStreamStore`), and ephemeral component/hook state (`useDraftAttachments`, `AuthAttachmentImage`, `PdfPreviewDialog`).

> [Open full-size SVG](./F2-state-management-flow.drawio.svg) · [Mermaid source](./F2-state-management-flow.mmd)

![F2 State Management Flow](./F2-state-management-flow.drawio.svg)

---

### F3 — Upload, SSE vs Sync Streaming & Authenticated Blob Previews
Multipart attachment upload + optimistic `AttachmentDraftStrip`, SSE (`apiStreamFetch` + `readSSEStream`) vs. Sync (`sendMessageSync`) execution, and authenticated `/content` Blob image previews (`ImageLightboxDialog`) vs. on-click PDF `/text` preview & download (`PdfPreviewDialog`).

> [Open full-size SVG](./F3-upload-streaming-blob-sequence.drawio.svg) · [Mermaid source](./F3-upload-streaming-blob-sequence.mmd)

![F3 Upload Streaming Blob Sequence](./F3-upload-streaming-blob-sequence.drawio.svg)

---

### F4 — Error Recovery, Rollback & Abort Lifecycle
Centralized `executeFetch` handling of `401` session teardown vs. auth-form exemption, `429` cooldown banners, `readSSEStream` `event: error` handling, pre-stream/sync snapshot rollback vs. mid-stream cache invalidation, `Retry`, `AbortController` cancellation, and `DOMPurify` / `rehype-sanitize` safety.

> [Open full-size SVG](./F4-error-recovery-lifecycle.drawio.svg) · [Mermaid source](./F4-error-recovery-lifecycle.mmd)

![F4 Error Recovery Lifecycle](./F4-error-recovery-lifecycle.drawio.svg)
