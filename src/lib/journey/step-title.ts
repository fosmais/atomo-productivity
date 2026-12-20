/** "Semana 4: Revisar o tempo..." → "Revisar o tempo...": the week label is noise on small screens (the trail shows it). */
export const stepTitle = (title: string) => title.replace(/^(Semana|Mês) \d+:\s*/, "").trim() || title;
