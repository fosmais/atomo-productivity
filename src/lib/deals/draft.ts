// A combinado written before signing in. It waits in this browser and, for e-mail sign-ups, also travels with
// the account (user metadata) because the confirmation link often opens in another browser than Instagram's.
import { DEAL } from "./rules";

export const DEAL_DRAFT_KEY = "myryra_deal_draft";
const MAX_AGE = 7 * 86_400_000;

export type DealDraft = { title: string; from: string; place: string; note: string; minPeople: number; costCents: number | null; replyBy: string; options: string[]; savedAt: number };

const str = (v: unknown, max: number) => (typeof v === "string" && v.length <= max ? v : null);
/** Browser storage and metadata are both editable by the person: check the shape. The API still validates everything. */
export function readDealDraft(value: unknown, now = Date.now()): DealDraft | null {
  let v = value;
  if (typeof v === "string") { try { v = JSON.parse(v); } catch { return null; } }
  if (!v || typeof v !== "object") return null;
  const d = v as Record<string, unknown>;
  const title = str(d.title, DEAL.titleMax), from = str(d.from, DEAL.nameMax), place = str(d.place, DEAL.placeMax), note = str(d.note, DEAL.noteMax), replyBy = str(d.replyBy, 10);
  if (!title || !from || place === null || note === null || !replyBy) return null;
  if (typeof d.savedAt !== "number" || d.savedAt > now + 60_000 || now - d.savedAt > MAX_AGE) return null;
  if (!Array.isArray(d.options) || !d.options.length || d.options.length > DEAL.options || !d.options.every(o => typeof o === "string" && o.length <= 30)) return null;
  if (typeof d.minPeople !== "number" || (d.costCents !== null && typeof d.costCents !== "number")) return null;
  return { title, from, place, note, replyBy, minPeople: d.minPeople, costCents: d.costCents as number | null, options: d.options as string[], savedAt: d.savedAt };
}
export function peekDealDraft(): DealDraft | null {
  try { return readDealDraft(localStorage.getItem(DEAL_DRAFT_KEY)); } catch { return null; }
}
export function keepDealDraft(draft: DealDraft) { try { localStorage.setItem(DEAL_DRAFT_KEY, JSON.stringify(draft)); } catch { /* storage unavailable */ } }
export function dropDealDraft() { try { localStorage.removeItem(DEAL_DRAFT_KEY); } catch { /* storage unavailable */ } }
