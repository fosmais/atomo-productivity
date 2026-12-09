/**
 * Browsers embedded in other apps (WhatsApp, Instagram, Facebook, LinkedIn, TikTok...).
 * Google sign-in is often blocked or loses the session there, so we suggest the real browser.
 */
export function isInAppBrowser(ua: string): boolean {
  return /\b(FBAN|FBAV|FB_IAB|Instagram|WhatsApp|LinkedInApp|BytedanceWebview|musical_ly|TikTok|Line\/|MicroMessenger|Snapchat|Twitter)\b/i.test(ua) ||
    // Android WebView ("; wv)") opened by another app
    /;\s?wv\)/.test(ua);
}
