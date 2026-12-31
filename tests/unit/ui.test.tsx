import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InputScreen } from "@/components/InputScreen";
import { ProjectProvider } from "@/components/ProjectProvider";
import { ReviewShell } from "@/components/ReviewShell";
import ReviewPointsPage from "@/app/review/page";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => "/review",
}));

describe("BriefReady routed UI", () => {
  beforeEach(() => {
    window.localStorage.clear();
    pushMock.mockReset();
  });

  it("opens the How it works dialog and populates quick examples on /", async () => {
    const user = userEvent.setup();
    render(
      <ProjectProvider>
        <InputScreen />
      </ProjectProvider>
    );

    expect(
      screen.getByRole("heading", {
        name: /Turn a messy client message into a clear brief/i,
      })
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /How it works/i }));
    expect(
      screen.getByRole("dialog", { name: /How it works/i })
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Close/i }));

    await user.click(screen.getByRole("button", { name: /Bakery website/i }));
    expect(
      (screen.getByLabelText("Original client request") as HTMLTextAreaElement)
        .value
    ).toContain("Sunrise Bakes");
  });

  it("keeps pasted text when /api/analyse returns an error", async () => {
    const user = userEvent.setup();
    const originalFetch = global.fetch;
    global.fetch = async () =>
      new Response(
        JSON.stringify({
          error: {
            code: "MODEL_ERROR",
            message: "Quota exceeded for demo test.",
          },
        }),
        { status: 502, headers: { "Content-Type": "application/json" } }
      );

    try {
      render(
        <ProjectProvider>
          <InputScreen />
        </ProjectProvider>
      );
      const text = "Build a clean landing page for our studio by next Friday.";
      const textarea = screen.getByLabelText("Original client request");
      await user.type(textarea, text);
      await user.click(
        screen.getByRole("button", { name: /Analyse request/i })
      );

      expect(await screen.findByRole("alert")).toHaveTextContent(
        /Quota exceeded for demo test/i
      );
      expect(textarea).toHaveValue(text);
    } finally {
      global.fetch = originalFetch;
    }
  });

  it("renders ReviewShell empty state, highlights clicked points, and confirms start over", async () => {
    const user = userEvent.setup();
    render(
      <ProjectProvider>
        <ReviewShell>
          <ReviewPointsPage />
        </ReviewShell>
      </ProjectProvider>
    );

    expect(screen.getByText("No active brief yet")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Try saved sample demo/i })
    );

    expect(screen.getByText(/Sample demo result:/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Needs clarification\s+\d+$/i }));
    await user.click(screen.getByText(/Modern visual style/i));

    const marks = document.querySelectorAll('mark[data-selected="true"]');
    expect(marks.length).toBeGreaterThanOrEqual(1);
    expect(marks[0]?.textContent?.toLowerCase()).toContain("modern");

    await user.click(screen.getByRole("button", { name: /Start over/i }));
    expect(
      screen.getByRole("alertdialog", { name: /Confirm starting over/i })
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Yes, clear/i }));
    expect(pushMock).toHaveBeenCalledWith("/");
  });
});
