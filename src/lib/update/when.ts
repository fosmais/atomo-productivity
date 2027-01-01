/** Pure rule: may an outdated page reload by itself when the person comes back to it? Only after a while away and with nothing in progress. */
export const AWAY_MS = 10 * 60_000;
export const mayReload = (i: { outdated: boolean; awayMs: number; typing: boolean; busy: boolean }) => i.outdated && i.awayMs >= AWAY_MS && !i.typing && !i.busy;
