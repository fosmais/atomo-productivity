"use client";

import { T, useT } from "@/components/i18n";
import { NewDeal, main, soft, type NewDealValues } from "@/app/combinado/deals-app";
import { dealLink, inviteText, whatsapp } from "@/lib/deals/rules";
import type { ChatDeal } from "@/lib/mika-chat/deal";
import Link from "next/link";
import { useRef, useState } from "react";

/** A Tá combinado asked in the chat. Nothing is created before the tap (or a typed "sim"), and only the person sends the link. */
export default function DealCard({ deal, firstName, confirm, onSaved }: { deal: ChatDeal; firstName: string; confirm: number; onSaved: (text: string) => void }) {
  const t = useT();
  const [created, setCreated] = useState<(NewDealValues & { token: string }) | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const busy = useRef(false);

  async function create(v: NewDealValues) {
    if (busy.current || created) return;
    busy.current = true; setWorking(true); setError("");
    const r = await fetch("/api/deals", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) }).catch(() => null);
    const j = await r?.json().catch(() => null) as { token?: string; error?: string } | null;
    busy.current = false; setWorking(false);
    if (!r?.ok || !j?.token) { setError(j?.error ?? "Não foi possível agora. Tente de novo em instantes."); return; }
    setCreated({ ...v, token: j.token });
    onSaved(t("Combinado criado: {title}. Agora é só mandar o link no grupo.", { title: v.title.trim() }));
  }

  if (!created) return (
    <div className="space-y-2">
      <NewDeal firstName={firstName} initial={{ ...deal, from: firstName, savedAt: 0 }} busy={working} heading={`🤝 ${t("Tá combinado")}`} submitLabel={t("Criar combinado")} confirm={confirm} onCreate={v => void create(v)} />
      {error && <p role="alert" className="text-xs text-rose-200">{t(error)}</p>}
    </div>
  );
  const link = dealLink(created.token);
  return (
    <div className="space-y-2 rounded-2xl border border-emerald-300/40 bg-emerald-500/[0.08] p-3">
      <p className="font-semibold text-emerald-100">✅ {created.title.trim()}</p>
      <p className="text-xs text-slate-200"><T>{"Cada um diz quando pode, sem criar conta. As respostas aparecem em Combinados."}</T></p>
      <a href={whatsapp(inviteText({ ...created, place: created.place.trim() || null, link }))} target="_blank" rel="noopener noreferrer" className={main}><T>{"Enviar para o grupo no WhatsApp"}</T></a>
      <button type="button" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true)).catch(() => setCopied(false))} className={soft}><T>{copied ? "Link copiado ✓" : "Copiar o link"}</T></button>
      <Link href="/combinado" className="block min-h-11 py-3 text-center text-xs underline"><T>{"Ver em Combinados"}</T></Link>
    </div>
  );
}
