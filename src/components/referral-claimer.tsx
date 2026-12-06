"use client";

import { useEffect } from "react";

/** After signup, links the new account to the invite code saved on the login page (runs once). */
export default function ReferralClaimer() {
  useEffect(() => {
    let code = "";
    try { code = localStorage.getItem("myryra_ref") ?? ""; } catch { return; }
    if (!code) return;
    fetch("/api/referral/claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) })
      .then(r => { if (r.ok) { try { localStorage.removeItem("myryra_ref"); } catch { /* ignore */ } } })
      .catch(() => { /* retry next visit */ });
  }, []);
  return null;
}
