import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { ChatInbound } from "@/lib/mika-chat/core";

/**
 * Telegram Bot API helpers (server only). The bot token and the webhook secret come from env and are never logged.
 * Only private chats are handled: groups and channels are ignored.
 */
const token = () => process.env.TELEGRAM_BOT_TOKEN ?? "";
const api = (method: string) => `https://api.telegram.org/bot${token()}/${method}`;

export function telegramConfigured() {
  return /^\d{5,15}:[A-Za-z0-9_-]{30,60}$/.test(token())
    && /^[A-Za-z0-9_-]{32,256}$/.test(process.env.TELEGRAM_WEBHOOK_SECRET ?? "")
    && Boolean(botUsername());
}

/** Public bot username for t.me links (letters, digits, underscore; ends in "bot"). */
export function botUsername() {
  const u = (process.env.TELEGRAM_BOT_USERNAME ?? "").replace(/^@/, "");
  return /^[A-Za-z][A-Za-z0-9_]{3,31}bot$/i.test(u) ? u : null;
}

/** Telegram sends our secret back in X-Telegram-Bot-Api-Secret-Token on every webhook call. */
export function validSecret(header: string | null) {
  const expected = Buffer.from(process.env.TELEGRAM_WEBHOOK_SECRET ?? "");
  const got = Buffer.from(header ?? "");
  return expected.length >= 32 && got.length === expected.length && timingSafeEqual(got, expected);
}

type TgMessage = {
  message_id?: number; chat?: { id?: number; type?: string }; from?: { first_name?: string; is_bot?: boolean };
  text?: string; caption?: string;
  reply_to_message?: { from?: { is_bot?: boolean }; text?: string };
  voice?: { file_id?: string; file_size?: number }; audio?: { file_id?: string; file_size?: number };
  photo?: { file_id?: string; file_size?: number }[];
};

/** One update → at most one message from a private chat. */
export function parseUpdate(payload: unknown): ChatInbound[] {
  const u = payload as { update_id?: number; message?: TgMessage };
  const m = u?.message;
  if (typeof u?.update_id !== "number" || !m || m.chat?.type !== "private" || m.from?.is_bot) return [];
  const chatId = m.chat?.id;
  if (typeof chatId !== "number" || !Number.isSafeInteger(chatId) || chatId <= 0) return [];
  // When the person replies to one of the MIKA's messages (e.g. the 20h check-in), keep its text as context.
  const replyTo = m.reply_to_message?.from?.is_bot && typeof m.reply_to_message.text === "string" ? m.reply_to_message.text.slice(0, 400) : null;
  const base = { id: `tg:${u.update_id}`, from: String(chatId), name: m.from?.first_name ? m.from.first_name.slice(0, 60) : null, replyTo };
  const fileOk = (f?: { file_id?: string; file_size?: number }) => typeof f?.file_id === "string" && /^[A-Za-z0-9_-]{10,200}$/.test(f.file_id) && (f.file_size ?? 0) <= 8_000_000;
  const audio = m.voice ?? m.audio;
  if (fileOk(audio)) return [{ ...base, kind: "audio", text: "", mediaId: audio!.file_id! }];
  if (Array.isArray(m.photo) && m.photo.length) {
    const best = [...m.photo].filter(fileOk).sort((a, b) => (b.file_size ?? 0) - (a.file_size ?? 0))[0];
    if (best) return [{ ...base, kind: "image", text: (m.caption ?? "").trim().slice(0, 500), mediaId: best.file_id! }];
  }
  const text = (m.text ?? "").trim().slice(0, 1000);
  if (!text) return [];
  // "/start" alone (first tap on the bot) and "/ajuda" behave like "ajuda".
  return [{ ...base, kind: "text", text: /^\/(start|help|ajuda)(@\w+)?$/i.test(text) ? "ajuda" : text.replace(/^\/hoje(@\w+)?$/i, "hoje"), mediaId: null }];
}

/** Plain text (no parse mode, so links and underscores never break the message). */
export async function sendText(chatId: string, body: string) {
  if (!/^[0-9]{3,20}$/.test(chatId) || !token()) return false;
  const res = await fetch(api("sendMessage"), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: Number(chatId), text: body.replace(/\*/g, "").slice(0, 4000), link_preview_options: { is_disabled: false } }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  return Boolean(res?.ok);
}

/** Download a voice note or photo (max 8 MB) through getFile. */
export async function downloadFile(fileId: string): Promise<{ bytes: Buffer; mime: string } | null> {
  if (!/^[A-Za-z0-9_-]{10,200}$/.test(fileId) || !token()) return null;
  const meta = await fetch(api("getFile"), {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ file_id: fileId }), signal: AbortSignal.timeout(10_000),
  }).then(r => r.ok ? r.json() : null).catch(() => null) as { ok?: boolean; result?: { file_path?: string; file_size?: number } } | null;
  const path = meta?.result?.file_path;
  if (!meta?.ok || !path || !/^[A-Za-z0-9_./-]{3,200}$/.test(path) || path.includes("..") || (meta.result?.file_size ?? 0) > 8_000_000) return null;
  const res = await fetch(`https://api.telegram.org/file/bot${token()}/${path}`, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!res?.ok) return null;
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length === 0 || bytes.length > 8_000_000) return null;
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  const mime = ext === "oga" || ext === "ogg" || ext === "opus" ? "audio/ogg" : ext === "mp3" ? "audio/mpeg" : ext === "m4a" ? "audio/mp4"
    : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "application/octet-stream";
  return { bytes, mime };
}

/** Point Telegram at our webhook (owner-only setup route). */
export async function registerWebhook(url: string) {
  const res = await fetch(api("setWebhook"), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, secret_token: process.env.TELEGRAM_WEBHOOK_SECRET, allowed_updates: ["message"], drop_pending_updates: true, max_connections: 20 }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  const json = res ? await res.json().catch(() => null) as { ok?: boolean; description?: string } | null : null;
  await fetch(api("setMyCommands"), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ commands: [{ command: "hoje", description: "Ver meu dia" }, { command: "lembretes", description: "Ligar os lembretes da MIKA" }, { command: "ajuda", description: "O que a MIKA faz aqui" }] }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  return { ok: Boolean(json?.ok), description: json?.description?.slice(0, 200) ?? null };
}

/** Owner diagnostics: which settings are valid (booleans only) and what Telegram reports about the webhook. */
export async function webhookStatus() {
  const checks = {
    token: /^\d{5,15}:[A-Za-z0-9_-]{30,60}$/.test(token()),
    secret: /^[A-Za-z0-9_-]{32,256}$/.test(process.env.TELEGRAM_WEBHOOK_SECRET ?? ""),
    username: Boolean(botUsername()),
  };
  if (!checks.token) return { checks, webhook: null };
  const info = await fetch(api("getWebhookInfo"), { signal: AbortSignal.timeout(10_000) }).then(r => r.ok ? r.json() : null).catch(() => null) as
    { result?: { url?: string; pending_update_count?: number; last_error_message?: string; last_error_date?: number } } | null;
  const r = info?.result;
  return { checks, webhook: r ? { url: r.url ?? "", pending: r.pending_update_count ?? 0, lastError: r.last_error_message?.slice(0, 200) ?? null, lastErrorAt: r.last_error_date ? new Date(r.last_error_date * 1000).toISOString() : null } : null };
}

/** Make sure Telegram knows our webhook (cheap check; registers only when missing or pointing elsewhere). */
export async function ensureWebhook(origin: string) {
  if (!telegramConfigured() || !/^https:\/\//.test(origin)) return false;
  const want = `${origin}/api/telegram/webhook`;
  const info = await fetch(api("getWebhookInfo"), { signal: AbortSignal.timeout(8_000) }).then(r => r.ok ? r.json() : null).catch(() => null) as { result?: { url?: string } } | null;
  if (info?.result?.url === want) return true;
  return (await registerWebhook(want)).ok;
}
