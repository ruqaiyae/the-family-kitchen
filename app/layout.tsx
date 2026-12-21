import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter, Lora } from "next/font/google";
import Link from "next/link";
import { AppStateProvider } from "@/components/AppState";
import { Overlays, Toast } from "@/components/Overlays";
import { SiteHeader, ToTopButton } from "@/components/SiteHeader";
import "./globals.css";

// Fonts are served from this site instead of Google's servers.
// Inter for text, Bricolage Grotesque for headings, and Lora for the site title, as in the original.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-bricolage",
});

const lora = Lora({
  subsets: ["latin"],
  weight: ["700"],
  style: ["normal", "italic"],
  variable: "--font-lora",
});

// The site's public address, so link previews point to the right place. On Vercel this
// comes from VERCEL_PROJECT_PRODUCTION_URL, which Vercel sets for every project.
const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "The Family Kitchen",
  description:
    "A home for the recipes a family actually cooks, organised into collections, searchable in seconds, and ready to turn into a week of dinners and one grocery list.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${inter.variable} ${bricolage.variable} ${lora.variable}`}>
      <body>
        <AppStateProvider>
          <SiteHeader />
          <div className="wrap">
            {children}
            <footer>
              <p>
                <strong>The Family Kitchen.</strong> The family&apos;s recipes, the week&apos;s dinners and one grocery
                list, all in one place.
              </p>
              <p>
                <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link>
              </p>
            </footer>
          </div>
          <Overlays />
          <ToTopButton />
          <Toast />
        </AppStateProvider>
      </body>
    </html>
  );
}
