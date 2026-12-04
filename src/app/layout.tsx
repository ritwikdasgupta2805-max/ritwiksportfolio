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
        {/* bundled typefaces (public/fonts): the same look offline */}
        <link rel="stylesheet" href="fonts/fonts.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
