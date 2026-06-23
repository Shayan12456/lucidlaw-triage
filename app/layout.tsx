// ---------------------------------------------------------------------------
// app/layout.tsx
//
// The root layout wraps every page. In the Next.js App Router this is where we
// set the <html>/<body>, page metadata (title shown in the browser tab), and
// import the global stylesheet. It's a Server Component by default, which is
// fine — there's no interactivity here.
// ---------------------------------------------------------------------------

import type { Metadata } from "next";
import "./globals.css";

// Metadata Next injects into <head>. Good for the browser tab and link previews.
export const metadata: Metadata = {
  title: "LucidLaw — Triage",
  description: "Plain-language legal triage. Your law. Made easy.",
};

export default function RootLayout({
  children,
}: {
  // `children` is whatever page is being rendered. Typed with React's ReactNode.
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
