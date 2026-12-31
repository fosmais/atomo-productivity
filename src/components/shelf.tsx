"use client";

import Link from "next/link";
import { useT } from "@/components/i18n";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";

/**
 * Keep a sideways row at its first item until the person swipes it.
 * Android Chrome can open a row scrolled to the side: cards arriving after the
 * first paint, snap re-alignment, the app coming back from the background or
 * a page restored from history. We reset on each of those, never after a touch.
 */
function useStartAtLeft(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let touched = false;
    const reset = () => { if (!touched && el.scrollLeft !== 0) el.scrollLeft = 0; };
    const touch = () => { touched = true; };
    const onShow = () => { touched = false; reset(); };
    const onVisible = () => { if (document.visibilityState === "visible") onShow(); };
    reset();
    const raf = requestAnimationFrame(reset);
    const timers = [150, 500, 1200].map(ms => window.setTimeout(reset, ms));
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(reset) : null;
    ro?.observe(el);
    const mo = new MutationObserver(() => { ro?.disconnect(); ro?.observe(el); for (const c of Array.from(el.children)) ro?.observe(c); reset(); });
    mo.observe(el, { childList: true });
    for (const c of Array.from(el.children)) ro?.observe(c);
    el.addEventListener("pointerdown", touch, { passive: true });
    el.addEventListener("touchstart", touch, { passive: true });
    el.addEventListener("wheel", touch, { passive: true });
    el.addEventListener("keydown", touch);
    window.addEventListener("pageshow", onShow);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelAnimationFrame(raf); timers.forEach(t => window.clearTimeout(t)); ro?.disconnect(); mo.disconnect();
      el.removeEventListener("pointerdown", touch); el.removeEventListener("touchstart", touch); el.removeEventListener("wheel", touch); el.removeEventListener("keydown", touch);
      window.removeEventListener("pageshow", onShow); document.removeEventListener("visibilitychange", onVisible);
    };
  }, [ref]);
}

/** "Amazon" shelf: a titled row that slides sideways on the phone and becomes a grid on desktop. */
export function Shelf({ title, href, hrefLabel = "Ver tudo", children, id, lgCols = 3 }: { title: string; href?: string; hrefLabel?: string; children: ReactNode; id?: string; lgCols?: 1 | 2 | 3 }) {
  const row = useRef<HTMLDivElement>(null);
  const t = useT();
  useStartAtLeft(row);
  return (
    <section id={id} aria-label={t(title)} className="min-w-0 scroll-mt-24">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-base font-bold">{t(title)}</h2>
        {href && (href.startsWith("#")
          ? <a href={href} className="shrink-0 text-xs font-semibold text-violet-200 underline-offset-2 hover:underline">{t(hrefLabel)}</a>
          : <Link href={href} className="shrink-0 text-xs font-semibold text-violet-200 underline-offset-2 hover:underline">{t(hrefLabel)}</Link>)}
      </div>
      <div ref={row} data-shelf-row="" className={`-mx-3 flex snap-x snap-proximity overscroll-x-contain scroll-px-3 gap-3 overflow-x-auto px-3 pb-2 sm:scroll-px-6 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:grid ${{ 1: "lg:grid-cols-1", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3" }[lgCols]} lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden`}>
        {children}
      </div>
    </section>
  );
}

/** One card on a shelf: ~3/4 of the phone width so the next card peeks in. */
export function ShelfCard({ children, href, tone = "violet", external = false }: { children: ReactNode; href?: string; tone?: "violet" | "sky" | "emerald" | "amber"; external?: boolean }) {
  const toneCls = { violet: "border-violet-400/25 bg-[#120f2a]", sky: "border-sky-300/30 bg-[#0b1630]", emerald: "border-emerald-300/30 bg-[#0b1d1a]", amber: "border-amber-300/30 bg-[#1d160b]" }[tone];
  const cls = `flex w-[76%] max-w-[300px] shrink-0 snap-start flex-col rounded-2xl border p-4 text-sm lg:w-auto lg:max-w-none ${toneCls}`;
  if (!href) return <article className={cls}>{children}</article>;
  if (external) return <a href={href} target="_blank" rel="noopener noreferrer" className={`${cls} hover:brightness-125`}>{children}</a>;
  return href.startsWith("#") ? <a href={href} className={`${cls} hover:brightness-125`}>{children}</a> : <Link href={href} className={`${cls} hover:brightness-125`}>{children}</Link>;
}

export type Shortcut = { label: string; href: string; icon: string };

/**
 * Round shortcut tiles ("categorias" da Amazon): ONE row, a carousel everywhere. Swipe on the phone;
 * on a computer it also gets ‹ › buttons and soft edges, so it never wraps into a second row. Up to 5 tiles fit a 360px phone whole, without swiping.
 */
export function ShortcutRow({ items, label = "Atalhos" }: { items: Shortcut[]; label?: string }) {
  const row = useRef<HTMLElement>(null);
  const t = useT();
  const [edges, setEdges] = useState({ left: false, right: false });
  useStartAtLeft(row);
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const update = () => setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    const raf = requestAnimationFrame(update);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); el.removeEventListener("scroll", update); };
  }, []);
  const slide = (dir: 1 | -1) => { const el = row.current; if (el) el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.8), behavior: "smooth" }); };
  const arrow = "absolute top-5 z-10 hidden h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-slate-950/90 text-lg text-white shadow-lg hover:bg-slate-800 lg:flex";
  return (
    <div className="relative">
      {edges.left && <button type="button" onClick={() => slide(-1)} aria-label={t("Ver atalhos anteriores")} className={`${arrow} -left-3`}>‹</button>}
      <nav ref={row} aria-label={t(label)} className={`-mx-3 flex snap-x snap-proximity scroll-px-3 gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:px-1 [&::-webkit-scrollbar]:hidden ${edges.right ? "lg:[mask-image:linear-gradient(to_right,black_92%,transparent)]" : ""}`}>
        {items.map(s => {
          const inner = <><span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-xl">{s.icon}</span><span className="mt-1 block w-full max-w-16 text-center text-[11px] leading-tight text-slate-300">{t(s.label)}</span></>;
          const cls = "flex min-w-[3.75rem] flex-1 snap-start flex-col items-center rounded-xl py-1 hover:bg-white/[0.05] sm:w-[4.5rem] sm:flex-none";
          return s.href.startsWith("#") ? <a key={s.href + s.label} href={s.href} className={cls}>{inner}</a> : <Link key={s.href + s.label} href={s.href} className={cls}>{inner}</Link>;
        })}
      </nav>
      {edges.right && <button type="button" onClick={() => slide(1)} aria-label={t("Ver mais atalhos")} className={`${arrow} -right-3`}>›</button>}
    </div>
  );
}
