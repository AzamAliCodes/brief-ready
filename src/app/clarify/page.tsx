import Link from "next/link";
import { ClarifyForm } from "@/components/ClarifyForm";

export default function ClarifyPage() {
  return (
    <div className="min-h-screen text-ink">
      <header className="sticky top-0 z-30 w-full px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
        <div className="glass-dock mx-auto flex h-13 max-w-[720px] items-center justify-between rounded-full px-3.5">
          <Link
            href="/"
            className="inline-flex min-h-[36px] items-center rounded-full px-2.5 text-[15px] font-semibold tracking-tight text-ink transition hover:opacity-75 sm:min-h-0"
          >
            BriefReady
          </Link>
          <span className="px-2.5 text-xs font-medium text-ink-muted">
            Client Questions
          </span>
        </div>
      </header>
      <ClarifyForm />
    </div>
  );
}
