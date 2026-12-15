import type { Metadata, Viewport } from "next";
import { LangSync } from "@/components/i18n";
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
  title: "MYRYRA | Metas que viram agenda. Progresso que se prova.",
  description: "MYRYRA: produtividade inteligente, metas pessoais e planejamento com inteligência artificial.",
  icons: { icon: [{ url: "/app-icon-192.png", type: "image/png", sizes: "192x192" }], shortcut: "/app-icon-192.png" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#070b1a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><LangSync />{children}<UpdateBanner /><AndroidAppDetector /><ServiceWorkerRegister /></body>
    </html>
  );
}
