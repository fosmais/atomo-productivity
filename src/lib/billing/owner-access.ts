import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

/**
 * Owner / team accounts with unlimited MIKA and Premium features.
 * Server-controlled only: the e-mails come from MYRYRA_OWNER_EMAILS (comma separated)
 * and the address is read from Supabase Auth with the service role, never from the client.
 */
const cache = new Map<string, { value: boolean; expires: number }>();

export function ownerEmails(raw = process.env.MYRYRA_OWNER_EMAILS ?? ""): Set<string> {
  return new Set(raw.split(",").map(e => e.trim().toLowerCase()).filter(e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)));
}

export async function hasUnlimitedAccess(userId: string): Promise<boolean> {
  const emails = ownerEmails();
  if (emails.size === 0) return false;
  const hit = cache.get(userId);
  if (hit && hit.expires > Date.now()) return hit.value;
  let value = false;
  try {
    const { data, error } = await createSupabaseAdmin().auth.admin.getUserById(userId);
    const email = data?.user?.email?.toLowerCase();
    // Only a confirmed address counts, so nobody can claim an owner e-mail by signing up with it.
    value = !error && !!email && !!data.user?.email_confirmed_at && emails.has(email);
  } catch { value = false; }
  cache.set(userId, { value, expires: Date.now() + 5 * 60_000 });
  return value;
}
