import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as analysePOST } from "@/app/api/analyse/route";
import { POST as replyPOST } from "@/app/api/reply/route";
import {
  ModelTimeoutError,
  generateAnalysis,
  setCustomGenerator,
} from "@/lib/ai/client";
import { resetRateLimits } from "@/lib/ratelimit";
import { applyRules } from "@/lib/rules";
import type { ProjectType } from "@/lib/schema";
import { FIXTURE_INJECTION, FIXTURE_MODERN_WEBSITE } from "../fixtures/cases";

function makeRequest(url: string, body: unknown, ip = "127.0.0.1"): Request {
  return new Request(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/analyse", () => {
  beforeEach(() => {
    resetRateLimits();
    setCustomGenerator(null);
  });

  afterEach(() => {
    setCustomGenerator(null);
  });

  it("returns 400 without calling model when input is too short", async () => {
    let called = false;
    setCustomGenerator(async () => {
      called = true;
      return "{}";
    });
    const res = await analysePOST(
      makeRequest("http://localhost/api/analyse", { text: "too short" })
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error.code).toBe("INVALID_INPUT");
    expect(called).toBe(false);
  });

  it("returns 413 when body exceeds the 4.5 MB multimodal limit", async () => {
    const huge = "a".repeat(Math.ceil(4.6 * 1024 * 1024));
    const res = await analysePOST(
      makeRequest("http://localhost/api/analyse", { text: huge })
    );
    expect(res.status).toBe(413);
    const json = await res.json();
    expect(json.error.code).toBe("TOO_LARGE");
  });

  it("extracts and verifies quotes from binary media attachments via sourceTranscript", async () => {
    let receivedAttachments = 0;
    setCustomGenerator(async ({ attachments }) => {
      receivedAttachments = attachments?.length ?? 0;
      return JSON.stringify({
        sourceTranscript: "[From scope.pdf]: Build a bakery site with 4 pages and no blog.",
        points: [
          {
            ref: "p1",
            category: "pages",
            status: "confirmed",
            statement: "Bakery site with 4 pages",
            quote: "4 pages",
          },
          {
            ref: "p2",
            category: "features",
            status: "confirmed",
            statement: "No blog included",
            quote: "no blog",
          },
        ],
        questions: [],
      });
    });

    const res = await analysePOST(
      makeRequest("http://localhost/api/analyse", {
        text: "",
        attachments: [
          {
            name: "scope.pdf",
            mimeType: "application/pdf",
            sizeBytes: 12,
            dataBase64: btoa("fake-pdf-bin"),
          },
        ],
      })
    );
    expect(res.status).toBe(200);
    expect(receivedAttachments).toBe(1);
    const json = await res.json();
    expect(json.sourceText).toContain("[From scope.pdf]");
    expect(json.points.some((p: { statement: string; status: string }) => p.statement.includes("4 pages") && p.status === "confirmed")).toBe(true);
  });

  it("returns verified points & questions on valid model response", async () => {
    setCustomGenerator(async () =>
      JSON.stringify(FIXTURE_MODERN_WEBSITE.modelOutput)
    );
    const res = await analysePOST(
      makeRequest("http://localhost/api/analyse", {
        text: FIXTURE_MODERN_WEBSITE.text,
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.points.length).toBeGreaterThanOrEqual(11);
    expect(json.questions.length).toBeLessThanOrEqual(8);
  });

  it("retries once on invalid model JSON and succeeds on second attempt", async () => {
    let calls = 0;
    setCustomGenerator(async () => {
      calls += 1;
      if (calls === 1) return "not valid json {";
      return JSON.stringify(FIXTURE_MODERN_WEBSITE.modelOutput);
    });
    const res = await analysePOST(
      makeRequest("http://localhost/api/analyse", {
        text: FIXTURE_MODERN_WEBSITE.text,
      })
    );
    expect(res.status).toBe(200);
    expect(calls).toBe(2);
  });

  it("returns 502 MODEL_ERROR when model returns invalid output twice", async () => {
    setCustomGenerator(async () => '{"wrong": true}');
    const res = await analysePOST(
      makeRequest("http://localhost/api/analyse", {
        text: FIXTURE_MODERN_WEBSITE.text,
      })
    );
    expect(res.status).toBe(502);
    const json = await res.json();
    expect(json.error.code).toBe("MODEL_ERROR");
  });

  it("drops made-up quotes returned by model", async () => {
    setCustomGenerator(async () =>
      JSON.stringify(FIXTURE_INJECTION.modelOutput)
    );
    const res = await analysePOST(
      makeRequest("http://localhost/api/analyse", {
        text: FIXTURE_INJECTION.text,
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    const budget = json.points.find(
      (p: { category: string }) => p.category === "budget"
    );
    expect(budget.status).toBe("missing");
  });

  it("throws ModelTimeoutError when the model exceeds the timeout budget", async () => {
    setCustomGenerator(
      () => new Promise((resolve) => setTimeout(() => resolve("{}"), 200))
    );
    await expect(
      generateAnalysis(FIXTURE_MODERN_WEBSITE.text, 25)
    ).rejects.toBeInstanceOf(ModelTimeoutError);
  });

  it("returns 429 RATE_LIMITED after exceeding burst limit", async () => {
    setCustomGenerator(async () =>
      JSON.stringify(FIXTURE_MODERN_WEBSITE.modelOutput)
    );
    let lastStatus = 200;
    for (let i = 0; i < 21; i++) {
      const res = await analysePOST(
        makeRequest(
          "http://localhost/api/analyse",
          { text: FIXTURE_MODERN_WEBSITE.text },
          "10.0.0.99"
        )
      );
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });
});

describe("POST /api/reply", () => {
  beforeEach(() => {
    resetRateLimits();
    setCustomGenerator(null);
  });

  afterEach(() => {
    setCustomGenerator(null);
  });

  it("merges a client reply and surfaces conflicts with both quotes", async () => {
    const initial = applyRules(
      "Build a bakery website. Launch deadline is 15 March.",
      {
        points: [
          {
            ref: "d1",
            category: "deadline",
            status: "confirmed",
            statement: "Launch deadline is 15 March",
            quote: "15 March",
          },
        ],
        questions: [],
      }
    );
    const project: ProjectType = {
      version: 1,
      requestText: "Build a bakery website. Launch deadline is 15 March.",
      replies: [],
      points: initial.points,
      questions: initial.questions,
      briefOverrides: {},
    };
    const deadlineId = project.points.find((p) => p.category === "deadline")!.id;

    setCustomGenerator(async () =>
      JSON.stringify({
        updates: [
          {
            targetPointId: deadlineId,
            category: "deadline",
            status: "confirmed",
            statement: "Launch deadline is 30 April",
            quote: "30 April",
            conflict: true,
          },
        ],
        newQuestions: [],
      })
    );

    const res = await replyPOST(
      makeRequest("http://localhost/api/reply", {
        project,
        reply: "Actually we moved launch to 30 April.",
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    const updated = json.points.find(
      (p: { id: string }) => p.id === deadlineId
    );
    expect(updated.status).toBe("unclear");
    expect(updated.evidence).toHaveLength(2);
    expect(json.changes).toHaveLength(1);
  });
});
