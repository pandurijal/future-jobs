import "@fontsource/alegreya-sans/400.css";
import "@fontsource/alegreya-sans/500.css";
import "@fontsource/alegreya-sans/700.css";
import "@fontsource/alegreya-sans/800.css";
import { Bird } from "lucide-react";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { Tip } from "./info";

export const metadata: Metadata = {
  title: "Future Jobs",
  description: "Explore where your work is heading.",
  icons: { icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='M2 13q5-9 10 0q5-9 10 0' fill='none' stroke='%23e0a12a' stroke-width='3' stroke-linecap='round'/></svg>" },
};
export const viewport: Viewport = { themeColor: "#0f3b46", colorScheme: "dark" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* page-visit counts; the hash holds the role being viewed, so it is left out */}
        <script defer src="https://umami-pr.up.railway.app/script.js" data-website-id="d1ccc5cd-5582-4a1a-a27d-d39ca7efbe94" data-exclude-hash="true" />
      </head>
      <body>
        <header>
          <Link href="/" className="brand"><Bird size={22} aria-hidden /> Future Jobs</Link>
          <nav>
            <Link href="/skills/">Skills</Link>
            <Link href="/me/">Make it about me</Link>
            <Link href="/about/">About the data</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer>
          <span>Built by <a href="https://pandurijal.com" target="_blank" rel="noopener">Pandu Rijal</a></span>
          <Tip label="About this project" text="Independent project, not affiliated with or endorsed by the World Economic Forum." />
          <a className="repo" href="https://github.com/pandurijal/future-jobs" target="_blank" rel="noopener">GitHub</a>
        </footer>
      </body>
    </html>
  );
}
