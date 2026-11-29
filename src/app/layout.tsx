import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { PwaProvider } from "@/components/PwaProvider";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8F7F4" },
    { media: "(prefers-color-scheme: dark)", color: "#0F1115" },
  ],
};

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://bunkbudget.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "BunkBudget - College Attendance Tracker",
  description:
    "Local-first college attendance tracker with subject-wise 75% safe-to-miss math, timetable check-ins, ERP import, and dated logs.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "BunkBudget",
  },
  openGraph: {
    type: "website",
    title: "BunkBudget - College Attendance Tracker",
    description:
      "Track every subject's attendance, see how many classes you can safely miss or must attend for 75%, and import your class timetable in 1 tap. Works offline with zero login.",
    siteName: "BunkBudget",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "BunkBudget — 75% College Attendance Tracker",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "BunkBudget - College Attendance Tracker",
    description:
      "75% Attendance Tracker · Offline PWA · Zero Login. Know exactly how many classes you can safely skip.",
    images: ["/og-image.png"],
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("bunkbudget-theme");if(t==="dark"){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";}else{document.documentElement.style.colorScheme="light";}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        <PwaProvider>{children}</PwaProvider>
        <Analytics />
      </body>
    </html>
  );
}
