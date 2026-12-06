import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SentryPulse — Crypto Breakout Intelligence",
  description: "Real-time crypto breakout radar: EMA100/EMA200, IFVG, supply/demand zones, SNS + news sentiment.",
  keywords: ["crypto", "trading", "breakout", "EMA", "IFVG", "supply demand", "sentiment", "SentryPulse"],
  authors: [{ name: "SentryPulse" }],
  icons: { icon: "https://z-cdn.chatglm.cn/z-ai/static/logo.svg" },
  openGraph: {
    title: "SentryPulse",
    description: "Crypto breakout intelligence dashboard",
    siteName: "SentryPulse",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <SonnerToaster
          position="bottom-right"
          richColors
          closeButton
          toastOptions={{
            duration: 12000,
            classNames: { toast: 'bg-popover border-border text-popover-foreground' },
          }}
        />
      </body>
    </html>
  );
}
