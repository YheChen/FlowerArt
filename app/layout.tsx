import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { APP_METADATA } from "@/lib/app";
import "./globals.css";

export const metadata: Metadata = {
  // Without it, Next.js uses the address of the deployment on Vercel and localhost everywhere else.
  metadataBase: process.env.NEXT_PUBLIC_SITE_URL ? new URL(process.env.NEXT_PUBLIC_SITE_URL) : undefined,
  ...APP_METADATA,
};

export const viewport: Viewport = {
  themeColor: "#0e0c10",
  colorScheme: "dark",
  // The keyboard of a phone makes the page smaller instead of covering it, so the preview and the field both stay in view.
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <noscript>
          <p style={{ padding: 24, textAlign: "center" }}>The flowers need JavaScript to grow. Turn it on and load the page again.</p>
        </noscript>
      </body>
    </html>
  );
}
