import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { validUnsubscribe } from "@/lib/email/weekly";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const page = (msg: string, form = "") => new Response(`<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MYRYRA</title><body style="font-family:system-ui;background:#070b1a;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0"><main style="max-width:420px;padding:24px;text-align:center"><p style="font-size:32px">✦</p><p>${msg}</p>${form}</main></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

function params(url: URL) {
  const u = url.searchParams.get("u") ?? "", t = url.searchParams.get("t") ?? "";
  const secret = process.env.PUSH_CRON_SECRET ?? "";
  return uuid.test(u) && secret.length >= 32 && validUnsubscribe(u, t, secret) ? { u, t } : null;
}

/** GET only shows a button (link scanners must not unsubscribe people); POST (button or one-click) does it. */
export async function GET(request: Request) {
  const p = params(new URL(request.url));
  if (!p) return page("Link inválido ou expirado.");
  return page("Deseja parar de receber o resumo semanal da MYRYRA?", `<form method="post" action="/api/email/weekly/unsubscribe?u=${p.u}&t=${encodeURIComponent(p.t)}"><button style="padding:12px 18px;border-radius:12px;border:0;background:#7c3aed;color:#fff;font-weight:600">Parar de receber</button></form>`);
}

export async function POST(request: Request) {
  const p = params(new URL(request.url));
  if (!p) return page("Link inválido ou expirado.");
  const admin = createSupabaseAdmin();
  const { data } = await admin.auth.admin.getUserById(p.u);
  if (data.user) await admin.auth.admin.updateUserById(p.u, { user_metadata: { ...(data.user.user_metadata ?? {}), weekly_email_opt_out: true } });
  return page("Pronto, você não vai mais receber o resumo semanal. Pode voltar quando quiser pela MIKA no app.");
}
