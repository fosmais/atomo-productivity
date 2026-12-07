"use client";

import { useEffect } from "react";

/** Registers the MYRYRA service worker (notices + offline message; no caching). Needed by the Android app and installs. */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || location.hostname === "localhost") return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => { /* not critical */ });
  }, []);
  return null;
}
