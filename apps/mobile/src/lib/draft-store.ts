// In-memory, per-user draft store for the MIKA composer.
// Survives component remounts (navigation, token refresh, MFA step-up) inside
// the same app process, is never persisted to disk and is wiped on sign-out
// or user switch, so one account can never see another account's draft.

export type ComposerAttachment = {
  uri: string;
  name: string;
  size?: number | null;
  mimeType?: string | null;
};

export type ComposerDraft = {
  text: string;
  attachment: ComposerAttachment | null;
  voiceUri: string | null;
};

const EMPTY: ComposerDraft = Object.freeze({ text: "", attachment: null, voiceUri: null });

let ownerId: string | null = null;
const drafts = new Map<string, ComposerDraft>();

/** Binds the store to the signed-in user; switching user clears everything. */
export function bindDraftOwner(userId: string | null): void {
  if (userId === ownerId) return;
  drafts.clear();
  ownerId = userId;
}

export function readDraft(userId: string): ComposerDraft {
  if (!userId || userId !== ownerId) return EMPTY;
  return drafts.get(userId) ?? EMPTY;
}

export function writeDraft(userId: string, patch: Partial<ComposerDraft>): void {
  if (!userId || userId !== ownerId) return;
  const next = { ...readDraft(userId), ...patch };
  if (!next.text && !next.attachment && !next.voiceUri) drafts.delete(userId);
  else drafts.set(userId, next);
}

export function clearDraft(userId: string): void {
  drafts.delete(userId);
}

export function clearAllDrafts(): void {
  drafts.clear();
  ownerId = null;
}
