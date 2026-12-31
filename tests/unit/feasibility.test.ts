import { describe, expect, it } from "vitest";
import { assessFeasibility } from "@/lib/feasibility";
import { applyRules } from "@/lib/rules";

const KASHISH_BRIEF = `Hey, so basically I need an app for my startup. It's kind of like Instagram but for local businesses, you know? People should be able to discover shops nearby and book services. But I don't want it to be too complicated.

Budget is around ₹15k max, preferably less, and I need everything done in 2 weeks because we're launching soon. Design should be premium like Airbnb but also colourful and fun, maybe minimal idk.

Users should be able to create accounts, but signup nahi chahiye because people hate filling forms. Also add Google login, phone OTP and maybe guest access.

We need payments, but initially no online payment. Actually users should be able to pay online and cash dono. Businesses should have their own dashboards where they can manage bookings, products, customers and analytics.

App Android aur iPhone dono pe chahiye, but website bhi bana dena. It should work offline if possible. Notifications are important but don't send too many.

We might need an admin panel, not sure. Also add AI recommendations like Netflix. Security should be very strong. I don't have any logo, content or brand colours yet, but launch date cannot change.

Similar apps are Urban Company, Instagram and Google Maps. Make it unique though. Hosting, maintenance and everything should be included in the budget. Jaldi karna please, I don't have time for too many discussions.`;

describe("assessFeasibility", () => {
  it("flags an unrealistic mega-app request with concrete Phase 1 compromises", () => {
    const { points } = applyRules(KASHISH_BRIEF, { points: [], questions: [] });
    const report = assessFeasibility({ requestText: KASHISH_BRIEF, points });

    expect(report.rating).toBe("unrealistic");
    expect(report.label).toBe("Unrealistic as written");
    expect(report.items.length).toBeGreaterThanOrEqual(3);
    expect(report.items.length).toBeLessThanOrEqual(4);
    expect(report.items.some((i) => i.id === "feas-timeline-scope")).toBe(true);
    expect(report.items.some((i) => i.id === "feas-budget-scope")).toBe(true);
    expect(report.items.some((i) => i.id === "feas-clone-analogy")).toBe(true);
    for (const item of report.items) {
      expect(item.compromise.length).toBeGreaterThan(20);
    }
  });

  it("rates a clear, well-scoped website request as Realistic", () => {
    const simpleText =
      "Build a 4-page bakery website (Home, Menu, About, Contact) with a contact form. Launch on 30 March 2027. No login or payments needed.";
    const report = assessFeasibility({ requestText: simpleText, points: [] });

    expect(report.rating).toBe("realistic");
    expect(report.label).toBe("Realistic");
    expect(report.items).toHaveLength(0);
  });

  it("flags Uber-like requests in Hinglish as unrealistic / needs scoping", () => {
    const uberBrief =
      "Mujhe uber jaisa app chahiye for local cab booking, with live tracking and payments in 2 weeks.";
    const report = assessFeasibility({ requestText: uberBrief, points: [] });

    expect(report.rating).toBe("unrealistic");
    expect(report.items.some((i) => i.id === "feas-clone-analogy")).toBe(true);
  });
});
