import { applyRules } from "./rules";
import type { ModelAnalysisOutputType, ProjectType } from "./schema";

export const SAMPLE_REQUEST =
  "Hi! We need a modern website built quickly for our local bakery, Sunrise Bakes. It should look clean and professional, work well on phones, and let customers see our menu. No login needed for customers. Can you also make it fast and add a few extra touches so it feels similar to top artisan bakeries?";

export const QUICK_EXAMPLES: ReadonlyArray<{
  label: string;
  text: string;
}> = [
  {
    label: "Bakery website",
    text: SAMPLE_REQUEST,
  },
  {
    label: "Conflicting deadlines",
    text: "We need a clean landing page for our SaaS beta. Marketing needs it live by 10 March, though engineering said launch is 25 April. No payments needed yet. Should feel fast and scalable.",
  },
  {
    label: "Hinglish request",
    text: "Bhai ek simple website banani hai mere coaching center ke liye, fees aur batch timing dikhani hai. Mobile pe smooth chalni chahiye aur ASAP chahiye.",
  },
];

export const SAMPLE_REPLY =
  "Sure! We need 4 pages: Home, Menu, About, and Contact. Launch deadline is 15 March 2027. We will provide all menu photos and copy by 1 March.";

const SAMPLE_MODEL_OUTPUT: ModelAnalysisOutputType = {
  points: [
    {
      ref: "r1",
      category: "goal",
      status: "confirmed",
      statement: "Website for local bakery Sunrise Bakes",
      quote: "for our local bakery, Sunrise Bakes",
    },
    {
      ref: "r2",
      category: "deliverables",
      status: "confirmed",
      statement: "A website for Sunrise Bakes",
      quote: "website",
    },
    {
      ref: "r3",
      category: "features",
      status: "confirmed",
      statement: "Customers can view the bakery menu",
      quote: "let customers see our menu",
    },
    {
      ref: "r4",
      category: "features",
      status: "confirmed",
      statement: "No customer login required",
      quote: "No login needed for customers",
    },
    {
      ref: "r5",
      category: "design",
      status: "unclear",
      statement: "Modern visual style (needs concrete references)",
      quote: "modern",
    },
    {
      ref: "r6",
      category: "design",
      status: "unclear",
      statement: "Clean look (needs examples or guidelines)",
      quote: "clean",
    },
    {
      ref: "r7",
      category: "design",
      status: "unclear",
      statement: "Professional look (subjective term)",
      quote: "professional",
    },
    {
      ref: "r8",
      category: "deadline",
      status: "unclear",
      statement: "Requested quickly without a target date",
      quote: "quickly",
    },
    {
      ref: "r9",
      category: "platform",
      status: "confirmed",
      statement: "Must work well on mobile phones",
      quote: "work well on phones",
    },
    {
      ref: "r10",
      category: "definition_of_done",
      status: "unclear",
      statement: "Needs to be fast (no measurable speed target)",
      quote: "fast",
    },
    {
      ref: "r11",
      category: "features",
      status: "unclear",
      statement: "A few unspecified extra touches",
      quote: "a few extra touches",
    },
    {
      ref: "r12",
      category: "features",
      status: "unclear",
      statement: "Similar to top artisan bakeries (no concrete references)",
      quote: "similar to top artisan bakeries",
    },
  ],
  questions: [
    {
      pointRefs: ["r8"],
      text: "What exact date do you need the bakery website to launch?",
      priority: "high",
      reason: "Schedule drives scope and timeline decisions.",
    },
    {
      pointRefs: ["r11", "r12"],
      text: "Which specific 'extra touches' and reference bakery websites do you have in mind?",
      priority: "high",
      reason: "Unbounded extras cause major rework during development.",
    },
    {
      pointRefs: ["r5", "r6", "r7"],
      text: "Do you have brand colours, fonts, or 2–3 reference sites you like?",
      priority: "medium",
      reason: "Words like modern, clean, and professional mean different things.",
    },
    {
      pointRefs: ["r10"],
      text: "What performance target matters to you (for example, mobile load under 2 seconds)?",
      priority: "medium",
      reason: "Gives a clear, testable definition of 'fast'.",
    },
  ],
};

export function createSampleProject(): ProjectType {
  const { points, questions } = applyRules(SAMPLE_REQUEST, SAMPLE_MODEL_OUTPUT);
  return {
    version: 1,
    requestText: SAMPLE_REQUEST,
    replies: [],
    points,
    questions,
    briefOverrides: {},
  };
}
