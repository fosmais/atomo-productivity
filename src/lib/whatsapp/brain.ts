/** Pure parts of MIKA on WhatsApp: intents that need no AI, and safe links back into the app. */
const SITE = "https://www.myryra.com";
const enc = encodeURIComponent;

export const LINK_CODE = /^(?:\/start\s+|mika\s*)?(\d{6})$/i;

export function linkFor(kind: "concierge" | "lesson" | "journey", text: string) {
  const t = text.slice(0, 300);
  if (kind === "concierge") return `${SITE}/resolve?ask=${enc(t)}`;
  if (kind === "lesson") return `${SITE}/mika-professora?topic=${enc(t)}`;
  return `${SITE}/journey?goal=${enc(t)}#journey-create`;
}

export type QuickIntent = { kind: "help" } | { kind: "today" } | { kind: "task"; title: string } | { kind: "unlink" } | { kind: "reminders"; on: boolean } | { kind: "ask_event" };

/** Commands people type a lot; everything else goes to the AI. */
export function quickIntent(text: string): QuickIntent | null {
  const t = text.trim();
  if (/^(ajuda|menu|oi|olá|ola|bom dia|boa tarde|boa noite)\W*$/i.test(t)) return { kind: "help" };
  if (/^\/(start|help|ajuda|menu)\b/i.test(t)) return { kind: "help" };
  if (/^(hoje|meu dia|agenda|o que tenho hoje)\W*$/i.test(t)) return { kind: "today" };
  if (/^(desconectar|sair|parar)\W*$/i.test(t)) return { kind: "unlink" };
  if (/^\/?(parar|pausar|desligar|desativar|silenciar)\s+(os\s+)?(lembretes|avisos|notifica[cç][oõ]es)\W*$/i.test(t)) return { kind: "reminders", on: false };
  if (/^\/?((ativar|ligar|voltar)\s+(os\s+)?(lembretes|avisos|notifica[cç][oõ]es)|lembretes)\W*$/i.test(t)) return { kind: "reminders", on: true };
  const m = t.match(/^(?:anotar|anota|lembrar|lembre|tarefa)\s*[:\-]?\s+(.{2,200})$/i);
  if (m) return { kind: "task", title: m[1].trim() };
  if (isVagueEventRequest(t)) return { kind: "ask_event" };
  return null;
}

const WHEN_WORDS = /\d|\b(hoje|amanh[ãa]|depois de amanh[ãa]|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo|semana que vem|pr[óo]xim[ao]|m[êe]s que vem|meio[- ]dia|manh[ãa]|tarde|noite)\b/i;

/** "Abrir um compromisso na minha agenda", "marcar uma reunião": asks to schedule something without saying what or when. */
export function isVagueEventRequest(text: string): boolean {
  const t = text.trim();
  if (t.length > 120 || WHEN_WORDS.test(t)) return false;
  const verb = /\b(abr\w*|cri\w*|marc\w*|agend\w*|coloc\w*|p[oô]r|bota\w*|adicion\w*|inclu\w*|lan[çc]\w*|cadastr\w*|quero|preciso)\b/i;
  const thing = /\b(compromisso|evento|reuni[ãa]o|consulta|hor[áa]rio|agenda(mento)?)\b/i;
  return verb.test(t) && thing.test(t);
}

export const ASK_EVENT = "📅 Claro! Me diga *o que é, o dia e o horário* numa mensagem só, por exemplo: *dentista quinta às 15h* ou *reunião com a Ana amanhã às 9h30*. Se preferir, mande um áudio ou a foto do convite.";

/** WhatsApp is for the person's own agenda, tasks and missions, not a general-purpose assistant (Meta treats and charges those differently). */
export const FOCUS_RULE = "Neste canal você cuida SOMENTE da agenda, das tarefas, das missões e das provas da pessoa, e encaminha aulas, sonhos, passeios e viagens para o app. Se ela pedir para criar ou escrever algo (receita, treino, texto, tradução, lista de ideias) ou fizer uma pergunta de conhecimento geral, use route 'content' com reply vazio: NÃO responda ao pedido. Cumprimentos, agradecimentos e dúvidas sobre a MYRYRA continuam em 'none'.";
export const FOCUS_REPLY = "Aqui no WhatsApp eu cuido da sua agenda, das suas tarefas e das suas missões. 💜 Para receitas, treinos, textos e outras perguntas, fale comigo no app: https://www.myryra.com/hoje";

export type ChannelName = "WhatsApp" | "Telegram";

/** Reminders go out by app notification and Telegram (api/push/dispatch). WhatsApp only accepts approved, paid templates outside the 24h window, so nothing is sent there. */
export const remindersInChat = (channel: ChannelName) => channel === "Telegram";
export const REMINDERS_IN_APP = "🔔 Os lembretes ainda não chegam pelo WhatsApp: eles vêm pelas notificações do app ou pelo Telegram. Para ligar ou desligar: https://www.myryra.com/hoje#avisos";

export function helpFor(channel: ChannelName) {
  return [
    `Oi! Eu sou a MIKA ✦ Aqui no ${channel} você pode:`,
    "• *hoje* ou *o que tenho amanhã?*: ver suas missões, aulas e compromissos",
    `• *me lembre daqui a 1 hora de ligar*: te aviso na hora${remindersInChat(channel) ? "" : ", no seu e-mail"}`,
    remindersInChat(channel)
      ? "• lembretes: agenda às 7h, aviso antes dos compromissos e um toque quando as tarefas ficam paradas (*parar lembretes* / *ativar lembretes*)"
      : "• lembretes: chegam pelo app ou pelo Telegram, não por aqui. Ligue em https://www.myryra.com/hoje#avisos",
    "• *anotar pagar o IPVA amanhã*: criar uma tarefa",
    ...(channel === "Telegram" ? ["• *churrasco com a turma, sábado ou domingo às 13h*: crio um link para cada um dizer quando pode"] : []),
    "• mandar um áudio ou a foto de um convite: eu agendo",
    "• pedir um jantar, uma viagem ou uma aula: eu preparo e te mando o link",
    `• *desconectar*: desligar o ${channel} da sua conta`,
  ].join("\n");
}

/** Kept for existing callers and tests. */
export const HELP = helpFor("WhatsApp");

/** Due date words → YYYY-MM-DD in São Paulo. */
export function dueFromText(text: string, nowMs: number): string | null {
  const day = (offset: number) => new Date(nowMs - 3 * 3_600_000 + offset * 86_400_000).toISOString().slice(0, 10);
  if (/(?<![\p{L}])hoje(?![\p{L}])/iu.test(text)) return day(0);
  if (/(?<![\p{L}])amanh[ãa](?![\p{L}])/iu.test(text)) return day(1);
  const m = text.match(/\b(\d{1,2})\/(\d{1,2})\b/);
  if (m) {
    const today = day(0);
    let year = Number(today.slice(0, 4));
    const mm = String(Number(m[2])).padStart(2, "0"), dd = String(Number(m[1])).padStart(2, "0");
    if (Number(mm) < 1 || Number(mm) > 12 || Number(dd) < 1 || Number(dd) > 31) return null;
    if (`${year}-${mm}-${dd}` < today) year++;
    return `${year}-${mm}-${dd}`;
  }
  return null;
}
