import { describe, expect, it } from "vitest";
import { detectInternalConflicts } from "@/lib/conflicts";
import { applyRules } from "@/lib/rules";
import { findVagueTerms } from "@/lib/vague";

const KASHISH_WHATSAPP_REQUEST = `Hey, so basically I need an app for my startup. It's kind of like Instagram but for local businesses, you know? People should be able to discover shops nearby and book services. But I don't want it to be too complicated.

Budget is around ₹15k max, preferably less, and I need everything done in 2 weeks because we're launching soon. Design should be premium like Airbnb but also colourful and fun, maybe minimal idk.

Users should be able to create accounts, but signup nahi chahiye because people hate filling forms. Also add Google login, phone OTP and maybe guest access.

We need payments, but initially no online payment. Actually users should be able to pay online and cash dono. Businesses should have their own dashboards where they can manage bookings, products, customers and analytics.

App Android aur iPhone dono pe chahiye, but website bhi bana dena. It should work offline if possible. Notifications are important but don't send too many.

We might need an admin panel, not sure. Also add AI recommendations like Netflix. Security should be very strong. I don't have any logo, content or brand colours yet, but launch date cannot change.

Similar apps are Urban Company, Instagram and Google Maps. Make it unique though. Hosting, maintenance and everything should be included in the budget. Jaldi karna please, I don't have time for too many discussions.`;

describe("internal conflict and analogy detection", () => {
  it("flags all major contradictions in a real mixed English/Hinglish startup brief", () => {
    const conflicts = detectInternalConflicts(KASHISH_WHATSAPP_REQUEST);
    const ids = conflicts.map((c) => c.id);

    expect(ids).toContain("conflict-payment");
    expect(ids).toContain("conflict-signup");
    expect(ids).toContain("conflict-design");
    expect(ids).toContain("conflict-assets-deadline");
    expect(ids).toContain("conflict-scope-timeline");

    for (const c of conflicts) {
      expect(c.evidence.length).toBeGreaterThanOrEqual(2);
      for (const ev of c.evidence) {
        expect(KASHISH_WHATSAPP_REQUEST.slice(ev.start, ev.end)).toBe(ev.quote);
      }
    }
  });

  it("flags open-ended analogies like Netflix/Airbnb and injects conflict points & high-priority questions", () => {
    const vagueHits = findVagueTerms(KASHISH_WHATSAPP_REQUEST);
    const quotes = vagueHits.map((h) => h.quote.toLowerCase());
    expect(quotes.some((q) => q.includes("netflix"))).toBe(true);
    expect(quotes.some((q) => q.includes("airbnb"))).toBe(true);
    expect(quotes.some((q) => q.includes("jaldi"))).toBe(true);

    const { points, questions } = applyRules(KASHISH_WHATSAPP_REQUEST, {
      points: [],
      questions: [],
    });
    const flaggedConflicts = points.filter((p) => p.conflict);
    expect(flaggedConflicts.length).toBeGreaterThanOrEqual(5);
    expect(questions.some((q) => q.priority === "high")).toBe(true);
  });
});
