import { ReviewShell } from "@/components/ReviewShell";

export default function ReviewLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ReviewShell>{children}</ReviewShell>;
}
