"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Piloto automático: missed missions move to the next days (one per day) at 5h, São Paulo. */
export default function AutopilotToggle({ journeyId }: { journeyId: string }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    createClient().from("myryra_journeys").select("autopilot").eq("id", journeyId).maybeSingle()
      .then(({ data, error }) => { if (alive) setOn(error || !data ? null : Boolean((data as { autopilot?: boolean }).autopilot)); });
    return () => { alive = false; };
  }, [journeyId]);
  if (on === null) return null;
  async function toggle() {
    setBusy(true);
    const next = !on;
    const { error } = await createClient().from("myryra_journeys").update({ autopilot: next }).eq("id", journeyId);
    if (!error) setOn(next);
    setBusy(false);
  }
  return (
    <label className="mt-4 flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <input type="checkbox" checked={on} disabled={busy} onChange={() => void toggle()} className="mt-1 h-4 w-4" />
      <span><span className="block text-sm font-bold text-violet-100">🤖 Piloto automático</span>
        <span className="mt-0.5 block text-xs text-slate-300">Perdeu uma missão? A MIKA remarca sozinha para os próximos dias, uma por dia, sem acumular.</span></span>
    </label>
  );
}
