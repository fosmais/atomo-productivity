/** Counts a step once per tab. Fire and forget: the screen never waits for it. */
export function countDealStep(step: "open" | "draft" | "guest_open") {
  try {
    const key = `myryra_deal_step_${step}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch { /* storage unavailable: counts anyway */ }
  void fetch("/api/telemetry/combinado", { method: "POST", body: step, keepalive: true }).catch(() => undefined);
}
