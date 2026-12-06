import type { Metadata } from "next";
import { LegalPage } from "@/content/legal/legal-page";
import { terms20261206 } from "@/content/legal/terms-2026-12-06";

export const metadata: Metadata = { title: "Termos de Uso | MYRYRA", description: "Termos de Uso da plataforma MYRYRA." };

export default function TermsPage() {
  return <LegalPage doc={terms20261206} other={{ href: "/privacidade", label: "Política de Privacidade" }} />;
}
