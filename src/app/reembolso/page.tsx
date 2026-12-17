import type { Metadata } from "next";
import { LegalPage } from "@/content/legal/legal-page";
import { refund20261217 } from "@/content/legal/refund-2026-12-17";

export const metadata: Metadata = { title: "Política de Reembolso | MYRYRA", description: "Como pedir reembolso dos planos MYRYRA (Refund Policy)." };

export default function RefundPage() {
  return <LegalPage doc={refund20261217} other={{ href: "/termos", label: "Termos de Uso" }} />;
}
