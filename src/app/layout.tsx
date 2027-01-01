import type { Metadata } from "next";
import { Onest } from "next/font/google";
import type { ReactNode } from "react";
import { themeScript } from "@/lib/theme";
import "./globals.css";

const onest = Onest({ subsets: ["latin"], variable: "--font-onest" });

export const metadata: Metadata = {
  title: { default: "Lockin", template: "%s | Lockin" },
  description: "Read a PDF, explain it in your own words, and review it.",
  // Only listed people get past the sign-in page, so there is nothing here to find.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The theme script sets the class before React hydrates, so the attribute is allowed to differ.
    <html lang="en" className={onest.variable} suppressHydrationWarning>
      <head>
        <script>{themeScript}</script>
      </head>
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
