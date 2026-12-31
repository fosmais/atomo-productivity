// Someone who creates the account to use the Casa (or to accept a Casa invite) must land there afterwards.
// Google sign-up keeps ?next, but the e-mail link opens /auth/confirm, often in another browser than Instagram's
// or WhatsApp's, so the destination travels with the account (user_metadata.house_start) and is used once.
const invite = /^\/casa\/convite\/[0-9a-f]{32}$/;

/** Only the Casa or a Casa invite: metadata is editable by the person, so nothing else is ever followed. */
export function houseStart(value: unknown): string | null {
  return typeof value === "string" && (value === "/casa" || invite.test(value)) ? value : null;
}
