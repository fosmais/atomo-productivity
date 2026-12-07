"use client";

import { useEffect } from "react";

/** Marks this device as the Android app when opened by the Play Store app (TWA). */
export default function AndroidAppDetector() {
  useEffect(() => {
    const fromApp = new URLSearchParams(window.location.search).get("app") === "android" || document.referrer.startsWith("android-app://");
    if (fromApp && !/(?:^|;\s*)myryra_app=android/.test(document.cookie))
      document.cookie = "myryra_app=android; Path=/; Max-Age=31536000; SameSite=Lax; Secure";
  }, []);
  return null;
}
