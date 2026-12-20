// "Primeiro sonho no cadastro" (roteiro 2/7): the dream is asked on the sign-up form,
// travels with the account (user_metadata.first_dream) and, as a fallback for Google
// sign-up, in localStorage. The first visit after confirming the e-mail goes straight
// to the planner with that dream, so the account is born with a plan.
// Pure helpers: no React, no Supabase, safe on server and client.
import { dreamBySlug, type Dream } from "./catalog";

export const FIRST_DREAM_KEY = "myryra_first_dream";
export const FIRST_DREAM_MAX = 120;

/** Trims, drops control characters and collapses spaces. Returns null for empty or too-short text. */
export function normalizeFirstDream(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, FIRST_DREAM_MAX).trim();
  return clean.length >= 3 ? clean : null;
}

/** A catalog dream when the value is one of its slugs; otherwise the person's own words. */
export function describeFirstDream(value: unknown): { dream: Dream | null; label: string } | null {
  const clean = normalizeFirstDream(value);
  if (!clean) return null;
  const dream = dreamBySlug(clean);
  return { dream, label: dream ? dream.label : clean };
}

/** Where the planner opens with the dream filled in (and the MIKA starts the plan by itself). */
export function firstDreamHref(value: unknown): string | null {
  const clean = normalizeFirstDream(value);
  if (!clean) return null;
  const dream = dreamBySlug(clean);
  return dream ? `/journey?dream=${dream.slug}` : `/journey?goal=${encodeURIComponent(clean)}#journey-create`;
}

/** Reads ?next=/journey?dream=<slug> (the "Sonhos do Brasil" pages) so the sign-up form starts with that dream picked. */
export function dreamFromReturnPath(path: string | null | undefined): string | null {
  const match = typeof path === "string" ? /^\/journey\?dream=([a-z0-9-]{3,40})$/.exec(path) : null;
  return match && dreamBySlug(match[1]) ? match[1] : null;
}
