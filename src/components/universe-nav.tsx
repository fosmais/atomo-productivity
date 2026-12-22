import { LanguageSwitch, T } from "@/components/i18n";
import TelegramNavLink from "@/components/telegram-nav-link";
import Link from "next/link";
import { PLANETS, type PlanetId } from "@/lib/universe/planets";
import { PAGE_WIDTH } from "@/components/planet-header";
import GrowthLayer from "@/components/growth-layer";
import PushInvite from "@/components/push-invite";

/** One navigation for the whole universe: bottom bar on mobile, top bar on desktop. */
export default function UniverseNav({ active }: { active: PlanetId }) {
  return (
    <>
      <GrowthLayer />
      <PushInvite />
      <nav aria-label="Universo MYRYRA" className="sticky top-0 z-30 -mx-3 mb-5 hidden border-b border-white/10 bg-[#070b1a]/90 px-3 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:block">
        <div className={`${PAGE_WIDTH} flex items-center gap-2`}>
        <Link href="/hoje" className="mr-auto text-sm font-extrabold tracking-[.3em] text-white"><T>{"MYRYRA"}</T></Link>
        {PLANETS.map(p => (
          <Link key={p.id} href={p.href} aria-current={active === p.id ? "page" : undefined} title={p.tagline}
            className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition ${active === p.id ? "border-violet-400 bg-violet-500/20 text-white" : "border-white/10 text-slate-300 hover:border-violet-400/40 hover:text-white"}`}>
            <span aria-hidden="true">{p.icon}</span><T>{p.label}</T>
          </Link>
        ))}
        <TelegramNavLink />
        <LanguageSwitch className="ml-2" />
        </div>
      </nav>
      <nav aria-label="Universo MYRYRA" className="fixed inset-x-0 bottom-0 z-40 border-t border-violet-400/20 bg-[#081321]/95 px-1.5 pb-[env(safe-area-inset-bottom)] pt-1.5 backdrop-blur-xl lg:hidden">
        <div className="grid grid-cols-5 gap-1">
          {PLANETS.map(p => (
            <Link key={p.id} href={p.href} aria-current={active === p.id ? "page" : undefined}
              className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border text-[11px] font-medium ${active === p.id ? "border-violet-400/70 bg-violet-400/15 text-white" : "border-transparent text-slate-300"}`}>
              <span className="text-lg leading-none" aria-hidden="true">{p.icon}</span><span className="truncate"><T>{p.label}</T></span>
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
