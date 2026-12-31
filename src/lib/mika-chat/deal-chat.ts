import "server-only";
import type { createSupabaseAdmin } from "@/lib/supabase/admin";
import { brl, ddmm, dealLink, inviteText, linkIn, whenPt } from "@/lib/deals/rules";
import { dealError } from "@/lib/deals/server";
import { toDeal } from "@/lib/mika-chat/deal";

const EXAMPLE = "Criar combinado: churrasco com a turma, sábado ou domingo às 13h";
const SAME_MS = 15 * 60_000;

/**
 * A Tá combinado asked in a chat app. Null when the message is something else; otherwise what to answer and,
 * when it was created, a second message ready to be forwarded. The MIKA never writes to the group.
 * The conversation is not kept, so anything missing is asked with the whole sentence ready to copy.
 */
export async function chatDeal(admin: ReturnType<typeof createSupabaseAdmin>, ownerId: string, text: string, name: string | null): Promise<[string, string?] | null> {
  const d = toDeal({}, [{ role: "user", text }], Date.now());
  if (!d) return null;
  if (!d.title) return [`🤝 Me diga *o que é, os dias possíveis e o horário* numa mensagem só, por exemplo:\n\n${EXAMPLE}`];
  if (!d.options.length) return [`🤝 Quais são os dias possíveis e o horário de *${d.title}*? Mande tudo numa mensagem só, assim:\n\nCriar combinado: ${d.title}, sábado ou domingo às 13h`];
  if (d.guessed) return [`🤝 Só falta o horário de *${d.title}*. Copie, ajuste a hora e me mande:\n\nCriar combinado: ${[d.title, d.options.map(whenPt).map(w => w.replace(", ", " ")).join(" ou ")].join(", ")}${d.place ? `, em ${d.place}` : ""}`];

  const { data: same } = await admin.from("myryra_deals").select("token,options").eq("owner_id", ownerId).eq("status", "open").eq("title", d.title).gte("created_at", new Date(Date.now() - SAME_MS).toISOString()).limit(5);
  const key = (o: unknown[]) => o.map(x => Date.parse(String(x))).sort().join();
  let token = (same ?? []).find(x => key(x.options as string[]) === key(d.options))?.token as string | undefined;
  if (!token) {
    const { data: who } = await admin.auth.admin.getUserById(ownerId);
    const full = who?.user?.user_metadata?.full_name;
    const from = [typeof full === "string" ? full.trim().split(/\s+/)[0] : "", (name ?? "").trim()].map(x => x.slice(0, 40)).find(x => x && !linkIn(x)) ?? "Quem organiza";
    const { data, error } = await admin.rpc("myryra_deal_create_for", { p_owner: ownerId, p_from: from, p_title: d.title, p_place: d.place || null, p_note: null, p_options: d.options, p_min: d.minPeople, p_cost: d.costCents, p_reply_by: d.replyBy });
    if (error || typeof data !== "string") return [`Não criei o combinado. ${dealError(error?.code).error}\nhttps://www.myryra.com/combinado`];
    token = data;
  }
  return [[
    `🤝 Combinado criado: *${d.title}*`, ...d.options.map(o => `• ${whenPt(o)}`),
    [d.place, d.costCents ? `${brl(d.costCents)} por pessoa` : "", `sai com no mínimo ${d.minPeople} pessoas, contando você`].filter(Boolean).join(" · "),
    `O grupo responde até ${ddmm(d.replyBy)}, sem criar conta.`,
    "", "👇 Encaminhe a próxima mensagem para o grupo.",
    "Algo errado? Cancele em https://www.myryra.com/combinado e me mande de novo.",
  ].join("\n"), inviteText({ ...d, place: d.place || null, link: dealLink(token) })];
}
