import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { ProjectProvider } from "@/components/ProjectProvider";
import { SoundManager } from "@/components/SoundManager";
import { WallpaperSync } from "@/components/WallpaperSync";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#141411",
};

export const metadata: Metadata = {
  title: "BriefReady",
  description:
    "Paste a client request and get a quote-verified project brief, deliverables checklist, and prioritised questions.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen font-sans text-ink antialiased selection:bg-accent-soft selection:text-accent">
        <div className="app-bg" aria-hidden="true" />
        <div className="app-scrim" aria-hidden="true" />
        <WallpaperSync />
        <SoundManager />
        <ProjectProvider>{children}</ProjectProvider>
      </body>
    </html>
  );
}
