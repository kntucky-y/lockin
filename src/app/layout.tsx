import type { Metadata } from "next";
import { Onest } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const onest = Onest({ subsets: ["latin"], variable: "--font-onest" });

export const metadata: Metadata = {
  title: { default: "Lockin", template: "%s | Lockin" },
  description: "Read a PDF, explain it in your own words, and review it.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={onest.variable}>
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
