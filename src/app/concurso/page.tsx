import type { Metadata } from "next";
import { Suspense } from "react";
import ConcursoWizard from "./concurso-wizard";

export const metadata: Metadata = { title: "Modo Concurso | MYRYRA", robots: { index: false, follow: false } };

export default function ConcursoPage() {
  return <Suspense fallback={<main className="min-h-dvh bg-[#08061a]" />}><ConcursoWizard /></Suspense>;
}
