import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { pushToPerson } from "@/lib/push/notify-owner";
import { sendText, telegramConfigured } from "@/lib/telegram/bot";
import type { Answer } from "@/lib/deals/engine";

export type Reply = { id: string; secret: string; name: string; choices: number[]; cost_ok: boolean; min_people: number | null; brings: string | null; included: boolean };
export const toAnswer = (r: Reply): Answer => ({ id: r.id, choices: r.choices, costOk: r.cost_ok, minPeople: r.min_people });

/** Private answers: server only. Callers must never send choices, cost_ok or min_people of one person to another. */
export async function repliesOf(dealIds: string[]): Promise<Map<string, Reply[]>> {
  const map = new Map<string, Reply[]>(dealIds.map(id => [id, []]));
  if (!dealIds.length) return map;
  const { data, error } = await createSupabaseAdmin().from("myryra_deal_replies").select("id,deal_id,secret,name,choices,cost_ok,min_people,brings,included").in("deal_id", dealIds).order("created_at");
  if (error) throw new Error("replies unavailable");
  for (const r of data ?? []) map.get(r.deal_id as string)?.push(r as unknown as Reply);
  return map;
}

/** App notification and Telegram for whoever created it (best effort). */
export async function tellOwner(ownerId: string, dealId: string, title: string, body: string) {
  try {
    await pushToPerson(ownerId, { title, body: body.slice(0, 160), url: "/combinado", tag: `combinado-${dealId}` });
    if (!telegramConfigured()) return;
    const { data } = await createSupabaseAdmin().from("myryra_telegram_links").select("chat_id").eq("owner_id", ownerId).eq("reminders", true).maybeSingle();
    if (data?.chat_id) await sendText(String(data.chat_id), `${title}\n${body}\nhttps://www.myryra.com/combinado`);
  } catch { console.error("[deals] notify_failed"); }
}

export function dealError(code: string | undefined): { status: number; error: string } {
  switch (code) {
    case "P0002": return { status: 404, error: "Este combinado não está mais disponível." };
    case "23505": return { status: 409, error: "Já tem alguém com esse nome. Acrescente o sobrenome ou um apelido." };
    case "55000": return { status: 409, error: "O grupo já fechou a data. Atualize a página para ver." };
    case "54000": return { status: 409, error: "Este combinado já chegou a 20 pessoas." };
    case "53400": return { status: 429, error: "Muita gente respondendo ao mesmo tempo. Tente em um minuto." };
    case "40001": return { status: 409, error: "Chegou uma resposta agora. Confira e toque de novo." };
    case "23514": return { status: 409, error: "Você já tem 5 combinados abertos. Feche ou cancele um antes." };
    case "22023": return { status: 400, error: "Confira os dados e tente de novo." };
    default: return { status: 503, error: "Não foi possível agora. Tente de novo em instantes." };
  }
}
