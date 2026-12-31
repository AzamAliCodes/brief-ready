import type { PointType, ProjectType } from "./schema";

export type FeasibilityRating = "realistic" | "needs_scoping" | "unrealistic";

export interface FeasibilityItem {
  id: string;
  severity: "high" | "medium";
  quote?: string;
  issue: string;
  compromise: string;
}

export interface FeasibilityReport {
  rating: FeasibilityRating;
  label: string;
  items: FeasibilityItem[];
}

const MAJOR_PLATFORMS_RE = [
  { re: /\bandroid\b/i, label: "Android app" },
  { re: /\b(?:iphone|ios)\b/i, label: "iOS app" },
  { re: /\bwebsite\b/i, label: "Website" },
  { re: /\bdashboards?\b/i, label: "Business dashboards" },
  { re: /\badmin\s+panel\b/i, label: "Admin panel" },
  { re: /\bai\s+recommendations?\b/i, label: "AI recommendations" },
  { re: /\boffline\b/i, label: "Offline mode" },
  { re: /\banalytics\b/i, label: "Analytics" },
  { re: /\bpayments?\b/i, label: "Payments" },
] as const;

const GIANT_APPS_LIST =
  "uber|netflix|instagram|airbnb|amazon|swiggy|zomato|youtube|whatsapp|urban\\s+company|google\\s+maps|spotify|tiktok|linkedin|flipkart";
const GIANT_APPS_RE = new RegExp(
  `\\b(?:like|jaisa|jaise|similar\\s+to)\\s+(?:an?\\s+)?(${GIANT_APPS_LIST})\\b|\\b(${GIANT_APPS_LIST})\\s+(?:jaisa|jaise|type|clone)\\b`,
  "gi"
);

function parseBudgetInr(text: string): number | null {
  const inrMatch = text.match(/₹\s*(\d+(?:\.\d+)?)\s*(k|l|lac|lakh)?/i);
  if (inrMatch) {
    const val = Number.parseFloat(inrMatch[1] ?? "0");
    const unit = (inrMatch[2] ?? "").toLowerCase();
    if (!Number.isFinite(val) || val <= 0) return null;
    if (unit === "k") return val * 1000;
    if (unit === "l" || unit === "lac" || unit === "lakh") return val * 100000;
    return val;
  }
  const rsMatch = text.match(/\b(?:rs\.?|inr)\s*(\d+(?:\.\d+)?)\s*(k|l|lac|lakh)?\b/i);
  if (rsMatch) {
    const val = Number.parseFloat(rsMatch[1] ?? "0");
    const unit = (rsMatch[2] ?? "").toLowerCase();
    if (!Number.isFinite(val) || val <= 0) return null;
    if (unit === "k") return val * 1000;
    if (unit === "l" || unit === "lac" || unit === "lakh") return val * 100000;
    return val;
  }
  return null;
}

function parseBudgetUsd(text: string): number | null {
  const m = text.match(/\$\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k)?/i);
  if (!m) return null;
  const val = Number.parseFloat((m[1] ?? "0").replace(/,/g, ""));
  if (!Number.isFinite(val) || val <= 0) return null;
  return m[2]?.toLowerCase() === "k" ? val * 1000 : val;
}

function hasTightTimeline(text: string): string | null {
  const m = text.match(
    /\b(?:in\s+)?(?:1|one|2|two)\s+weeks?\b|\b(?:1|2|one|two)\s+hafte\b|\b(?:7|10|14)\s+days?\b/i
  );
  return m ? m[0].trim() : null;
}

/**
 * Pure deterministic feasibility check derived directly from the client request
 * and verified points (zero extra AI call). Surfaces unrealistic expectations
 * paired with practical Phase 1 compromises.
 */
export function assessFeasibility(
  project: Pick<ProjectType, "requestText" | "points">
): FeasibilityReport {
  const text = project.requestText;
  const items: FeasibilityItem[] = [];

  const matchedScope = MAJOR_PLATFORMS_RE.filter((entry) => entry.re.test(text));
  const tightTimeline = hasTightTimeline(text);
  const budgetInr = parseBudgetInr(text);
  const budgetUsd = parseBudgetUsd(text);
  const lowBudget =
    (budgetInr !== null && budgetInr <= 30_000) ||
    (budgetUsd !== null && budgetUsd <= 500);
  const includesOngoing =
    /hosting[,\s]+(?:and\s+)?maintenance|maintenance\s+(?:and\s+hosting\s+)?(?:should\s+be\s+)?included/i.test(
      text
    );

  // 1. Tight timeline vs multi-platform / heavy scope
  if (tightTimeline && matchedScope.length >= 3) {
    items.push({
      id: "feas-timeline-scope",
      severity: "high",
      quote: tightTimeline,
      issue: `${matchedScope.length} major deliverables inside "${tightTimeline}" isn't realistic for production quality.`,
      compromise:
        "Ship 1 responsive web MVP flow first (e.g., browse + book); push native apps, dashboards, and AI to Phase 2.",
    });
  }

  // 2. Low budget vs broad scope / included hosting & maintenance
  if (lowBudget && (matchedScope.length >= 2 || includesOngoing)) {
    const budgetText =
      budgetInr !== null
        ? `₹${Math.round(budgetInr / 1000)}k`
        : `$${budgetUsd}`;
    items.push({
      id: "feas-budget-scope",
      severity: "high",
      quote: budgetText,
      issue: includesOngoing
        ? `${budgetText} budget won't sustainably cover full build plus ongoing hosting & maintenance.`
        : `${budgetText} budget is too tight for ${matchedScope.length} requested modules at once.`,
      compromise:
        "Cut Phase 1 to a core prototype or landing + booking form, and quote hosting/maintenance as a separate monthly plan.",
    });
  }

  // 3. Giant-platform clone analogies (e.g. "like Uber", "like Netflix")
  const giantMatches = new Set<string>();
  let gm: RegExpExecArray | null;
  GIANT_APPS_RE.lastIndex = 0;
  while ((gm = GIANT_APPS_RE.exec(text)) !== null) {
    const name = (gm[1] ?? gm[2])?.trim();
    if (name) giantMatches.add(name);
  }
  if (giantMatches.size > 0) {
    const names = [...giantMatches].slice(0, 3);
    items.push({
      id: "feas-clone-analogy",
      severity: giantMatches.size >= 2 || tightTimeline || lowBudget ? "high" : "medium",
      quote: `like ${names.join(", ")}`,
      issue: `Rebuilding ${names.join("/")}-level breadth takes months of product, infra, and design work.`,
      compromise:
        "Pick the single core action users need on day one (e.g., discover nearby shops + submit a booking request) instead of copying every feature.",
    });
  }

  // 4. Custom AI recommendations on a small launch
  if (/\bai\s+recommendations?\b/i.test(text) && (lowBudget || tightTimeline || giantMatches.size > 0)) {
    items.push({
      id: "feas-ai-recs",
      severity: "medium",
      issue: "Personalized AI recommendations need real user data and ongoing tuning.",
      compromise:
        "Start with simple category, location, or popularity sorting—add AI personalization once usage data exists.",
    });
  }

  // 5. Missing brand assets/content with a fixed launch date
  const missingAssets =
    /(?:don['’]?t|do\s+not)\s+have\s+(?:any\s+)?(?:logo|content|brand\s+colou?rs?)/i.test(
      text
    );
  const fixedDate =
    /launch\s+date\s+can(?:not|['’]t)\s+change|fixed\s+(?:deadline|launch\s+date)|hard\s+deadline/i.test(
      text
    );
  if (missingAssets && fixedDate) {
    items.push({
      id: "feas-assets-deadline",
      severity: "medium",
      issue: "Missing logo/content/brand colours conflicts with a locked launch date.",
      compromise:
        "Launch with a clean neutral template + placeholder copy, or shift the deadline by the content delivery delay.",
    });
  }

  // 6. Offline mode + real-time bookings/payments
  if (/\boffline\b/i.test(text) && /\b(?:book|booking|bookings|payment|payments)\b/i.test(text)) {
    items.push({
      id: "feas-offline-sync",
      severity: "medium",
      issue: "Full offline bookings/payments risk double-booking and payment sync failures.",
      compromise:
        "Cache shop listings for offline viewing, and require an active connection for live bookings and payments.",
    });
  }

  // 7. Unresolved internal conflicts
  const conflictCount = project.points.filter((p: PointType) => p.conflict).length;
  if (conflictCount > 0 && items.length < 4) {
    items.push({
      id: "feas-conflicts",
      severity: conflictCount >= 2 ? "high" : "medium",
      issue: `${conflictCount} conflicting requirement${conflictCount === 1 ? "" : "s"} found in the brief.`,
      compromise:
        "Get a written yes/no on each conflict before quoting cost or locking a delivery date.",
    });
  }

  const highCount = items.filter((i) => i.severity === "high").length;
  const rating: FeasibilityRating =
    highCount >= 1
      ? "unrealistic"
      : items.length >= 1
        ? "needs_scoping"
        : "realistic";

  const label =
    rating === "unrealistic"
      ? "Unrealistic as written"
      : rating === "needs_scoping"
        ? "Needs scoping"
        : "Realistic";

  return {
    rating,
    label,
    items: items.slice(0, 4),
  };
}
