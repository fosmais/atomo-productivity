// The Android app (version 3+) shows the full MYRYRA site inside a WebView.
// Pure helpers, kept apart from React Native so they can be unit-tested.

export const APP_USER_AGENT_TAG = "MyryraApp/Android";

/** Schemes handed to the phone (WhatsApp, phone, e-mail, maps, Play Store). */
const EXTERNAL_SCHEMES = new Set(["mailto:", "tel:", "sms:", "whatsapp:", "geo:", "market:"]);

export type NavigationDecision = "load" | "external" | "block";

function parse(url: string): URL | null {
  try { return new URL(url); } catch { return null; }
}

/** Hosts that open inside the app: the site's own host and its bare/www twin. */
export function siteHosts(base: string): Set<string> {
  const host = parse(base)?.hostname.toLowerCase() ?? "";
  if (!host) return new Set();
  const bare = host.replace(/^www\./, "");
  return new Set([host, bare, `www.${bare}`]);
}

/** First page: the daily screen, marked as the Android app (the site then hides plan purchases). */
export function siteStartUrl(base: string): string {
  return `${base.replace(/\/+$/, "")}/hoje?app=android`;
}

/**
 * Decides what happens when the page wants to go somewhere.
 * - MYRYRA pages (https) and inner frames (captcha, embeds) load in the app;
 * - other websites and app links (WhatsApp, phone, e-mail) open outside;
 * - anything else (javascript:, file:, intent:, plain http to MYRYRA) is refused.
 */
export function decideNavigation(url: string, base: string, isTopFrame = true): NavigationDecision {
  const target = parse(url);
  if (!target) return "block";
  const scheme = target.protocol.toLowerCase();
  if (scheme === "about:" || scheme === "data:" || scheme === "blob:") return "load";
  if (!isTopFrame) return scheme === "https:" ? "load" : "block";
  if (scheme === "https:") return siteHosts(base).has(target.hostname.toLowerCase()) ? "load" : "external";
  if (scheme === "http:") return siteHosts(base).has(target.hostname.toLowerCase()) ? "block" : "external";
  return EXTERNAL_SCHEMES.has(scheme) ? "external" : "block";
}

/** Runs before the site's own scripts: marks the device as the app (cookie the site already reads). */
export const BEFORE_LOAD_SCRIPT = `(function(){try{
  if(!/(?:^|;\\s*)myryra_app=android/.test(document.cookie)){document.cookie="myryra_app=android; Path=/; Max-Age=31536000; SameSite=Lax; Secure";}
  window.MYRYRA_NATIVE_APP="android";
  window.MYRYRA_NATIVE_PUSH=true;
}catch(e){}})();true;`;
