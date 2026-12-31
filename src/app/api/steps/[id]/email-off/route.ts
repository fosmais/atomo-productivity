import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { uuidPattern } from "@/lib/supabase/route-auth";
import { validStepToken } from "@/lib/steps/rules";

const page = (msg: string, form = "") => new Response(`<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>MYRYRA</title><body style="font-family:system-ui;background:#070b1a;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0"><main style="max-width:420px;padding:24px;text-align:center"><p>${msg}</p>${form}</main></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

async function valid(request: Request, params: Promise<{ id: string }>) {
  const { id } = await params, t = new URL(request.url).searchParams.get("t");
  return uuidPattern.test(id) && validStepToken(id, t, process.env.PUSH_CRON_SECRET ?? "") ? { id, t: t! } : null;
}

/** GET only shows a button (link scanners must not turn reminders off); POST (button or one-click) does it. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const v = await valid(request, params);
  if (!v) return page("Link inválido.");
  return page("Parar de receber por e-mail os lembretes do que você marcou?", `<form method="post" action="/api/steps/${v.id}/email-off?t=${encodeURIComponent(v.t)}"><button style="min-height:48px;padding:12px 20px;border-radius:12px;border:0;background:#7c3aed;color:#fff;font-size:16px;font-weight:600">Parar de receber</button></form>`);
}
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const v = await valid(request, params);
  if (!v) return page("Link inválido.");
  const { error } = await createSupabaseAdmin().rpc("myryra_step_act", { p_id: v.id, p_action: "email_off" });
  return page(error ? "Não foi possível agora. Tente de novo em alguns minutos." : "Pronto. O que você já marcou não avisa mais por e-mail. Ao marcar algo novo, você escolhe de novo.");
}
