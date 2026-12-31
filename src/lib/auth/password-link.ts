import { createClient as createPlainClient } from "@supabase/supabase-js";

/**
 * "Esqueci minha senha" / "criar senha": the link must open in ANY browser. The site's normal client (PKCE) ties the
 * link to the browser that asked for it, so a link asked inside the Android app and opened in Chrome was always refused.
 * This client keeps nothing on the device and only asks for the e-mail.
 */
export async function sendPasswordLink(email: string, captchaToken?: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase não configurado.");
  const client = createPlainClient(url, key, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "myryra-password-link" },
  });
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo: "https://www.myryra.com/auth/recovery-callback",
    ...(captchaToken ? { captchaToken } : {}),
  });
  if (error) throw error;
}

export type RecoveryHash = { kind: "session"; accessToken: string; refreshToken: string } | { kind: "error" } | { kind: "none" };

/** Reads what the e-mail link leaves after "#" (never sent to the server). Only recovery links are accepted. */
export function readRecoveryHash(hash: string): RecoveryHash {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  if (p.get("error") || p.get("error_code")) return { kind: "error" };
  const accessToken = p.get("access_token"), refreshToken = p.get("refresh_token");
  if (!accessToken && !refreshToken) return { kind: "none" };
  return accessToken && refreshToken && p.get("type") === "recovery" ? { kind: "session", accessToken, refreshToken } : { kind: "error" };
}
