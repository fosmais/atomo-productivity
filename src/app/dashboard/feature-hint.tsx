"use client";

import { T } from "@/components/i18n";

import { useEffect, useId, useRef, useState } from "react";

type Props = { label: string; title: string; description: string; tip?: string };

export default function FeatureHint({ label, title, description, tip }: Props) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);
  return <span ref={root} className="relative inline-flex max-w-full items-center gap-2 align-middle" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
    <span className="text-xs font-semibold uppercase tracking-widest text-violet-400"><T>{label}</T></span>
    <button type="button" aria-label={`Como funciona: ${label}`} aria-expanded={open} aria-controls={id}
      onClick={() => setOpen(value => !value)} onFocus={() => setOpen(true)}
      className="inline-flex shrink-0 items-center justify-center rounded-full border border-violet-500/50 px-3 py-1.5 text-xs font-semibold text-violet-200 transition hover:border-violet-300 hover:bg-violet-500/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400">ⓘ Como funciona?</button>
    {open && <span id={id} role="tooltip" className="absolute bottom-full left-0 z-50 mb-2 w-[min(19rem,calc(100vw-3rem))] rounded-xl border border-violet-500/50 bg-slate-950 p-4 text-left normal-case tracking-normal text-white shadow-2xl shadow-violet-950/40">
      <strong className="block text-sm font-semibold text-violet-200"><T>{title}</T></strong>
      <span className="mt-1 block text-sm font-normal leading-relaxed text-slate-200"><T>{description}</T></span>
      {tip && <span className="mt-2 block text-xs font-normal text-slate-400"><T>{tip}</T></span>}
    </span>}
  </span>;
}
