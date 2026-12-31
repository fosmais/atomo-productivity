import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { pushConfigured, sendPush } from "@/lib/push/web-push";

/** Push one notice to every device of a person; drops dead subscriptions. Returns how many devices got it. */
export async function pushToPerson(ownerId: string, message: { title: string; body: string; url: string; tag: string }) {
  if (!pushConfigured()) return 0;
  const admin = createSupabaseAdmin();
  const { data: subs } = await admin.from("myryra_push_subscriptions").select("id,endpoint,p256dh,auth,failure_count").eq("owner_id", ownerId).limit(10);
  let ok = 0;
  for (const s of subs ?? []) {
    const r = await sendPush({ endpoint: s.endpoint as string, p256dh: s.p256dh as string | null, auth: s.auth as string | null }, message).catch(() => ({ ok: false, gone: false, status: 0 }));
    if (r.ok) ok++;
    else if (r.gone) await admin.from("myryra_push_subscriptions").delete().eq("id", s.id);
  }
  return ok;
}
