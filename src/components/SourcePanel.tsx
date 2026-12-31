"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { EvidenceType, PointType, StatusType } from "@/lib/schema";

interface SourcePanelProps {
  requestText: string;
  replies: string[];
  points: PointType[];
  selectedPointId: string | null;
  onSelectPoint: (pointId: string) => void;
  variant?: "hero" | "sidebar";
}

interface Segment {
  text: string;
  start: number;
  end: number;
  evidence?: EvidenceType;
  point?: PointType;
  isSelected: boolean;
}

function buildSegments(
  sourceText: string,
  entries: Array<{ evidence: EvidenceType; point: PointType }>,
  selectedPointId: string | null
): Segment[] {
  if (entries.length === 0) {
    return [{ text: sourceText, start: 0, end: sourceText.length, isSelected: false }];
  }

  const sorted = [...entries].sort((a, b) => {
    const aSel = a.point.id === selectedPointId ? 0 : 1;
    const bSel = b.point.id === selectedPointId ? 0 : 1;
    if (aSel !== bSel) return aSel - bSel;
    if (a.evidence.start !== b.evidence.start) {
      return a.evidence.start - b.evidence.start;
    }
    return b.evidence.end - a.evidence.end;
  });

  const chosen: Array<{ evidence: EvidenceType; point: PointType }> = [];
  for (const item of sorted) {
    const start = Math.max(0, Math.min(sourceText.length, item.evidence.start));
    const end = Math.max(start, Math.min(sourceText.length, item.evidence.end));
    if (start === end) continue;
    const overlaps = chosen.some(
      (c) => start < c.evidence.end && end > c.evidence.start
    );
    if (!overlaps) {
      chosen.push({
        evidence: { ...item.evidence, start, end },
        point: item.point,
      });
    }
  }

  chosen.sort((a, b) => a.evidence.start - b.evidence.start);

  const segments: Segment[] = [];
  let cursor = 0;

  for (const c of chosen) {
    if (c.evidence.start > cursor) {
      segments.push({
        text: sourceText.slice(cursor, c.evidence.start),
        start: cursor,
        end: c.evidence.start,
        isSelected: false,
      });
    }
    segments.push({
      text: sourceText.slice(c.evidence.start, c.evidence.end),
      start: c.evidence.start,
      end: c.evidence.end,
      evidence: c.evidence,
      point: c.point,
      isSelected: c.point.id === selectedPointId,
    });
    cursor = c.evidence.end;
  }

  if (cursor < sourceText.length) {
    segments.push({
      text: sourceText.slice(cursor),
      start: cursor,
      end: sourceText.length,
      isSelected: false,
    });
  }

  return segments;
}

function highlightClass(status: StatusType, isSelected: boolean): string {
  if (isSelected) {
    if (status === "confirmed") {
      return "rounded-[4px] bg-emerald-400/28 px-1 text-emerald-100 ring-1 ring-emerald-300/70";
    }
    return "rounded-[4px] bg-amber-400/28 px-1 text-amber-100 ring-1 ring-amber-300/70";
  }
  if (status === "confirmed") {
    return "rounded-[4px] bg-emerald-400/12 px-0.5 text-stone-100 border-b border-emerald-400/65 hover:bg-emerald-400/22";
  }
  return "rounded-[4px] bg-amber-400/12 px-0.5 text-stone-100 border-b border-dashed border-amber-400/65 hover:bg-amber-400/22";
}

function HighlightedDocument({
  text,
  entries,
  selectedPointId,
  onSelectPoint,
  activeMarkRef,
  hero,
}: {
  text: string;
  entries: Array<{ evidence: EvidenceType; point: PointType }>;
  selectedPointId: string | null;
  onSelectPoint: (pointId: string) => void;
  activeMarkRef: React.RefObject<HTMLElement | null>;
  hero: boolean;
}) {
  const segments = useMemo(
    () => buildSegments(text, entries, selectedPointId),
    [text, entries, selectedPointId]
  );
  const firstSelectedIndex = segments.findIndex(
    (seg) => !!seg.point && !!seg.evidence && seg.isSelected
  );

  return (
    <p
      className={`whitespace-pre-wrap break-words font-sans text-ink ${
        hero
          ? "text-[15.5px] leading-[1.85] sm:text-[16px]"
          : "text-[14.5px] leading-[1.8]"
      }`}
    >
      {segments.map((seg, idx) => {
        if (!seg.point || !seg.evidence) {
          return <span key={`${seg.start}-${seg.end}`}>{seg.text}</span>;
        }
        const attachRef = idx === firstSelectedIndex;

        return (
          <mark
            key={`${seg.point.id}-${seg.start}-${seg.end}`}
            ref={attachRef ? activeMarkRef : undefined}
            data-point-id={seg.point.id}
            data-selected={seg.isSelected ? "true" : "false"}
            onClick={() => onSelectPoint(seg.point!.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectPoint(seg.point!.id);
              }
            }}
            role="button"
            tabIndex={0}
            title={`${seg.point.status.toUpperCase()}: ${seg.point.statement}`}
            className={`cursor-pointer transition ${highlightClass(
              seg.point.status,
              seg.isSelected
            )} focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent`}
          >
            {seg.text}
          </mark>
        );
      })}
    </p>
  );
}

export function SourcePanel({
  requestText,
  replies,
  points,
  selectedPointId,
  onSelectPoint,
  variant = "sidebar",
}: SourcePanelProps) {
  const activeMarkRef = useRef<HTMLElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const hero = variant === "hero";
  const isLongRequest =
    requestText.length > 360 || requestText.split(/\r?\n/).length > 5;

  useEffect(() => {
    if (!selectedPointId) return;
    const node = activeMarkRef.current;
    if (node && typeof node.scrollIntoView === "function") {
      node.scrollIntoView({ block: "nearest", behavior: "auto" });
    }
  }, [selectedPointId]);

  const { requestEntries, replyEntriesMap } = useMemo(() => {
    const req: Array<{ evidence: EvidenceType; point: PointType }> = [];
    const rep = new Map<
      number,
      Array<{ evidence: EvidenceType; point: PointType }>
    >();

    for (const point of points) {
      for (const ev of point.evidence) {
        if (ev.source === "request") {
          req.push({ evidence: ev, point });
        } else if (ev.source === "reply" && ev.replyIndex !== null) {
          const list = rep.get(ev.replyIndex) ?? [];
          list.push({ evidence: ev, point });
          rep.set(ev.replyIndex, list);
        }
      }
    }
    return { requestEntries: req, replyEntriesMap: rep };
  }, [points]);

  const selectedIsDeep = useMemo(() => {
    if (!selectedPointId || !isLongRequest) return false;
    return requestEntries.some(
      (entry) => entry.point.id === selectedPointId && entry.evidence.start > 260
    );
  }, [selectedPointId, isLongRequest, requestEntries]);

  const showFullRequest = !isLongRequest || expanded || selectedIsDeep;

  return (
    <aside
      aria-label="Original request and client replies"
      className={`glass-panel overflow-hidden rounded-3xl ${
        hero
          ? ""
          : "lg:sticky lg:top-[5rem] lg:max-h-[calc(100vh-10.5rem)] lg:overflow-y-auto"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3.5">
        <h2 className="text-xs font-semibold text-ink">
          Original request
        </h2>
        <div className="flex items-center gap-3 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
            Confirmed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
            Needs clarification
          </span>
        </div>
      </div>

      <div className={hero ? "px-6 py-5 sm:px-8 sm:py-6" : "px-5 py-5"}>
        <div
          className={
            showFullRequest
              ? "relative"
              : "relative max-h-[156px] overflow-hidden [mask-image:linear-gradient(to_bottom,black_62%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_bottom,black_62%,transparent_100%)]"
          }
        >
          <HighlightedDocument
            text={requestText}
            entries={requestEntries}
            selectedPointId={selectedPointId}
            onSelectPoint={onSelectPoint}
            activeMarkRef={activeMarkRef}
            hero={hero}
          />
        </div>

        {isLongRequest && (
          <div className="mt-2.5 flex justify-start">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={showFullRequest}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-ink-muted transition hover:bg-white/10 hover:text-ink"
            >
              <span>{showFullRequest ? "Show less" : "Read more"}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  showFullRequest ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>
          </div>
        )}
      </div>

      {replies.map((replyText, idx) => (
        <div
          key={idx}
          className={`border-t border-white/10 bg-white/[0.04] ${
            hero ? "px-6 py-4 sm:px-8" : "px-5 py-4"
          }`}
        >
          <h3 className="mb-2 text-xs font-semibold text-accent">
            Client reply #{idx + 1}
          </h3>
          <HighlightedDocument
            text={replyText}
            entries={replyEntriesMap.get(idx) ?? []}
            selectedPointId={selectedPointId}
            onSelectPoint={onSelectPoint}
            activeMarkRef={activeMarkRef}
            hero={hero}
          />
        </div>
      ))}
    </aside>
  );
}
