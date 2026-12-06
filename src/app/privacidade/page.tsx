import type { Metadata } from "next";
import { LegalPage } from "@/content/legal/legal-page";
import { privacy20261206 } from "@/content/legal/privacy-2026-12-06";

export const metadata: Metadata = { title: "Política de Privacidade | MYRYRA", description: "Como a MYRYRA trata seus dados pessoais, conforme a LGPD." };

export default function PrivacyPage() {
  return <LegalPage doc={privacy20261206} other={{ href: "/termos", label: "Termos de Uso" }} />;
}
