"use client";

import { motion } from "framer-motion";
import {
  CheckSquare,
  FileCheck2,
  HelpCircle,
  ListChecks,
  MessageSquareReply,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ProjectType } from "@/lib/schema";

interface ResultDockProps {
  project: ProjectType;
  pendingChangesCount?: number;
}

const NAV_ITEMS = [
  { href: "/review", label: "Overview", Icon: ListChecks },
  { href: "/review/brief", label: "Brief", Icon: FileCheck2 },
  { href: "/review/checklist", label: "Checklist", Icon: CheckSquare },
  { href: "/review/questions", label: "Questions", Icon: HelpCircle },
  { href: "/review/reply", label: "Reply", Icon: MessageSquareReply },
] as const;

/**
 * Floating Liquid Glass bottom dock containing only the 5 full-name review tabs.
 */
export function ResultDock({
  project,
  pendingChangesCount = 0,
}: ResultDockProps) {
  const pathname = usePathname();

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] sm:px-4 sm:pb-[max(0.9rem,env(safe-area-inset-bottom))]">
      <motion.nav
        aria-label="Review sections"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="glass-dock pointer-events-auto grid w-full max-w-[440px] grid-cols-5 items-center gap-0.5 rounded-[22px] p-1 sm:flex sm:w-auto sm:max-w-none sm:gap-1 sm:rounded-full sm:p-1.5"
      >
        {NAV_ITEMS.map(({ href, label, Icon }) => {
          const active =
            href === "/review"
              ? pathname === "/review"
              : pathname.startsWith(href);
          const badge =
            href === "/review/reply" && pendingChangesCount > 0
              ? pendingChangesCount
              : href === "/review/questions"
                ? project.questions.length
                : null;

          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-1 py-1 text-[11px] font-medium leading-none transition focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent sm:min-h-[38px] sm:flex-row sm:gap-1.5 sm:rounded-full sm:px-4 sm:py-2 sm:text-[13px] ${
                active ? "text-white" : "text-ink-muted hover:text-ink"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="dock-active-pill"
                  transition={{ type: "spring", stiffness: 460, damping: 36 }}
                  className="glass-btn-accent absolute inset-0 rounded-[16px] sm:rounded-full"
                  aria-hidden="true"
                />
              )}
              <Icon
                className="relative z-10 h-4 w-4 shrink-0 sm:h-4 sm:w-4"
                aria-hidden="true"
              />
              <span className="relative z-10 whitespace-nowrap">{label}</span>
              {badge !== null && (
                <>
                  {" "}
                  <span
                    className={`relative z-10 hidden text-[11px] tabular-nums sm:inline ${
                      active ? "text-zinc-300" : "text-ink-muted/75"
                    }`}
                  >
                    {badge}
                  </span>
                </>
              )}
            </Link>
          );
        })}
      </motion.nav>
    </div>
  );
}
