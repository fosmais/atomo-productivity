import { createHmac, timingSafeEqual } from "node:crypto";

/** Weekly summary e-mail (pure). */
export type WeeklyData = { firstName: string; proved: number; lessons: number; reviews: number; next: { journey: string; mission: string }[]; upcoming: { title: string; startsAt: string }[] };

const SITE = "https://www.myryra.com";
const when = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** ISO week key in São Paulo, e.g. 2026-W50 (used to send once per week). */
export function weekKey(ms: number) {
  const d = new Date(ms - 3 * 3_600_000);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((d.getTime() - firstThursday.getTime()) / 86_400_000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function unsubscribeToken(userId: string, secret: string) {
  return createHmac("sha256", secret).update(`weekly:${userId}`).digest("base64url").slice(0, 32);
}
export function validUnsubscribe(userId: string, token: string, secret: string) {
  const a = Buffer.from(unsubscribeToken(userId, secret)), b = Buffer.from(String(token));
  return a.length === b.length && timingSafeEqual(a, b);
}

export function weeklyEmail(d: WeeklyData, unsubscribeUrl: string) {
  const hi = d.firstName ? `Oi, ${d.firstName}!` : "Oi!";
  const did = d.proved + d.lessons + d.reviews > 0;
  const missions = (n: number) => `${n} ${n === 1 ? "missão provada" : "missões provadas"}`;
  const subject = did ? `Sua semana na MYRYRA: ${missions(d.proved)} ✦` : "Uma semana nova começa amanhã ✦";
  const lines = [hi, "", did ? "Olha o que você construiu nesta semana:" : "Semana nova, recomeço sem culpa. Um passo pequeno já conta.", ""];
  if (did) lines.push(`🎯 ${missions(d.proved)}`, `✎ ${d.lessons} aula${d.lessons === 1 ? "" : "s"} com a MIKA`, `🔁 ${d.reviews} revis${d.reviews === 1 ? "ão" : "ões"}`, "");
  if (d.next.length) { lines.push("Sua primeira missão da próxima semana:"); for (const n of d.next.slice(0, 3)) lines.push(`• ${n.journey}: ${n.mission}`); lines.push(""); }
  if (d.upcoming.length) { lines.push("Na sua agenda:"); for (const u of d.upcoming.slice(0, 5)) lines.push(`• ${when(u.startsAt)} · ${u.title}`); lines.push(""); }
  lines.push(`Abrir a MYRYRA: ${SITE}/hoje`, "", "MIKA ✦ MYRYRA", "", `Não quer mais receber o resumo semanal? ${unsubscribeUrl}`);
  return { subject, text: lines.join("\n") };
}
