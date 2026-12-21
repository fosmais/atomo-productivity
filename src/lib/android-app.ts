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

/** Client side: is this page inside the MYRYRA Android app itself (v3+, the site in a WebView)?
 *  There Google sign-in is blocked by Google and web push is not available. */
export function isNativeAndroidShell(): boolean {
  if (typeof navigator === "undefined") return false;
  return /MyryraApp\/Android/.test(navigator.userAgent) || (typeof window !== "undefined" && (window as unknown as { MYRYRA_NATIVE_APP?: string }).MYRYRA_NATIVE_APP === "android");
}
