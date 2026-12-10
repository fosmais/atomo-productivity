import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { sanitizeMemory } from "./persona";

/**
 * What the MIKA remembers about the person, for lessons and dream plans: only when the person
 * turned on "usar também nas aulas e no planejamento" and has the Companheira consent (18+).
 * Read with the person's own session (RLS). Returns "" otherwise.
 */
export async function memoryContext(supabase: SupabaseClient, user: User): Promise<string> {
  if (user.user_metadata?.companion_memory_everywhere !== true) return "";
  const { data } = await supabase.from("myryra_companion_profile").select("consented_at,adult_confirmed,memory").eq("owner_id", user.id).maybeSingle();
  if (!data?.consented_at || !data.adult_confirmed) return "";
  const memory = sanitizeMemory(data.memory).slice(-12);
  if (!memory.length) return "";
  return `O que a pessoa contou à MIKA e permitiu usar aqui (use só se ajudar a personalizar; não comente temas pessoais ou sensíveis a menos que ela traga): ${memory.join(" | ")}.`;
}
