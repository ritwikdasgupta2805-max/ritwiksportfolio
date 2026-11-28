import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "KAGE",
  description: "A lone samurai, an endless road. Jump, slash, survive.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0a0b10",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Titan+One&family=Barlow+Semi+Condensed:wght@500;600;700;800&family=Shippori+Mincho:wght@500;700;800&family=Yuji+Syuku&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
