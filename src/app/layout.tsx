import type { Metadata, Viewport } from "next";
import { LangSync } from "@/components/i18n";
import InstallAppBanner from "@/components/install-app-banner";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import UpdateBanner from "@/components/update-banner";
import AndroidAppDetector from "@/components/android-app-detector";
import ServiceWorkerRegister from "@/components/service-worker-register";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MYRYRA | Seu sonho, com data marcada.",
  description: "MYRYRA: produtividade inteligente, metas pessoais e planejamento com inteligência artificial.",
  icons: { icon: [{ url: "/app-icon-192.png", type: "image/png", sizes: "192x192" }], shortcut: "/app-icon-192.png" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#070b1a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      {/* Apply the person's chosen colors before the first paint (no flash). Saved per device by ThemePicker. */}
      <head><script dangerouslySetInnerHTML={{ __html: 'try{var t=localStorage.getItem("myryra:theme");if(t==="areia"||t==="grafite"||t==="verde")document.documentElement.dataset.theme=t}catch(e){}' }} /></head>
      <body className="min-h-full flex flex-col"><LangSync /><InstallAppBanner />{children}<UpdateBanner version={process.env.VERCEL_DEPLOYMENT_ID ?? ""} /><AndroidAppDetector /><ServiceWorkerRegister /></body>
    </html>
  );
}
