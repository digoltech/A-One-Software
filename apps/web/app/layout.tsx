import type { Metadata } from "next";
import {
  Poppins,
  Noto_Sans_Devanagari,
  Noto_Sans_Gujarati,
} from "next/font/google";
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
  variable: "--font-poppins",
});
const hindi = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  display: "swap",
  preload: false,
  variable: "--font-hindi",
});
const gujarati = Noto_Sans_Gujarati({
  subsets: ["gujarati"],
  display: "swap",
  preload: false,
  variable: "--font-gujarati",
});
import "../src/index.css";
import "../src/styles/custom-select.css";
import "../src/styles/restore-button.css";
import { LocaleProvider } from "../src/i18n/LocaleProvider";
import { AppearanceSettings } from "../src/ui/AppearanceSettings";
import { getLocale } from "../src/i18n/server";
import { indexingEnabled, siteDescription, siteOrigin } from "../src/lib/seo";
import { LaunchAnalytics } from "../src/lib/launch-analytics";

export const metadata: Metadata = {
  metadataBase: siteOrigin,
  title: {
    default: "Bus Booking & Travel Management | A-One",
    template: "%s | A-One Transport Operating System",
  },
  description: siteDescription,
  robots: { index: indexingEnabled, follow: true },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION,
    other: process.env.BING_SITE_VERIFICATION
      ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION }
      : undefined,
  },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      className={`${poppins.variable} ${hindi.variable} ${gujarati.variable}`}
      suppressHydrationWarning
    >
      <body suppressHydrationWarning>
        <LaunchAnalytics />
        <LocaleProvider locale={locale}>
          <AppearanceSettings />
          {children}
        </LocaleProvider>
      </body>
    </html>
  );
}
