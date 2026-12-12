import { createHmac, timingSafeEqual } from "node:crypto";

/** WhatsApp Cloud API helpers (server only). Secrets come from env and are never logged. */
export type Inbound = { id: string; from: string; kind: "text" | "audio" | "image"; text: string; mediaId: string | null; name: string | null };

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
        const msg = m as { id?: string; from?: string; type?: string; text?: { body?: string }; audio?: { id?: string }; image?: { id?: string; caption?: string } };
        if (typeof msg.id !== "string" || typeof msg.from !== "string" || !/^[0-9]{8,15}$/.test(msg.from)) continue;
        const name = value?.contacts?.find(c => c.wa_id === msg.from)?.profile?.name ?? null;
        const base = { id: msg.id.slice(0, 200), from: msg.from, name: name ? name.slice(0, 60) : null };
        if (msg.type === "text") {
          const text = (msg.text?.body ?? "").trim().slice(0, 1000);
          if (text) out.push({ ...base, kind: "text", text, mediaId: null });
        } else if (msg.type === "audio" && typeof msg.audio?.id === "string" && /^[0-9]{5,40}$/.test(msg.audio.id)) {
          out.push({ ...base, kind: "audio", text: "", mediaId: msg.audio.id });
        } else if (msg.type === "image" && typeof msg.image?.id === "string" && /^[0-9]{5,40}$/.test(msg.image.id)) {
          out.push({ ...base, kind: "image", text: (msg.image.caption ?? "").trim().slice(0, 500), mediaId: msg.image.id });
        }
      }
    }
  }
  return out;
}

const graphVersion = () => (/^v\d{2}\.\d$/.test(process.env.WHATSAPP_GRAPH_VERSION ?? "") ? process.env.WHATSAPP_GRAPH_VERSION : "v23.0");
const MEDIA_HOSTS = [/\.fbsbx\.com$/, /\.facebook\.com$/, /\.whatsapp\.net$/];

/** Download an inbound audio/image (max 8 MB) from Meta. The URL comes from Graph and must be a Meta host. */
export async function downloadMedia(mediaId: string): Promise<{ bytes: Buffer; mime: string } | null> {
  if (!/^[0-9]{5,40}$/.test(mediaId)) return null;
  const auth = { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` };
  const meta = await fetch(`https://graph.facebook.com/${graphVersion()}/${mediaId}`, { headers: auth, signal: AbortSignal.timeout(10_000) }).then(r => r.ok ? r.json() : null).catch(() => null) as { url?: string; mime_type?: string; file_size?: number } | null;
  if (!meta?.url || (meta.file_size ?? 0) > 8_000_000) return null;
  let host = "";
  try { const u = new URL(meta.url); host = u.protocol === "https:" ? u.hostname : ""; } catch { return null; }
  if (!MEDIA_HOSTS.some(h => h.test(host))) return null;
  const res = await fetch(meta.url, { headers: auth, signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!res?.ok) return null;
  const bytes = Buffer.from(await res.arrayBuffer());
  return bytes.length > 0 && bytes.length <= 8_000_000 ? { bytes, mime: String(meta.mime_type ?? "application/octet-stream").split(";")[0] } : null;
}

/** Plain text reply inside the 24h customer-service window. */
export async function sendText(to: string, body: string) {
  const version = graphVersion();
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
