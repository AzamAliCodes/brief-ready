# BriefReady

Paste a client project request. Get a quote-verified brief, deliverables checklist, and prioritised client questions.

Rule: **no quote, no Confirmed.** The model extracts draft points; deterministic code checks every quote and rule before anything is shown.

## How BriefReady works

1. **Paste raw text** — Drop in the client's original email, chat message, or Hinglish note.
2. **Verify quotes** — Code checks every claim against the exact source wording, flags vague terms, detects conflicts, and marks missing decisions.
3. **Clarify & ship** — Edit and copy the quote-verified brief, deliverables checklist, and ranked client questions.
4. **Merge client replies** — Paste follow-up answers to resolve open gaps with Before/After diffs without overwriting your edits.

## What it does

- Side-by-side sticky **Original request** panel beside every `/review/*` page (stacks cleanly on mobile).
- Home (`/`) offers 3 quick example chips (*Bakery website*, *Conflicting deadlines*, *Hinglish request*), a 4-step **How it works** modal, and a bottom-right **Wallpaper Picker** (*Galaxy*, *Nature*, or custom uploaded image saved in `localStorage`).
- Overview (`/review`) opens on **Confirmed** by default (`Confirmed · Unclear · Missing · All`) with a slim `Scope clarity` bar and inline add/edit/delete controls.
- Click any Confirmed or Unclear point (or highlighted phrase) to cross-highlight its exact quote.
- Status badges pair icon, label, and WCAG AA contrast (`Confirmed`, `Unclear`, `Missing`).
- Verification pipeline (`src/lib/verify.ts`, `src/lib/vague.ts`, `src/lib/rules.ts`): drops unverified quotes, downgrades unsupported numbers/dates, catches preceding and embedded negations, flags vague terms, detects conflicting deadlines/budgets, fills missing categories, and caps questions at 8 sorted by rework risk.
- Brief and checklist are derived purely from confirmed points (`To be confirmed` for unsettled fields; checklist holds confirmed deliverables and features only, excluding negated constraints).
- Client reply merge (`src/lib/merge.ts`): verifies quotes against the reply, keeps entered text visible while merging and on errors, keeps both quotes on conflicts, shows Before/After diffs, and never overwrites user-edited points without clicking **Accept update**.
- Edits and overrides persist in `localStorage`. Copy any section (Markdown or plain text) or **Download `.md`** for the full pack.
- Offline saved sample demo is available inside the empty `/review` state with no API key required.
- Subtle Web Audio click feedback across controls and zero horizontal overflow down to `360px` mobile.

## Routes

- `/` — paste a client request, try example chips, open **How it works**, or customize wallpaper
- `/review` — Overview (opens on Confirmed by default) with filters, editing, and source highlighting
- `/review/brief` — 11-section derived brief with overrides and copy
- `/review/checklist` — confirmed deliverables and features checklist (negations excluded)
- `/review/questions` — ranked client questions (High → Low)
- `/review/reply` — paste a client reply, keep text visible while merging, and inspect Before/After diffs

All `/review/*` routes share the sticky `SourcePanel` via `src/app/review/layout.tsx`.

## Architecture

```
Browser (Next.js 16 App Router, React 19)
  ProjectProvider (src/components/ProjectProvider.tsx) <-> localStorage (debounced, Zod-validated)
  Input (/) and shared ReviewShell (/review/*)
  Pure derivations (src/lib/derive.ts, src/lib/export.ts)
         |
         v  POST /api/analyse, POST /api/reply
Server (stateless route handlers)
  100 KB body limit, IP rate limit (best effort), Zod validation
  @google/genai (cached client) + z.toJSONSchema(), temp 0.1, 30 s budget, 1 retry
  Quote verifier and rule engine
```

No database, no accounts, and no server-side logging of request text.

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
npm test          # Vitest unit, rule, merge, UI, and mocked API tests
npm run build
npm run test:e2e  # Playwright (desktop Chrome + mobile Pixel 7)
```

Run `npx playwright install chromium` once locally before `npm run test:e2e`.

## Stack

Next.js 16, React 19, TypeScript (`strict`, `noUncheckedIndexedAccess`), Tailwind CSS v4, Zod v4, `@google/genai`, Framer Motion, `lucide-react`, Web Audio API, Vitest, Testing Library, Playwright.

## Privacy, security & accessibility

- `GEMINI_API_KEY` stays server-only.
- All user/model output renders as plain JSX text (never `dangerouslySetInnerHTML`).
- Client messages are wrapped in `<request>` / `<reply>` tags and treated as untrusted data; claims are re-verified in code.
- Request text is never logged. Users are warned not to paste passwords or sensitive personal data.
- In-memory IP rate limiting is best-effort per serverless instance.
- Outputs are labelled as drafts to review before sending (visible on both desktop and mobile).
- Accessibility: semantic landmarks, `aria-current="page"` navigation, visible focus rings, icon + label + WCAG AA contrast on statuses, `aria-live="polite"` announcements, `scroll-padding-top` for sticky headers, and in-page Start Over confirmation.

## Testing & reliability evidence

- `npm run typecheck` — 0 errors (`strict` + `noUncheckedIndexedAccess`).
- `npm run lint` — 0 errors, 0 warnings.
- `npm test` — 6 Vitest suites, 38 tests covering `locate()`, Rules 1–9 (including embedded negation & strict overlap), reply merge conflicts, derived brief/checklist (excluding negated constraints), exporters, mocked API errors (`400`, `413`, `429`, `502`, retry, timeout), and routed UI states.
- `npm run test:e2e` — 4 Playwright tests across Desktop Chrome and Mobile Pixel 7 covering all `/review/*` routes, highlighting, reload persistence, reply merge, short-input blocking, empty `/review` state, and sample demo.
- `npm audit --omit=dev` — 0 vulnerabilities; `0px` horizontal overflow at `360px` mobile across all 6 routes.
- Live Gemini smoke test verified `POST /api/analyse` (`200 OK`, `0` offset mismatches) and `POST /api/reply` (`200 OK`, conflict preserved, `0` offset mismatches).
- Reliability issues caught & fixed during build: retired `gemini-2.5-flash` (`404`) replaced with `gemini-3.1-flash-lite` (+ `503`/`404` fallback); Zod length bounds stripped from Gemini JSON schema to prevent `400` state-limit overflow; embedded-negation bypass closed via shared `enforceQuoteSafety()`; negated constraints excluded from deliverables checklist; mobile scroll-overlap fixed by switching `scrollIntoView` to `auto`/`nearest` with `scroll-padding-top`.

## Deploy (Vercel)

1. Push to GitHub and import the repo in Vercel.
2. Add `GEMINI_API_KEY` (and optional `GEMINI_MODEL=gemini-3.1-flash-lite`) in Environment Variables.
3. Deploy.

## Limitations

- Quote verification proves a phrase exists verbatim in the source text, not that the model interpreted it correctly. Always check the highlighted quote.
- Paraphrased quotes are rejected rather than guessed.
- Vague-term rules target English; Hinglish/multilingual requests still quote original wording.
- No cross-device sync or project history (browser `localStorage` only).

## Disclosures

- **Libraries & services:** Next.js 16, React 19, TypeScript, Tailwind CSS v4, Zod v4, `@google/genai`, `lucide-react`, Vitest, Testing Library, Playwright, Google Gemini API.
- **Decisions & AI assistance:** Implementation decisions are logged in [`DECISIONS.md`](./DECISIONS.md). Code, tests, and documentation were built with AI coding assistant support.

## Roadmap

- Shareable client clarification links (sign-in-free inline question form importing back into `/review/reply`).
- Hinglish and multilingual vague-term & negation verification rules with a 30+ prompt benchmark suite.
- Multi-project local workspace, reply-to-reply revision diff history, and printable client sign-off PDF export.
