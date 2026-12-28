import type { Metadata } from "next";
import Script from "next/script";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Swine Flu Atlas | Propenster Labs",
  description:
    "Interactive phylogenetic dashboard and AI surveillance assistant over U.S. Swine Influenza A (H1/H3 HA) sequences classified with octoFLU and Nextstrain Augur.",
  metadataBase: new URL("https://flu.propenster.me"),
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "https://flu.propenster.me/",
    siteName: "Propenster Labs — Swine Flu Atlas",
    title: "Swine Flu Atlas",
    description:
      "Explore U.S. Swine Influenza A HA phylogenies (octoFLU + Nextstrain Augur) with an integrated AI surveillance assistant and 95% Wilson CIs.",
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('swine-flu-atlas-theme');if(t==='dark'){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <Script
          src="https://www.googletagmanager.com/gtm.js?id=GTM-PJ6TXZ9W"
          strategy="afterInteractive"
        />
        <Script id="gtm-init" strategy="afterInteractive">
          {`window.dataLayer = window.dataLayer || [];
            window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());`}
        </Script>
      </head>
      <body suppressHydrationWarning className="min-h-screen">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
