// In-memory, per-user draft store. Pure module.
// Keeps the MIKA chat draft and attachment alive across screen switches and
// token refreshes without persisting user content to disk. Entries are keyed
// by user id so one account never sees another account's draft, and
// clearAllDrafts() runs on sign-out.

export type ChatDraft<A = unknown> = { text: string; attachment: A | null };

const drafts = new Map<string, ChatDraft>();

export function readDraft<A>(userId: string): ChatDraft<A> {
  return (drafts.get(userId) as ChatDraft<A> | undefined) ?? { text: "", attachment: null };
}

export function writeDraft<A>(userId: string, draft: ChatDraft<A>): void {
  if (!draft.text && !draft.attachment) drafts.delete(userId);
  else drafts.set(userId, draft);
}

export function clearAllDrafts(): void {
  drafts.clear();
}
