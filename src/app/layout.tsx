import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "VyaparVoice — Voice & Receipt Ledger for Indian Shopkeepers",
  description:
    "Record sales, expenses and stock notes by voice in Hindi, Hinglish, Marathi, Tamil and more, scan bills with Sarvam Document AI, and listen to your daily summary aloud.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#FAF6EE] text-stone-900 antialiased">{children}</body>
    </html>
  );
}
