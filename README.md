# LumenChat — Frontend

React 18 + TypeScript + Material UI v6 + TanStack Query v5 + Zustand frontend powering **LumenChat**, served in production via Nginx 1.27 Alpine with an unbuffered SSE reverse proxy to [lumenchat-backend](https://github.com/Aniket1995/lumenchat-backend).

---

## Key Capabilities

- **Charcoal Light/Dark UI (MUI v6):** Custom `buildLumenTheme` (`#0f1117` / `#171717` / `#212121` dark, `#ffffff` / `#f7f7f8` light) defaulting to `"dark"` on `/login` and `/register`, synced with `user_settings.theme_mode` post-login, with transparent outlined inputs and `:-webkit-autofill` styling.
- **Unified `fetch` Client & Auth Flow (`src/api/client.ts`):** Bearer JWT injection, `/auth/login` & `/auth/register` `401` exemption for inline errors, `429` cooldown notifications (`Retry-After` / `X-RateLimit-Reset`), ordered logout (`POST /api/v1/auth/logout` before cache clear), and `ProtectedRoute` hydration gate.
- **Real-Time SSE Streaming & Sync Fallback (`src/api/sse.ts`, `src/hooks/`):** Incremental `ReadableStream` parser for all 9 typed SSE events (`meta`, `thinking`, `token`, `tool_call`, `tool_result`, `rich_block`, `choices`, `done`, `error`), sync JSON parity (`stream_responses=false`), **Stop Generating** (`AbortController`), and route-change stream isolation.
- **3-Zone Assistant UX (`src/components/chat/`):**
  1. **Zone 1 (`ThinkingAccordion`):** Live elapsed thinking timer, reasoning stream, and tool-execution latency pills.
  2. **Zone 2 (`MessageBubble`, `TelemetryCaption`):** GFM Markdown, `rehype-highlight` code blocks with **Copy Code**, `DOMPurify`-sanitized inline SVG / safe URL `ImageBlock`, Recharts `ChartBlock` (`bar`, `line`, `area`, `pie`), and `TTFT` / `tok/s` / cache telemetry.
  3. **Zone 3 (`ChoiceChips`, `MessageActions`):** Click-to-send / `Shift+Click`-to-edit follow-up chips, Copy Markdown, Regenerate, 👍/👎 feedback, inline **Edit & Resend**, and mid-stream Retry.
- **Sidebar & Settings (`src/components/layout/`, `src/components/settings/`):** Collapsible desktop sidebar + mobile drawer grouped into `Pinned`, `Today`, `Yesterday`, `Previous 7 Days`, and `Older`; debounced keyword + date-range search; Pin, Rename, Delete, `.md`/`.json` Blob export; and `SettingsDialog` with dynamic Ollama/Mock model selection.
- **Multimodal Image & PDF Attachments (`src/hooks/useDraftAttachments.ts`, `src/components/chat/`):** File picker, drag-and-drop, and clipboard image paste (`PNG`, `JPEG`, `WEBP`, `PDF`, max 4 files, `<= 10 MB` each), `AttachmentDraftStrip`, authenticated Blob image thumbnails (`AuthAttachmentImage` + `ImageLightboxDialog`), clickable PDF text preview & download (`PdfPreviewDialog`), and Edit & Resend attachment retention.
- **Production Nginx Proxy (`Dockerfile`, `nginx.conf`):** Multi-stage `node:22-alpine` -> `nginx:1.27-alpine` build with `client_max_body_size 15m`, SPA fallback (`try_files $uri $uri/ /index.html;`), and unbuffered `/api/` + `/health/` proxy (`proxy_buffering off`, `proxy_cache off`, `gzip off`, `X-Forwarded-For`).

---

## Architecture Diagrams

Browse the full visual gallery in **[docs/diagrams/README.md](./docs/diagrams/README.md)**:

| ID | Diagram | Rendered SVG | Mermaid |
| :--- | :--- | :--- | :--- |
| **F1** | UI Component Hierarchy (Routes, AppShell, MessageList & Modals) | [F1 SVG](./docs/diagrams/F1-ui-component-hierarchy.mmd.drawio.svg) | [`.mmd`](./docs/diagrams/F1-ui-component-hierarchy.mmd) |
| **F2** | State Management Flow (TanStack Query, Zustand & Turn Orchestrator) | [F2 SVG](./docs/diagrams/F2-state-management-flow.drawio.svg) | [`.mmd`](./docs/diagrams/F2-state-management-flow.mmd) |
| **F3** | Upload Drafts, SSE vs Sync Streaming & Authenticated Blob Previews | [F3 SVG](./docs/diagrams/F3-upload-streaming-blob-sequence.drawio.svg) | [`.mmd`](./docs/diagrams/F3-upload-streaming-blob-sequence.mmd) |
| **F4** | HTTP 401/429 Handling, Snapshot Rollback & Abort Lifecycle | [F4 SVG](./docs/diagrams/F4-error-recovery-lifecycle.drawio.svg) | [`.mmd`](./docs/diagrams/F4-error-recovery-lifecycle.mmd) |

### UI Component Hierarchy (`F1`)
![Frontend Component Hierarchy](./docs/diagrams/F1-ui-component-hierarchy.mmd.drawio.svg)

<details>
<summary>Expand State Management (F2), Upload/Streaming (F3) & Error Recovery (F4) Diagrams</summary>

#### F2 — State Management & Data Flow
![F2 State Management Flow](./docs/diagrams/F2-state-management-flow.drawio.svg)

#### F3 — Upload, Streaming & Blob Previews
![F3 Upload Streaming Blob Sequence](./docs/diagrams/F3-upload-streaming-blob-sequence.drawio.svg)

#### F4 — Error Recovery, Rollback & Abort Lifecycle
![F4 Error Recovery Lifecycle](./docs/diagrams/F4-error-recovery-lifecycle.drawio.svg)

</details>

---

## Local Development & Docker

### Option A: Full-Stack Docker Compose (via `lumenchat-backend`)
Clone both repositories side-by-side (`lumenchat-backend` and `lumenchat-frontend`), then run from `lumenchat-backend/`:
```bash
docker compose --profile app up --build -d
docker compose exec backend python -m app.db.seed
```
Open `http://localhost:3000`.

### Option B: Standalone Vite Dev Server

```bash
# Install dependencies
npm ci

# Start Vite dev server on :5173 (proxies /api and /health to http://localhost:8000)
npm run dev
```

Demo credentials (when backend is seeded via `python -m app.db.seed`):
- **Email:** `demo@example.com`
- **Password:** `DemoPass123!`

---

## Verification Commands

```bash
# Typecheck, Vitest unit/component suite (18 files, 69 tests), and production build
npx tsc --noEmit
npx vitest run
npm run build
```

---

## Demo Video

* **Full-Stack Feature Walkthrough (Google Drive):** [Watch Demo Recording](https://drive.google.com/file/d/1WogAp7oa1xggCR3m440CNTRuqplLGWRz/view?usp=sharing) *(screen recording without audio)*
