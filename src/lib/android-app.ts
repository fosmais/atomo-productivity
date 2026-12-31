/** The Android app (Trusted Web Activity) opens /hoje?app=android; a cookie remembers it for this device. */
export const ANDROID_APP_COOKIE = "myryra_app";

/** Server side: did this request come from the Android app? */
export function isAndroidAppRequest(request: Request): boolean {
  return /(?:^|;\s*)myryra_app=android(?:;|$)/.test(request.headers.get("cookie") ?? "");
}

/** Client side: is this page running inside the Android app? */
export function isAndroidAppClient(): boolean {
  return typeof document !== "undefined" && /(?:^|;\s*)myryra_app=android(?:;|$)/.test(document.cookie);
}

type NativeWindow = { MYRYRA_NATIVE_PUSH?: boolean; ReactNativeWebView?: { postMessage: (s: string) => void } };
/** Client side: app version 4+, which can receive notices. Older versions keep Telegram and e-mail. */
export const hasNativePush = () => typeof window !== "undefined" && (window as unknown as NativeWindow).MYRYRA_NATIVE_PUSH === true && !!(window as unknown as NativeWindow).ReactNativeWebView;

export type NativePush = { permission: "granted" | "undetermined" | "denied"; device: { kind: "token" | "fid"; id: string } | null };
let seq = 0;
/** Asks the app about notices on this phone. "enable" shows Android's permission question. */
export function askNativePush(action: "state" | "enable" | "settings"): Promise<NativePush> {
  return new Promise(resolve => {
    const id = `${Date.now()}-${++seq}`;
    const done = (r: NativePush) => { clearTimeout(timer); window.removeEventListener("myryra:native-push", on); resolve(r); };
    const on = (e: Event) => { const d = (e as CustomEvent<NativePush & { id: string }>).detail; if (d?.id === id) done({ permission: d.permission, device: d.device ?? null }); };
    // The permission question waits for the person; the rest answers right away.
    const timer = setTimeout(() => done({ permission: "undetermined", device: null }), action === "enable" ? 120_000 : 8_000);
    window.addEventListener("myryra:native-push", on);
    (window as unknown as NativeWindow).ReactNativeWebView!.postMessage(JSON.stringify({ type: "myryra:push", id, action }));
  });
}

/** Client side: is this page inside the MYRYRA Android app itself (v3+, the site in a WebView)?
 *  There Google sign-in is blocked by Google and web push is not available. */
export function isNativeAndroidShell(): boolean {
  if (typeof navigator === "undefined") return false;
  return /MyryraApp\/Android/.test(navigator.userAgent) || (typeof window !== "undefined" && (window as unknown as { MYRYRA_NATIVE_APP?: string }).MYRYRA_NATIVE_APP === "android");
}
