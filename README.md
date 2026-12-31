# BriefReady

Live app: **https://briefready48.vercel.app/**

Paste a client project request, attach photos or documents, or dictate offline. Get a quote-verified brief, deliverables checklist, feasibility check, conflict flags, prioritised client questions, shareable clarification links, and a printable sign-off PDF.

Core rule: **no quote, no Confirmed.** Gemini extracts draft points; deterministic TypeScript checks every quote, number, negation, vague term, analogy, and contradiction before anything is marked confirmed.

## How BriefReady works

1. **Paste, attach, or dictate** — Drop in the client's email, chat message, or Hinglish note; attach photos/PDFs/docs via the picker or drag-and-drop; or record voice on-device with offline Telegram TinyASR (WASM).
2. **Verify quotes & conflicts** — Code checks every claim verbatim against the source text, widens/flags negations, catches English/Hinglish vague terms and analogies (`like Netflix`, `uber jaisa`), flags internal contradictions, and fills missing categories.
3. **Review feasibility & share** — Inspect the compact **Feasibility check** card (realistic vs unrealistic expectations with concrete Phase 1 compromises), edit inline, copy/download `.md`, print a monochrome sign-off PDF (`/review/print`), or share a compressed no-login `/clarify` link.
4. **Merge client replies** — Import or paste follow-up answers into `/review/reply` to close gaps with Before/After diffs, reply version history, and restore—without overwriting your edits.

## Features

- **Quote-verified extraction (11 categories):** Word-for-word offset matching (`src/lib/verify.ts`), number/date preservation, preceding & embedded/trailing negation safety, and auto-filled `Missing` gaps.
- **Internal conflict & analogy detection (`src/lib/conflicts.ts`):** Flags same-message contradictions in English & Hinglish (online payments vs no online payment, accounts vs `signup nahi chahiye`, minimal vs colourful styling, missing brand assets vs fixed launch date, heavy multi-platform scope vs ≤2-week timeline) with exact verbatim quotes. Also flags open-ended product analogies (`like Netflix`, `like Airbnb`, `like Instagram`, etc.).
- **Feasibility check (`src/lib/feasibility.ts`, `src/components/FeasibilityCard.tsx`):** Pure deterministic card on `/review` (no extra AI call) rating briefs **`Realistic`**, **`Needs scoping`**, or **`Unrealistic as written`**, pairing red flags (e.g. `like Uber`, `uber jaisa`, tight timeline, low budget with hosting/maintenance included, offline live bookings) with practical Phase 1 compromises.
- **English, Hinglish & Devanagari rule engine (`src/lib/vague.ts`):** Flags vague terms (`modern`, `quickly`, `jaldi`, `sasta`, `simple sa`, `जल्दी`, etc.) and Hinglish negations (`nahi chahiye`, `bina login`) backed by a 32-prompt benchmark suite.
- **Photo & document uploads (`src/lib/media.ts`):** Square **Photos** (`PNG, JPG, WebP, GIF, HEIC`) and **Documents** (`PDF, TXT, MD, CSV, JSON`) picker + drag-and-drop (up to 3 files, 3 MB total), with image thumbnails and color-coded `PDF` / `JSON` / `CSV` / `MD` / `TXT` preview tiles. Processed inline in memory with zero DB or file storage.
- **Offline voice dictation (`src/components/VoiceInputButton.tsx`):** Single-threaded Apache-2.0 Telegram `tinyasr.wasm` + Web Worker with `tinylid.bin.gz` auto-detection (`en` / `hi`), parallel preload while speaking, Cache API persistence, native browser mic permission prompt (`Permissions-Policy: microphone=(self)`), and a full-width animated recording bar.
- **Compressed shareable clarification links (`src/lib/clarify.ts`):** Click **Share link** on `/review/questions` to send a no-login `/clarify#z.<...>` form compressed with built-in `deflate-raw` (backward compatible with uncompressed links). Contains only open questions and short quotes—never leaks private edits or raw request text. Answers open straight back into `/review/reply#import=z.<...>`.
- **Multi-project `Briefs` sidebar & reply history (`src/lib/workspace.ts`):** Left `≡` sidebar storing up to 25 briefs in `localStorage` (auto-migrating legacy `v1` drafts), search/rename/delete, automatic reply snapshots with point-by-point diffs, and one-click version restore.
- **Derived Brief, Checklist & PDF sign-off (`src/lib/derive.ts`, `/review/print`):** Purely derived from confirmed points (negated constraints excluded from the deliverables checklist). Copy Markdown/text, download `.md`, or print/save a clean monochrome sign-off PDF.
- **Resilient UI & UX:** Collapsible **Original request** panel (`Read more / Show less` with seamless `mask-image` fade and click-to-highlight auto-expand), Overview defaulting to **Confirmed** (`Confirmed · Needs clarification · Conflict detected · Missing · All`), inline add/edit/delete, 3 example chips, 4-step **How it works** modal, bottom-right **Wallpaper Picker** (*Galaxy*, *Nature*, or custom upload), subtle Web Audio clicks, and `0px` horizontal overflow down to `360px` mobile.
- **Zero-DB privacy & sample demo:** No database, no accounts, no server-side logging of client text, and an offline saved sample demo inside empty `/review`.

## Routes

- `/` — Request input with photo/document uploads, offline voice dictation, 3 example chips, **How it works** modal, **Briefs** sidebar (`≡`), and Wallpaper Picker
- `/review` — Overview (opens on **Confirmed** by default) with **Feasibility check**, conflict/status filters, inline editing, and collapsible click-to-highlight source panel
- `/review/brief` — 11-section derived brief (`To be confirmed` for gaps) with overrides and copy
- `/review/checklist` — Confirmed deliverables and features checklist (negations excluded)
- `/review/questions` — Up to 8 ranked client questions (High → Low) + compressed **Share link**
- `/review/reply` — Client reply merge, `#import=` auto-fill, Before/After diffs, Accept/Reject, and reply version history with restore
- `/review/print` — Clean monochrome printable client sign-off brief / PDF export
- `/clarify` — No-login client clarification form loaded strictly from the URL `#hash`

API routes: `POST /api/analyse` (4.5 MB limit for inline media uploads), `POST /api/reply` (100 KB limit).

## Architecture

```
Browser (Next.js 16 App Router, React 19)
  ProjectProvider <-> localStorage (briefready:workspace:v2, legacy v1 migration)
  Input (/) + ReviewShell (/review/*) + /clarify + /review/print
  Pure derivations (derive.ts, export.ts, clarify.ts, workspace.ts, feasibility.ts)
  TinyASR Web Worker (/tinyasr/worker.js + /tinyasr/tinyasr.wasm + cached VAD/LID/model)
         |
         v  POST /api/analyse (<= 4.5 MB), POST /api/reply (<= 100 KB)
Server (stateless route handlers)
  Body size limits, IP rate limit (best effort), Zod validation
  @google/genai (cached client) + z.toJSONSchema(), temp 0.1
  gemini-3.1-flash-lite (12 s fallback -> gemini-3.5-flash-lite on timeout/503/404)
  30 s total budget, 1 JSON schema retry
  Quote verifier, conflict detector & rule engine (Rules 1–9)
```

No database, no user accounts, no cloud file storage, and no server-side logging of request or reply text.

## Setup

```bash
npm install
cp .env.example .env.local
# Set GEMINI_API_KEY (and optionally GEMINI_MODEL)
npm run dev
```

Open `http://localhost:3000`.

### Environment variables

| Variable | Scope | Default | Notes |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Server only | required for live calls | Google Gemini API key |
| `GEMINI_MODEL` | Server only | `gemini-3.1-flash-lite` | Model with structured JSON output support |

## Checks

```bash
npm run typecheck
npm run lint
npm test          # Vitest (13 files, 68 tests)
npm run build     # Next.js production build (12 static/dynamic routes)
npm run test:e2e  # Playwright (desktop Chrome + mobile Pixel 7)
```

Run `npx playwright install chromium` once locally before `npm run test:e2e`.

## Stack

Next.js 16, React 19, TypeScript (`strict`, `noUncheckedIndexedAccess`), Tailwind CSS v4, Zod v4, `@google/genai`, Framer Motion, `lucide-react`, Web Audio API, Telegram TinyASR (Apache-2.0 WASM), Vitest, Testing Library, Playwright.

## Privacy, security & accessibility

- `GEMINI_API_KEY` stays server-only; `Permissions-Policy` allows `microphone=(self)` while blocking camera/geolocation/third-party embeds.
- All user/model output renders as plain JSX text (never `dangerouslySetInnerHTML`).
- Client messages and uploaded media are wrapped/marked as untrusted data; claims are re-verified in code.
- Uploaded files are processed in memory and discarded immediately after analysis (only extracted text saves in browser `localStorage`).
- Clarification link payloads live strictly in the URL `#hash` (never sent to the server).
- Voice dictation runs entirely on-device inside a Web Worker; model files download once from Hugging Face and cache in the browser Cache API.
- Request text is never logged. In-memory IP rate limiting is best-effort per serverless instance.
- Accessibility: semantic landmarks, `aria-current="page"` navigation, visible focus rings, icon + label + WCAG AA contrast on statuses, `aria-live="polite"` announcements, `scroll-padding-top` for sticky headers, and in-page Start Over confirmation.

## Limitations

- Quote verification proves a phrase exists verbatim in the source text, not that the model interpreted nuanced intent correctly. Always review highlighted quotes before sending.
- For binary media uploads (PDFs, images), quotes are verified against Gemini's own extracted `sourceTranscript`—so always visually double-check blurry screenshots or complex tables.
- Paraphrased quotes are dropped to `Missing` rather than guessed.
- First-time offline voice dictation downloads `silero_vad.onnx.gz` (~1.9 MB), `tinylid.bin.gz` (~3.9 MB), and the detected language model (~32–33 MB) once from Hugging Face into browser cache; speed depends on connection speed and single-threaded WASM CPU performance.
- Briefs, reply history, and custom wallpapers save only in browser `localStorage` (no cross-device cloud sync).
- Rule-based internal conflict detection can occasionally flag intentionally phased requirements (e.g. "no online payment in Phase 1; UPI in Phase 2") for clarification.

## Disclosures

- **Libraries & services:** Next.js 16, React 19, TypeScript, Tailwind CSS v4, Zod v4, `@google/genai`, Framer Motion, `lucide-react`, Vitest, Testing Library, Playwright, Google Gemini API, Telegram TinyASR (Apache-2.0 WASM & Hugging Face model weights).
- **Decisions:** Implementation decisions are logged in [`DECISIONS.md`](./DECISIONS.md).

## Deploy (Vercel)

1. Push to GitHub and import the repo in Vercel.
2. Add `GEMINI_API_KEY` (and optional `GEMINI_MODEL=gemini-3.1-flash-lite`) in Environment Variables.
3. Deploy.
