import { createHmac, timingSafeEqual } from "node:crypto";

/** WhatsApp Cloud API helpers (server only). Secrets come from env and are never logged. */
export type Inbound = { id: string; from: string; text: string; name: string | null };

export function whatsappConfigured() {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_APP_SECRET && process.env.WHATSAPP_VERIFY_TOKEN);
}

/** Meta signs the raw body with the app secret: X-Hub-Signature-256: sha256=<hex>. */
export function validSignature(raw: string, header: string | null, secret: string) {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(raw, "utf8").digest();
  const got = Buffer.from(header.slice(7), "hex");
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/** Text messages from a webhook payload (other kinds are ignored). */
export function parseInbound(payload: unknown): Inbound[] {
  const out: Inbound[] = [];
  const entries = (payload as { entry?: unknown[] })?.entry;
  if (!Array.isArray(entries)) return out;
  for (const entry of entries) {
    for (const change of (entry as { changes?: unknown[] })?.changes ?? []) {
      const value = (change as { value?: { messages?: unknown[]; contacts?: { wa_id?: string; profile?: { name?: string } }[] } })?.value;
      for (const m of value?.messages ?? []) {
        const msg = m as { id?: string; from?: string; type?: string; text?: { body?: string } };
        if (msg.type !== "text" || typeof msg.id !== "string" || typeof msg.from !== "string" || !/^[0-9]{8,15}$/.test(msg.from)) continue;
        const text = (msg.text?.body ?? "").trim().slice(0, 1000);
        if (!text) continue;
        const name = value?.contacts?.find(c => c.wa_id === msg.from)?.profile?.name ?? null;
        out.push({ id: msg.id.slice(0, 200), from: msg.from, text, name: name ? name.slice(0, 60) : null });
      }
    }
  }
  return out;
}

/** Plain text reply inside the 24h customer-service window. */
export async function sendText(to: string, body: string) {
  const version = /^v\d{2}\.\d$/.test(process.env.WHATSAPP_GRAPH_VERSION ?? "") ? process.env.WHATSAPP_GRAPH_VERSION : "v23.0";
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID ?? "";
  if (!/^[0-9]{5,30}$/.test(phoneId) || !/^[0-9]{8,15}$/.test(to)) return false;
  const res = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { preview_url: true, body: body.slice(0, 4000) } }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  return Boolean(res?.ok);
}

/** Public number for wa.me links (digits only). */
export function publicNumber() {
  const n = (process.env.WHATSAPP_PUBLIC_NUMBER ?? "").replace(/\D/g, "");
  return /^[0-9]{10,15}$/.test(n) ? n : null;
}
