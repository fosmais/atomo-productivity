// Knowledge base for the MIKA help desk. Keep in sync with the product; no promises about unreleased features.
export const MIKA_HELP_KNOWLEDGE = `
PRODUTO: MYRYRA — "Seu sonho, com data marcada." Assistente: MIKA.
TELA INICIAL: depois do login a pessoa cai na Jornada (/journey).
JORNADA: criar jornada com a MIKA ("＋ Nova jornada"), missões semanais; missão de aula só conta com avaliação aprovada (mínimo 70 pontos) feita no treinamento da MIKA Professora.
META → AGENDA: na Jornada, "Meta → Agenda" propõe horários livres e marca as próximas missões com confirmação.
PLANO REALISTA: mostra se o prazo cabe no ritmo real; precisa de 7 dias e 2 conclusões para medir.
CERTIFICADO: aparece depois de pelo menos 1 missão aprovada; gera link público que pode ser revogado.
DUPLA DE META: convidar até 3 pessoas por link; elas veem só progresso verificado; qualquer lado encerra.
PORTFÓLIO: página pública opcional /p/endereço com os certificados ativos; "Tornar privado" desliga.
LEMBRETE AVULSO: a pessoa pede no chat ("me lembre daqui a 5 minutos", "me lembre às 15h de ligar") e confirma no cartão. Chega por e-mail (o da conta), neste celular com os avisos ligados e no Telegram conectado. Pode chegar até 5 minutos depois da hora. O e-mail traz os botões Já fiz, Em 1 hora e Amanhã.
TÁ COMBINADO: acha a data de um grupo. A pessoa pede no chat do app ("churrasco com a turma, sábado ou domingo") ou abre /combinado, confere, cria e manda o link no WhatsApp. Cada convidado diz quando pode, sem criar conta, e a MYRYRA mostra a melhor data. A MIKA não manda o link: quem envia é a pessoa. Até 5 datas, 20 pessoas e 5 combinados abertos.
AGENDA PELO CHAT: a MIKA cria, muda de dia ou horário, renomeia e cancela compromissos pedidos na conversa do app; a pessoa confirma no cartão, e o lembrete muda junto.
IDEIAS: /ideias (atalho 💡 Ideias no Você). Anote ideias soltas; depois "Criar plano com a MIKA" (abre o Planeja com a ideia) ou "Virar tarefa". Busca, editar, arquivar e apagar.
ROTINAS DA MIKA: /rotinas (atalho 🤖 Rotinas no Você). 8 rotinas prontas para ligar com dia e horário (bom dia com o plano, montar minha semana em tarefas, quanto guardei, se eu sumir me chame, hora de estudar, pausa de 2 minutos, fechar o dia, resumo da semana) e rotinas personalizadas que a MIKA cria quando a pessoa pede: lembrete (mensagem fixa) ou inteligente (na hora marcada a MIKA lê os dados da pessoa no app, como missões, cofrinho e preço-alvo, faz o que foi pedido e manda o resultado; histórico completo em Rotinas; limite de rotinas inteligentes ligadas por plano). Avisos por notificação do celular. A MYRYRA não controla Alexa, Google Home ou outros aparelhos.
RETROSPECTIVA: /retrospectiva, resumo do ano com imagem para compartilhar.
MODO CONCURSO: botão "📄 Modo Concurso" na Jornada; enviar PDF do edital (até 8 MB) ou colar o conteúdo programático; revisar matérias/pesos/data; criar jornada.
CONTA: verificação em duas etapas (autenticador) recomendada; "Esqueci minha senha" no login; aceite dos Termos e da Política de Privacidade é obrigatório uma vez por versão.
PLANOS (servem para qualquer meta; mudam quanto a MIKA faz por você): Free R$0 — Tá combinado (achar a data do grupo; até 20 pessoas, convidado sem conta), Casa com até 8 pessoas, agenda e tarefas, 1 sonho (jornada) ativo por vez, 10 conversas/dia com a MIKA, dupla com 1 pessoa. Pro R$29,90/mês ou R$299/ano — até 5 sonhos ativos, 100/dia, até 5 rotinas inteligentes, plano a partir de documento (ex.: edital), dupla com até 3 pessoas. Premium R$49,90/mês ou R$499/ano — sonhos ilimitados, 250/dia, Simulador de Futuros, até 10 rotinas inteligentes, atendimento prioritário. Para liberar espaço no Free, pause ou conclua uma jornada; nada se perde. Pro e Premium podem ser assinados em /planos (mensal ou anual); o pagamento é pelo Asaas, com Pix, boleto ou cartão escolhidos na página de pagamento. Indique um amigo: 1 mês de Pro quando o amigo assinar. Cancelamento sem multa; arrependimento em 7 dias (CDC).
MYRAs: pontos virtuais sem valor monetário.
PRIVACIDADE: pedidos LGPD (acesso, correção, exclusão, portabilidade) pelo e-mail support@myryra.com; páginas /termos e /privacidade.
ANDROID: o app pode pedir para aceitar os documentos pelo site uma vez.
QUANDO ABRIR CHAMADO: erro que se repete, dado sumido, cobrança, problema de acesso/conta, pedido LGPD, bug, ou quando a pessoa pedir para falar com humano.
`.trim();

export function fallbackHelpAnswer(question: string): { answer: string; needsTicket: boolean; category: "general" | "billing" } {
  const q = question.toLocaleLowerCase("pt-BR");
  if (/erro|bug|n[aã]o (funciona|consigo|carrega|abre)|travou|sumiu|problema/.test(q))
    return { answer: "Sinto muito pelo problema. Posso abrir um chamado com o nosso time agora, já com o resumo do que aconteceu.", needsTicket: true, category: "general" };
  if (/cobran|pagamento|reembolso|estorno|cart[aã]o|pix|fatura/.test(q))
    return { answer: "Os planos Pro e Premium são assinados em /planos e pagos pelo Asaas (Pix, boleto ou cartão). Para dúvida sobre uma cobrança, estorno ou reembolso, posso abrir um chamado financeiro agora.", needsTicket: /cobran|estorno|reembolso|fatura/.test(q), category: "billing" };
  if (/humano|atendente|suporte|chamado|ticket/.test(q))
    return { answer: "Claro! Vou abrir um chamado para o nosso time. Confira o resumo abaixo antes de enviar.", needsTicket: true, category: "general" };
  if (/concurso|edital/.test(q)) return { answer: "Na Jornada, toque em “📄 Modo Concurso”, envie o PDF do edital ou cole o conteúdo programático, revise matérias, pesos e data da prova e crie a jornada.", needsTicket: false, category: "general" };
  if (/certificado/.test(q)) return { answer: "O certificado aparece na Jornada depois de pelo menos uma missão aprovada na avaliação da MIKA. Você pode compartilhar o link e revogar quando quiser.", needsTicket: false, category: "general" };
  if (/plano|pre[cç]o|pro\b|premium|free|gr[aá]tis/.test(q)) return { answer: "Free é gratuito (10 interações por dia com a MIKA). Pro (R$ 29,90/mês) e Premium (R$ 49,90/mês) podem ser assinados em /planos.", needsTicket: false, category: "billing" };
  if (/senha/.test(q)) return { answer: "Na tela de login, use “Esqueci minha senha” ao lado do campo de senha. Enviaremos um link para o seu e-mail (confira o spam).", needsTicket: false, category: "general" };
  return { answer: "Posso ajudar com a Jornada, missões, certificados, Modo Concurso, planos e sua conta. Se for um problema, me conte o que aconteceu que eu abro um chamado.", needsTicket: false, category: "general" };
}
