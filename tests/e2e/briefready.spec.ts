import { expect, test } from "@playwright/test";

test("full multi-route BriefReady flow: /, /review, /review/brief, /review/checklist, /review/questions, /review/reply", async ({
  page,
}) => {
  const sampleText =
    "Build a modern website quickly for our bakery. No login needed for customers.";

  await page.route("**/api/analyse", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        points: [
          {
            id: "p1",
            category: "deliverables",
            status: "confirmed",
            statement: "A bakery website",
            origin: "ai",
            edited: false,
            evidence: [
              {
                source: "request",
                replyIndex: null,
                quote: "website",
                start: 15,
                end: 22,
              },
            ],
          },
          {
            id: "p2",
            category: "design",
            status: "unclear",
            statement: "Modern style (vague term)",
            origin: "ai",
            edited: false,
            evidence: [
              {
                source: "request",
                replyIndex: null,
                quote: "modern",
                start: 8,
                end: 14,
              },
            ],
          },
          {
            id: "p3",
            category: "deadline",
            status: "unclear",
            statement: "Requested quickly without a date",
            origin: "ai",
            edited: false,
            evidence: [
              {
                source: "request",
                replyIndex: null,
                quote: "quickly",
                start: 23,
                end: 30,
              },
            ],
          },
          {
            id: "p4",
            category: "pages",
            status: "missing",
            statement: "Pages not specified in the request",
            origin: "rule",
            edited: false,
            evidence: [],
          },
        ],
        questions: [
          {
            id: "q1",
            pointIds: ["p4"],
            text: "Which exact pages do you need?",
            priority: "high",
            reason: "Page count drives the whole build scope.",
          },
        ],
      }),
    });
  });

  await page.route("**/api/reply", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        points: [
          {
            id: "p1",
            category: "deliverables",
            status: "confirmed",
            statement: "A bakery website",
            origin: "ai",
            edited: false,
            evidence: [
              {
                source: "request",
                replyIndex: null,
                quote: "website",
                start: 15,
                end: 22,
              },
            ],
          },
          {
            id: "p2",
            category: "design",
            status: "unclear",
            statement: "Modern style (vague term)",
            origin: "ai",
            edited: false,
            evidence: [
              {
                source: "request",
                replyIndex: null,
                quote: "modern",
                start: 8,
                end: 14,
              },
            ],
          },
          {
            id: "p3",
            category: "deadline",
            status: "unclear",
            statement: "Requested quickly without a date",
            origin: "ai",
            edited: false,
            evidence: [
              {
                source: "request",
                replyIndex: null,
                quote: "quickly",
                start: 23,
                end: 30,
              },
            ],
          },
          {
            id: "p4",
            category: "pages",
            status: "confirmed",
            statement: "4 pages: Home, Menu, About, Contact",
            origin: "ai",
            edited: false,
            evidence: [
              {
                source: "reply",
                replyIndex: 0,
                quote: "4 pages: Home, Menu, About, Contact",
                start: 8,
                end: 43,
              },
            ],
          },
        ],
        questions: [],
        changes: [
          {
            pointId: "p4",
            before: {
              id: "p4",
              category: "pages",
              status: "missing",
              statement: "Pages not specified in the request",
              origin: "rule",
              edited: false,
              evidence: [],
            },
            after: {
              id: "p4",
              category: "pages",
              status: "confirmed",
              statement: "4 pages: Home, Menu, About, Contact",
              origin: "ai",
              edited: false,
              evidence: [
                {
                  source: "reply",
                  replyIndex: 0,
                  quote: "4 pages: Home, Menu, About, Contact",
                  start: 8,
                  end: 43,
                },
              ],
            },
            needsAccept: false,
          },
        ],
      }),
    });
  });

  // 1. Input screen on /
  await page.goto("/");
  await page.getByLabel("Original client request").fill(sampleText);
  await page.getByRole("button", { name: "Analyse request" }).click();

  // 2. Navigates to /review and defaults to Confirmed points
  await expect(page).toHaveURL(/\/review$/);
  await expect(page.getByText("A bakery website")).toBeVisible();
  await expect(page.getByText("Modern style (vague term)")).toBeHidden();

  // 3. Status filter + cross-highlighting work
  const filterGroup = page.getByRole("group", { name: "Filter points by status" });
  await filterGroup.getByRole("button", { name: /^Needs clarification/i }).click();
  await expect(page.getByText("A bakery website")).toBeHidden();
  await page.getByText("Modern style (vague term)").click();
  await expect(
    page.locator('mark[data-point-id="p2"][data-selected="true"]')
  ).toHaveText("modern");
  await filterGroup.getByRole("button", { name: /^All/i }).click();
  await expect(page.getByText("A bakery website")).toBeVisible();

  // 5. Real /review/brief route + persistence on direct reload
  const nav = page.getByRole("navigation", { name: "Review sections" });
  await nav.getByRole("link", { name: /^Brief/i }).click();
  await expect(page).toHaveURL(/\/review\/brief$/);
  await page.getByRole("button", { name: "Edit Goal" }).click();
  await page.getByPlaceholder(/Enter confirmed brief text/i).fill("Grow bakery orders");
  await page.getByRole("button", { name: "Save override" }).click();
  await expect(page.getByText("Grow bakery orders")).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/\/review\/brief$/);
  await expect(page.getByText("Grow bakery orders")).toBeVisible();

  // 6. Real /review/checklist route
  await nav.getByRole("link", { name: /^Checklist/i }).click();
  await expect(page).toHaveURL(/\/review\/checklist$/);
  await expect(page.getByText("A bakery website")).toBeVisible();

  // 7. Real /review/questions route
  await nav.getByRole("link", { name: /^Questions/i }).click();
  await expect(page).toHaveURL(/\/review\/questions$/);
  await expect(page.getByText("Which exact pages do you need?")).toBeVisible();

  // 8. Real /review/reply route merges client reply
  await nav.getByRole("link", { name: /^Reply/i }).click();
  await expect(page).toHaveURL(/\/review\/reply$/);
  await page
    .getByLabel("Paste the client's reply")
    .fill("We need 4 pages: Home, Menu, About, Contact.");
  await page.getByRole("button", { name: "Update from reply" }).click();
  await expect(page.getByText("Changes applied (1)")).toBeVisible();
  await expect(page.getByText("4 pages: Home, Menu, About, Contact").first()).toBeVisible();

  // 9. Start over clears and returns to /
  await page.getByRole("button", { name: "Start over" }).click();
  await page.getByRole("button", { name: "Yes, clear" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", {
      name: /Turn a messy client message into a clear brief/i,
    })
  ).toBeVisible();
});

test("blocks short input, handles direct empty /review visit, and loads sample demo", async ({
  page,
}) => {
  let apiCalled = false;
  await page.route("**/api/analyse", async (route) => {
    apiCalled = true;
    await route.abort();
  });

  await page.goto("/");
  await page.getByLabel("Original client request").fill("Too short");
  await expect(
    page.getByRole("button", { name: "Analyse request" })
  ).toBeDisabled();
  await expect(page.getByText(/minimum 20/i)).toBeVisible();
  expect(apiCalled).toBe(false);

  // Direct visit to /review with no saved draft shows clean empty state
  await page.goto("/review");
  await expect(page.getByText("No active brief yet")).toBeVisible();
  await page.getByRole("button", { name: /Try saved sample demo/i }).click();
  await expect(page.getByText(/Sample demo result:/i)).toBeVisible();
});
