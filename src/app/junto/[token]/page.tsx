import type { Metadata } from "next";
import { Suspense } from "react";
import JuntoClient from "./junto-client";

export const metadata: Metadata = { title: "Primeiro passo juntos | MYRYRA", robots: { index: false, follow: false } };

export default function JuntoPage({ params }: { params: Promise<{ token: string }> }) {
  return <Suspense fallback={<main className="min-h-screen bg-[#0C0816]" />}><JuntoClient params={params} /></Suspense>;
}
