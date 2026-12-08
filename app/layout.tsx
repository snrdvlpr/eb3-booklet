import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EB3 AI Cover Page Generator (POC)",
  description: "Standalone prototype: AI-generated, structured, editable employee-benefits cover pages."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Webfonts offered in the font picker (types/company.ts FONT_CHOICES)
            that aren't system fonts. Without them the canvas fell back to a
            serif. See lib/design/fonts.ts for the fallback stack. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Poppins:wght@400;500;600;700;800;900&display=swap"
        />
      </head>
      <body className="antialiased text-gray-900">{children}</body>
    </html>
  );
}
