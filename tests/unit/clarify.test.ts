import { describe, expect, it } from "vitest";
import {
  buildClarifyPayload,
  buildClarifyUrl,
  buildClarifyUrlCompressed,
  decodeClarifyPayload,
  decodeClarifyPayloadAsync,
  decodeReplyImportHash,
  decodeReplyImportHashAsync,
  encodeClarifyPayload,
  encodeReplyImportUrl,
  encodeReplyImportUrlCompressed,
  formatClarifyReplyText,
} from "@/lib/clarify";
import type { ProjectType } from "@/lib/schema";

const SAMPLE_PROJECT: ProjectType = {
  version: 1,
  requestText: "Secret internal draft text that must never leak. Need modern bakery site.",
  replies: [],
  points: [
    {
      id: "p1",
      category: "goal",
      status: "confirmed",
      statement: "Website for Sunrise Bakes",
      evidence: [{ source: "request", replyIndex: null, quote: "bakery site", start: 60, end: 71 }],
      origin: "ai",
      edited: false,
    },
    {
      id: "p2",
      category: "design",
      status: "unclear",
      statement: "Modern style (vague)",
      evidence: [{ source: "request", replyIndex: null, quote: "modern", start: 53, end: 59 }],
      origin: "rule",
      edited: false,
    },
  ],
  questions: [
    {
      id: "q1",
      pointIds: ["p2"],
      text: "What does 'modern' look like to you? वेबसाइट का स्टाइल?",
      priority: "high",
      reason: "Clarifies visual direction.",
    },
  ],
  briefOverrides: {
    "cat:budget": "Internal note: quote 40k minimum",
  },
};

describe("clarify share link encoding", () => {
  it("round-trips questions, priority, quote, and Unicode/Devanagari safely", () => {
    const payload = buildClarifyPayload(SAMPLE_PROJECT);
    const encoded = encodeClarifyPayload(payload);
    const decoded = decodeClarifyPayload(`#${encoded}`);
    expect(decoded).toEqual(payload);
    expect(decoded?.questions[0]?.quote).toBe("modern");
    expect(decoded?.questions[0]?.text).toContain("वेबसाइट");
  });

  it("never leaks private brief overrides or the full raw request text", () => {
    const url = buildClarifyUrl(SAMPLE_PROJECT, "https://briefready48.vercel.app");
    expect(url.startsWith("https://briefready48.vercel.app/clarify#")).toBe(true);
    const hash = url.slice(url.indexOf("#"));
    const decodedStr = JSON.stringify(decodeClarifyPayload(hash));
    expect(decodedStr).not.toContain("Secret internal draft");
    expect(decodedStr).not.toContain("40k minimum");
  });

  it("rejects malformed or tampered hashes gracefully", () => {
    expect(decodeClarifyPayload("")).toBeNull();
    expect(decodeClarifyPayload("#not-valid-base64!!!")).toBeNull();
    expect(decodeClarifyPayload(`#${btoa('{"v":1,"questions":[]}')}`)).toBeNull();
  });

  it("formats answers cleanly and skips empty items while keeping Not sure yet", () => {
    const text = formatClarifyReplyText([
      { questionText: "What is the launch date?", answer: "15 March 2027" },
      { questionText: "Budget?", answer: "   " },
      { questionText: "Who provides photos?", answer: "", notSure: true },
    ]);
    expect(text).toContain('Regarding "What is the launch date?": 15 March 2027');
    expect(text).not.toContain("Budget?");
    expect(text).toContain("Not sure yet");
  });

  it("round-trips reply import URL hashes cleanly", () => {
    const reply = "Regarding \"Pages?\": 4 pages — Home, Menu, About, Contact. बजट 25k.";
    const url = encodeReplyImportUrl(reply, "https://briefready48.vercel.app");
    expect(url.startsWith("https://briefready48.vercel.app/review/reply#import=")).toBe(true);
    const hash = url.slice(url.indexOf("#"));
    expect(decodeReplyImportHash(hash)).toBe(reply);
    expect(decodeReplyImportHash("#other=123")).toBeNull();
  });

  it("compresses clarify and reply-import URLs with deflate-raw while keeping legacy decoding", async () => {
    const bigProject: ProjectType = {
      ...SAMPLE_PROJECT,
      questions: Array.from({ length: 6 }, (_, i) => ({
        id: `q${i + 1}`,
        pointIds: ["p2"],
        text: `Question ${i + 1}: Which exact pages, features, and content assets should be included in launch scope?`,
        priority: i < 2 ? "high" : i < 4 ? "medium" : "low",
        reason: "Unconfirmed scope items cause avoidable rework during design and development.",
      })),
    };

    const plainUrl = buildClarifyUrl(bigProject, "https://briefready48.vercel.app");
    const shortUrl = await buildClarifyUrlCompressed(
      bigProject,
      "https://briefready48.vercel.app"
    );
    expect(shortUrl.length).toBeLessThan(plainUrl.length);
    const decoded = await decodeClarifyPayloadAsync(shortUrl.slice(shortUrl.indexOf("#")));
    expect(decoded).toEqual(buildClarifyPayload(bigProject));

    const longReply = "Regarding launch scope: ".repeat(12) + "बजट 25k.";
    const plainReply = encodeReplyImportUrl(longReply, "https://briefready48.vercel.app");
    const shortReply = await encodeReplyImportUrlCompressed(
      longReply,
      "https://briefready48.vercel.app"
    );
    expect(shortReply.length).toBeLessThan(plainReply.length);
    const decodedReply = await decodeReplyImportHashAsync(
      shortReply.slice(shortReply.indexOf("#"))
    );
    expect(decodedReply).toBe(longReply);
  });
});
