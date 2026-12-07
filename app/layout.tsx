import "@fontsource-variable/cairo/index.css";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "katex/dist/katex.min.css";
import "../components/learning.css";
import "../components/masari/study.css";
import "../components/masari/hub.css";

export const metadata: Metadata = {
  title: "Zeta AI — مساعدك الذكي",
  description: "مساعد ذكي عربي للمحادثة والكتابة والتعلّم.",
  manifest: "/manifest.webmanifest",
  applicationName: "Zeta AI",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Zeta AI",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b1020",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
