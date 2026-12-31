import type { Metadata } from "next";
import { Suspense } from "react";
import DealClient from "./deal-client";

export const metadata: Metadata = {
  title: "Tá combinado? | MYRYRA", description: "Diga quando você pode. Leva 30 segundos, sem criar conta.",
  robots: { index: false, follow: false }, referrer: "no-referrer",
  openGraph: { title: "Tá combinado?", description: "Diga quando você pode. Leva 30 segundos, sem criar conta." },
};

export default function DealPage({ params }: { params: Promise<{ token: string }> }) {
  return <Suspense fallback={<main className="min-h-dvh bg-[#0C0816]" />}><DealClient params={params} /></Suspense>;
}
