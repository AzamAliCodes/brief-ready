# Architectural & Implementation Decisions

## D1. Tech stack, routes & versions
- Next.js 16 (App Router) with React 19, TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`), Tailwind CSS v4 (`@tailwindcss/postcss`).
- Dedicated routes: `/` (request input), `/review` (Points), `/review/brief`, `/review/checklist`, `/review/questions`, and `/review/reply`, sharing a sticky `SourcePanel` via `src/app/review/layout.tsx` and state via `ProjectProvider` (`localStorage` debounced at 120 ms with `pagehide` flush).
- Zod v4 (`z.toJSONSchema()`) for runtime validation and JSON Schema generation for `@google/genai`'s `responseJsonSchema`. Length/item bounds (`minLength`, `maxLength`, `minItems`, `maxItems`) are stripped before sending to Gemini to avoid constrained-decoding state overflow, while strict Zod validation runs on the parsed output.
- Google Gen AI SDK (`@google/genai`) configured server-side only via `GEMINI_API_KEY` and `GEMINI_MODEL` (defaulting to `gemini-3.1-flash-lite`, with automatic fallback to `gemini-3.5-flash-lite` on transient `503`/`404`). Client instance is cached by API key on warm invocations.

## D2. Request & reply verification pipeline
- Follows "No quote, no Confirmed": every AI-generated `confirmed` or `unclear` point must have an exact quote located in its source text using Unicode-aware word-boundary matching that normalises whitespace, casing, and curly/straight quotes while returning offsets into the **original** unmodified string.
- Shared `enforceQuoteSafety()` helper runs Rules 2, 3, and 4 on both initial request analysis and client reply updates so invariants never drift:
  - Rule 2 (number/date preservation): extracts numeric tokens, currency values, months, and quarters from a `confirmed` statement and checks they exist in the quote; otherwise downgrades to `unclear`.
  - Rule 3 (negation safety): inspects the 5 words preceding the quote start within the same clause **and** checks the quote itself for negation markers missing from the statement; widens the quote to include preceding negations and marks `unclear`.
  - Rule 4 (vague terms in statements): flags `confirmed` statements containing vague terms as `unclear`.
- Rule 5 (vague term coverage): uses strict interval overlap (`<` / `>`) against the PRD term map (`modern`, `clean`, `nice`, `attractive`, `professional`, `simple` → `design`; `quickly`, `soon`, `asap` → `deadline`; `fast`, `scalable`, `secure`, `responsive`, `user friendly`, `user-friendly` → `definition_of_done`; `a few`, `some`, `etc`, `similar to`, `basic` → `features`). Missing vague terms are added as `rule`-origin `unclear` points.
- Rule 6 (single-value conflicts): distinct `confirmed` statements in `deadline` or `budget` downgrade to `unclear`.
- Rule 7 (missing categories): every uncovered category from the 11-category list receives a `rule`-origin `missing` point.
- Rules 8 & 9 (questions): prunes links to dropped refs, fills uncovered important gaps with template questions, sorts High → Medium → Low then category order, and caps at 8.

## D3. Client reply merge semantics
- Replies are appended to `project.replies` with a 0-based `replyIndex`.
- Every AI update quote is verified against the new reply text via `locate()`. Unverified updates are dropped.
- `missing` or `unclear` targets receiving a clear `confirmed` update become `confirmed`.
- `confirmed` targets receiving a conflicting update become `unclear` and keep **both** existing and new reply evidence quotes.
- User-edited points (`edited: true`) are **never** automatically overwritten; they surface in `changes` with `needsAccept: true` for explicit Accept/Reject.
- Questions whose linked points are all `confirmed` are removed automatically.

## D4. Derived Brief & Checklist
- Brief sections and deliverables checklist are computed purely in `src/lib/derive.ts` from `points` and `briefOverrides` (`cat:<category>` for brief overrides and `chk:<pointId>` for checklist overrides, keeping `Project` v1 schema intact).
- Empty or non-confirmed brief sections display `"To be confirmed"`.
- Checklist includes only `confirmed` points in `deliverables` and `features` categories and **excludes negated constraints** (e.g. `"No customer login required"`), which remain visible under Brief → Features.

## D5. Demo sample fallback & error handling
- No live API key is committed. A pre-verified offline sample demo (`SAMPLE_REQUEST`, `createSampleProject()`) is clearly labelled as a **Sample demo result**.
- All API routes guard body size (≤ 100 KB → 413 `TOO_LARGE`), validate shapes with Zod (400 `INVALID_INPUT`), enforce best-effort in-memory IP rate limiting (429 `RATE_LIMITED`), enforce a 30 s budget (504 `TIMEOUT`), and retry once on invalid model JSON before returning 502 `MODEL_ERROR`. Request text is never logged.

## D6. Security, privacy & accessibility
- All AI/user text renders as plain JSX text (never `dangerouslySetInnerHTML`).
- Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) are set in `next.config.ts`.
- Start Over uses an in-page confirmation dialog (no `window.confirm`).
- Status indicators always pair icon + text label + WCAG AA contrast. `aria-live="polite"` announces loading, errors, and clipboard confirmations.
- `scroll-padding-top: 4.5rem` prevents sticky headers from covering scrolled targets on mobile and keyboard focus jumps.
