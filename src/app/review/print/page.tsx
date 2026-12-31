"use client";

import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useProject } from "@/components/ProjectProvider";
import { deriveBrief, deriveChecklist } from "@/lib/derive";
import { assessFeasibility } from "@/lib/feasibility";
import { deriveProjectTitle } from "@/lib/workspace";

export default function ReviewPrintPage() {
  const { state } = useProject();

  if (!state.hydrated) {
    return (
      <div className="p-10 text-center text-sm text-ink-muted">
        Preparing printable brief…
      </div>
    );
  }

  if (!state.project) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <div className="glass-panel rounded-3xl p-8">
          <h1 className="text-lg font-semibold text-white">No brief to export</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Analyse a project request first, then open Print / PDF.
          </p>
          <Link
            href="/"
            className="glass-btn-ink mt-5 inline-flex rounded-full px-5 py-2 text-xs font-semibold"
          >
            Go to BriefReady
          </Link>
        </div>
      </div>
    );
  }

  const project = state.project;
  const title = deriveProjectTitle(project);
  const brief = deriveBrief(project);
  const checklist = deriveChecklist(project);
  const feasibility = assessFeasibility(project);
  const confirmed = project.points.filter((p) => p.status === "confirmed").length;
  const conflicts = project.points.filter((p) => p.conflict).length;
  const needsClarification = project.points.filter(
    (p) => p.status === "unclear" && !p.conflict
  ).length;
  const missing = project.points.filter((p) => p.status === "missing").length;
  const today = new Date().toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="min-h-screen px-4 py-6 print:min-h-0 print:bg-white print:p-0">
      {/* Screen-only toolbar */}
      <div
        data-print-hide
        className="glass-dock mx-auto mb-6 flex max-w-[800px] items-center justify-between gap-3 rounded-full px-4 py-2.5 print:hidden"
      >
        <Link
          href="/review"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to review</span>
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="glass-btn-ink inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold hover:opacity-90"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Print / Save PDF</span>
        </button>
      </div>

      {/* Crisp black-and-white editorial client sign-off document */}
      <article className="mx-auto max-w-[800px] rounded-2xl bg-white p-8 text-[#111111] shadow-2xl sm:p-11 print:max-w-none print:rounded-none print:p-6 print:shadow-none">
        <div className="mb-3 h-[2px] bg-[#111111]" />
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#111111] pb-4">
          <div>
            <p className="text-[10px] font-bold tracking-[0.1em] uppercase text-[#555555]">
              BriefReady &middot; Draft Project Brief
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-black">
              {title}
            </h1>
            <p className="mt-0.5 text-xs text-[#444444]">
              Prepared on {today} &middot; {confirmed} confirmed &middot;{" "}
              {needsClarification} needs clarification
              {conflicts > 0 ? ` · ${conflicts} conflict detected` : ""} &middot;{" "}
              {missing} missing
            </p>
          </div>
          <span className="border border-[#111111] px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase text-[#111111]">
            Draft — review before sign-off
          </span>
        </div>

        {/* 1. Original Request */}
        <section className="mt-6">
          <h2 className="border-b border-[#111111] pb-1 text-xs font-bold tracking-wider uppercase">
            1. Original Client Request
          </h2>
          <p className="mt-2 whitespace-pre-wrap rounded border border-[#d6d6d0] bg-[#f7f7f4] p-3 text-xs leading-relaxed text-[#222222]">
            {project.requestText}
          </p>
          {project.replies.map((reply, idx) => (
            <div key={idx} className="mt-2">
              <p className="text-[10px] font-bold uppercase text-[#555555]">
                Client Reply #{idx + 1}
              </p>
              <p className="mt-0.5 whitespace-pre-wrap rounded border border-[#d6d6d0] bg-[#f7f7f4] p-2.5 text-xs leading-relaxed text-[#222222]">
                {reply}
              </p>
            </div>
          ))}
        </section>

        {/* 2. Project Brief */}
        <section className="mt-6">
          <h2 className="border-b border-[#111111] pb-1 text-xs font-bold tracking-wider uppercase">
            2. Project Brief (Confirmed Details Only)
          </h2>
          <table className="mt-2 w-full border-collapse text-xs">
            <tbody>
              {brief.map((sec) => {
                const isTbc = sec.text === "To be confirmed";
                return (
                  <tr
                    key={sec.category}
                    className="border-b border-[#deded8] align-top"
                  >
                    <th className="w-[170px] py-2 pr-3 text-left font-bold text-[#111111]">
                      {sec.label}
                    </th>
                    <td
                      className={`py-2 whitespace-pre-wrap leading-relaxed ${
                        isTbc ? "italic text-[#666666]" : "text-[#1a1a1a]"
                      }`}
                    >
                      {sec.text}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        {/* 3. Deliverables Checklist */}
        <section className="mt-6 break-inside-avoid">
          <h2 className="border-b border-[#111111] pb-1 text-xs font-bold tracking-wider uppercase">
            3. Deliverables Checklist
          </h2>
          {checklist.length === 0 ? (
            <p className="mt-2 text-xs italic text-[#666666]">
              No confirmed deliverables yet.
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-xs">
              {checklist.map((item) => (
                <li key={item.pointId} className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 inline-block h-3.5 w-3.5 shrink-0 border border-[#111111]"
                  />
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 4. Open Questions */}
        {project.questions.length > 0 && (
          <section className="mt-6 break-inside-avoid">
            <h2 className="border-b border-[#111111] pb-1 text-xs font-bold tracking-wider uppercase">
              4. Open Questions for Confirmation
            </h2>
            <ol className="mt-2 space-y-2 text-xs">
              {project.questions.map((q, idx) => (
                <li key={q.id} className="flex gap-2">
                  <span className="w-5 shrink-0 font-mono text-[#555555]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <p className="font-semibold text-[#111111]">
                      [{q.priority.toUpperCase()}] {q.text}
                    </p>
                    <p className="text-[11px] text-[#555555]">{q.reason}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* 5. Feasibility Summary */}
        <section className="mt-6 break-inside-avoid">
          <h2 className="border-b border-[#111111] pb-1 text-xs font-bold tracking-wider uppercase">
            5. Feasibility Check — {feasibility.label}
          </h2>
          {feasibility.items.length === 0 ? (
            <p className="mt-2 text-xs text-[#333333]">
              No major scope, timeline, or budget red flags spotted in this request.
            </p>
          ) : (
            <ul className="mt-2 space-y-2 text-xs">
              {feasibility.items.map((item) => (
                <li
                  key={item.id}
                  className="rounded border border-[#d6d6d0] bg-[#f7f7f4] p-2.5"
                >
                  <p className="font-semibold text-[#111111]">{item.issue}</p>
                  <p className="mt-0.5 text-[11px] text-[#333333]">
                    <strong>Suggested compromise:</strong> {item.compromise}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 6. Sign-off Block */}
        <section className="mt-8 break-inside-avoid border-t-[1.5px] border-[#111111] pt-4">
          <h2 className="text-xs font-bold tracking-wider uppercase">
            Scope Confirmation
          </h2>
          <div className="mt-5 grid grid-cols-2 gap-8 text-xs">
            <div>
              <div className="h-8 border-b border-[#444444]" />
              <p className="mt-1 font-semibold">Client Name &amp; Signature</p>
              <p className="mt-3 text-[#555555]">Date: ______________________</p>
            </div>
            <div>
              <div className="h-8 border-b border-[#444444]" />
              <p className="mt-1 font-semibold">Builder Name &amp; Signature</p>
              <p className="mt-3 text-[#555555]">Date: ______________________</p>
            </div>
          </div>
        </section>
      </article>
    </div>
  );
}
