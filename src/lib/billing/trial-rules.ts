/** Pure rules of the 7-day trial (no server imports, so the tests run them for real). */
export type RemoteSub = { id?: unknown; customer?: unknown; status?: unknown; cycle?: unknown; billingType?: unknown; nextDueDate?: unknown; value?: unknown; deleted?: unknown };
export type RemotePayment = { dueDate?: unknown; value?: unknown };
export type TrialExpectation = { customerId: string; cycle: string; chargeOn: string; value: number };

export const addDays = (day: string, days: number) => new Date(Date.parse(day + "T12:00:00Z") + days * 86_400_000).toISOString().slice(0, 10);

/** Same customer, card, cycle and price: everything except the first charge date. */
export function isTrialCandidate(s: RemoteSub, e: TrialExpectation): s is RemoteSub & { id: string } {
  return typeof s.id === "string" && /^sub_[A-Za-z0-9_-]+$/.test(s.id) && s.customer === e.customerId && s.status === "ACTIVE" && s.deleted !== true
    && s.billingType === "CREDIT_CARD" && s.cycle === e.cycle && Number(s.value) === e.value;
}

/**
 * The first charge must be on the 8th day. Asaas creates charges up to 40 days ahead and then moves the subscription's
 * nextDueDate to the NEXT charge, so the earliest charge already created is what tells the real first date.
 */
export function firstChargeMatches(s: RemoteSub, payments: RemotePayment[], chargeOn: string): boolean {
  const dates = payments.map(p => p.dueDate).filter((d): d is string => typeof d === "string").map(d => d.slice(0, 10)).sort();
  if (dates.length) return dates[0] === chargeOn;
  return typeof s.nextDueDate === "string" && s.nextDueDate.slice(0, 10) === chargeOn;
}

/** The notice sent two days before the first charge. */
export function trialEndingEmail(i: { plan: string; value: string; chargeOn: string }) {
  const br = (d: string) => d.split("-").reverse().join("/");
  return {
    subject: `Seu teste grátis termina em 2 dias (cobrança em ${br(i.chargeOn)})`,
    text: `Olá!\n\nSeu teste grátis do MYRYRA ${i.plan} está terminando.\n\nNo dia ${br(i.chargeOn)} será feita a primeira cobrança de ${i.value} no cartão que você cadastrou.\n\nQuer continuar? Não precisa fazer nada.\n\nNão quer ser cobrado? Cancele até ${br(addDays(i.chargeOn, -1))} em Planos → Minha assinatura:\nhttps://www.myryra.com/planos#minha-assinatura\n\nDúvidas: responda este e-mail.\n\nMIKA · MYRYRA`,
  };
}
