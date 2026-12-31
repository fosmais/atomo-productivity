/** The MYRYRA Android app as a device for notices. Pure: address format shared by the site, the API and the sender. */
const BASE = "https://fcm.googleapis.com/myryra-app/";
const ID = /^[A-Za-z0-9_:-]{16,900}$/;
export type AppTarget = { kind: "token" | "fid"; id: string };

export function appEndpoint(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const { kind, id } = value as Record<string, unknown>;
  return (kind === "token" || kind === "fid") && typeof id === "string" && ID.test(id) ? `${BASE}${kind}/${id}` : null;
}
export function appTarget(endpoint: string): AppTarget | null {
  if (!endpoint.startsWith(BASE)) return null;
  const [kind, id, extra] = endpoint.slice(BASE.length).split("/");
  return (kind === "token" || kind === "fid") && ID.test(id ?? "") && extra === undefined ? { kind, id } : null;
}
