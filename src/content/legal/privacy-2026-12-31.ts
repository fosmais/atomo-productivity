import { COMPANY, type LegalDocument } from "./types";

// Privacy Policy v4: adds notices in the Android app (Firebase) and in browsers. The app paragraph was approved by the owner on 2026-12-31;
// legal review recommended. The published version is recorded by database/legal/publish_privacy_2026-12-31.sql.
export const privacy20261231: LegalDocument = {
  kind: "privacy",
  title: "Política de Privacidade",
  version: "2026-12-31",
  effectiveLabel: "Versão 2026-12-31",
  summary: [
    "Usamos seus dados para fazer a MYRYRA funcionar: organizar metas, agenda e tarefas, conversar com a MIKA e proteger sua conta.",
    "Não vendemos seus dados e não os usamos para publicidade de terceiros.",
    "Alguns fornecedores (hospedagem, banco de dados, inteligência artificial, e-mail) processam dados em nosso nome, inclusive fora do Brasil, com salvaguardas contratuais.",
    "Recursos públicos, como certificado, portfólio e dupla de meta, só existem se você ativar, e você pode desativá-los quando quiser.",
    `Você pode acessar, corrigir, exportar ou pedir a exclusão dos seus dados pelo e-mail ${COMPANY.email}.`,
  ],
  sections: [
    { id: "quem-somos", title: "1. Quem é o controlador dos seus dados", paragraphs: [
      `A ${COMPANY.legalName} (nome fantasia ${COMPANY.tradeName}), inscrita no CNPJ ${COMPANY.cnpj}, é a controladora dos dados pessoais tratados na plataforma MYRYRA (site ${COMPANY.site} e aplicativos), nos termos da Lei nº 13.709/2018 (Lei Geral de Proteção de Dados — LGPD).`,
      `Canal do Encarregado (DPO) e de atendimento ao titular: ${COMPANY.email}.`,
    ]},
    { id: "dados", title: "2. Quais dados tratamos", paragraphs: ["Tratamos apenas os dados necessários aos recursos que você usa:"], bullets: [
      "Cadastro e conta: nome, e-mail, senha (armazenada de forma criptografada pelo provedor de autenticação), data de criação da conta e, se você usar, login com Google.",
      "Segurança: registros de acesso (data, hora e endereço IP), fatores de verificação em duas etapas e resultado da verificação antirrobô.",
      "Conteúdo que você cria: metas, jornadas, missões, tarefas, eventos de agenda, respostas a exercícios, avaliações e mensagens trocadas com a MIKA.",
      "Integrações que você autorizar: eventos do Google Agenda e tarefas do Todoist, somente com o acesso que você conceder e enquanto ele estiver ativo.",
      "MIKA no WhatsApp e no Telegram, se você conectar: seu número de telefone ou identificador do chat, seu nome de perfil, a data e a hora das mensagens e o conteúdo que você enviar (textos, áudios e fotos). Usamos esse conteúdo para responder e realizar o que você pediu. Não guardamos a conversa completa nem os arquivos de áudio e foto, apenas o que virar tarefa, compromisso ou registro na sua conta.",
      "Avisos no app Android, se você ativar: um código que identifica a instalação do aplicativo e o texto do aviso, como o nome e o horário do compromisso, enviados pelo Firebase, do Google, para entregar a notificação. Você pode desligar quando quiser no aplicativo ou nos ajustes do celular.",
      "Avisos no navegador, se você ativar: o endereço de entrega criado pelo seu navegador e o texto do aviso, que segue criptografado até o seu aparelho.",
      "Módulos opcionais: informações financeiras e de bem-estar que você mesmo registrar. Dados de saúde são dados pessoais sensíveis e recebem proteção reforçada (item 4).",
      "Pagamentos, quando disponíveis: dados de cobrança tratados pelo intermediador de pagamentos. A MYRYRA não armazena o número completo do seu cartão.",
      "Suporte: chamados, mensagens e respostas trocadas com o nosso atendimento.",
    ]},
    { id: "finalidades", title: "3. Para que usamos e com qual base legal", paragraphs: ["Cada uso tem uma base legal prevista no art. 7º da LGPD:"], bullets: [
      "Prestar o serviço contratado (contas, jornadas, agenda, MIKA, certificados e recursos do seu plano): execução de contrato (art. 7º, V).",
      "Proteger sua conta e prevenir fraudes (verificação em duas etapas, antirrobô, limites de uso): legítimo interesse e proteção do titular (art. 7º, IX), e prevenção à fraude.",
      "Guardar registros de acesso pelo prazo legal: cumprimento de obrigação legal (Marco Civil da Internet, art. 15) — art. 7º, II.",
      "Emitir cobranças e documentos fiscais, quando houver plano pago: execução de contrato e obrigação legal.",
      "Atender seus pedidos e chamados de suporte: execução de contrato e exercício regular de direitos.",
      "Melhorar a plataforma com métricas agregadas e sem identificação: legítimo interesse, sempre com a menor quantidade de dados possível.",
      "Recursos opcionais e públicos (integrações, certificado, portfólio, dupla de meta, e-mails não essenciais): consentimento, que você pode revogar a qualquer momento.",
    ]},
    { id: "sensiveis", title: "4. Dados sensíveis", paragraphs: [
      "Informações de saúde e bem-estar só são tratadas se você as registrar e com o seu consentimento específico e destacado (art. 11, I, da LGPD), exclusivamente para personalizar os recursos de bem-estar. Você pode apagá-las a qualquer momento.",
    ]},
    { id: "ia", title: "5. Inteligência artificial (MIKA)", paragraphs: [
      "Quando você conversa com a MIKA, pede um plano, envia um edital ou faz um exercício, o conteúdo necessário é enviado a um provedor de inteligência artificial para gerar a resposta.",
      "Configuramos as chamadas, sempre que o provedor permite, para não armazenar o conteúdo para treinamento de modelos. Não envie senhas, dados de cartão ou documentos de terceiros sem autorização.",
      "No WhatsApp e no Telegram, áudios são transcritos e fotos são lidas por inteligência artificial. Nesses canais, quando você pede para anotar ou agendar algo, a MIKA registra na hora e avisa o que foi salvo. Você pode corrigir ou apagar no aplicativo.",
      "No aplicativo, a MIKA sugere; ações como marcar eventos, criar jornadas ou emitir certificados dependem da sua confirmação. Você pode pedir revisão humana de decisões tomadas unicamente com base em tratamento automatizado (art. 20 da LGPD).",
    ]},
    { id: "compartilhamento", title: "6. Com quem compartilhamos", paragraphs: [
      "Não vendemos dados pessoais. Compartilhamos apenas com fornecedores (operadores) que tratam dados em nosso nome, sob contrato e com obrigações de segurança e confidencialidade:",
    ], bullets: [
      "Supabase — banco de dados e autenticação.",
      "Vercel — hospedagem do site e das funções do servidor.",
      "OpenAI — processamento das respostas da MIKA.",
      "Upstash — controle de limites de uso (proteção contra abuso).",
      "hCaptcha — verificação antirrobô no login e no cadastro.",
      "Resend — envio de e-mails transacionais e de suporte.",
      "Google (Firebase) — entrega dos avisos no app Android, somente se você ativar.",
      "Serviço de avisos do seu navegador (Google, Apple, Mozilla ou Microsoft) — entrega dos avisos, somente se você ativar.",
      "Google e Todoist — somente se você conectar essas integrações.",
      "Meta (WhatsApp) — recebimento e entrega das mensagens, somente se você conversar com a MIKA por lá.",
      "Telegram — recebimento e entrega das mensagens, somente se você conversar com a MIKA por lá.",
      "Asaas — intermediação de pagamentos, quando a contratação de planos pagos estiver disponível.",
      "Autoridades públicas — quando houver obrigação legal ou ordem judicial.",
      "A Meta e o Telegram também tratam dados conforme as próprias políticas de privacidade.",
    ]},
    { id: "internacional", title: "7. Transferência internacional", paragraphs: [
      "Parte dos fornecedores acima processa dados em servidores fora do Brasil, principalmente nos Estados Unidos. Essas transferências se apoiam nas hipóteses do art. 33 da LGPD, como cláusulas contratuais padrão e garantias de cumprimento dos princípios da lei, observada a regulamentação da ANPD.",
    ]},
    { id: "publicos", title: "8. Recursos públicos e compartilhamento por você", paragraphs: [
      "Certificado de Progresso, Portfólio de conquistas e Dupla de meta ficam desligados até você ativá-los. Mostram apenas o que você escolher, como primeiro nome, título da jornada e números de progresso verificado, nunca sua agenda, suas respostas ou dados de contato.",
      "Você pode revogar um certificado, tornar o portfólio privado ou encerrar uma dupla a qualquer momento; o acesso público deixa de funcionar imediatamente. As páginas públicas não são indexadas por buscadores.",
    ]},
    { id: "retencao", title: "9. Por quanto tempo guardamos", paragraphs: [], bullets: [
      "Dados da conta e conteúdo: enquanto a conta estiver ativa. Após o pedido de exclusão, são eliminados em até 30 dias, salvo o que precisarmos guardar por lei.",
      "Registros de acesso: 6 meses, conforme o Marco Civil da Internet.",
      "Registros técnicos do WhatsApp e do Telegram (número ou identificador, data e hora): até 90 dias. O vínculo com a sua conta dura até você desconectar no aplicativo ou excluir a conta.",
      "Código ou endereço usado para entregar os avisos: até você desligar os avisos na MYRYRA, excluir a conta ou o serviço de entrega informar que o aparelho não existe mais.",
      "Registros de aceite destes documentos: pelo tempo necessário para comprovar o consentimento e o cumprimento da LGPD.",
      "Dados de cobrança e fiscais: pelo prazo exigido pela legislação tributária, em regra 5 anos.",
      "Chamados de suporte: até 2 anos após o encerramento, para histórico de atendimento.",
    ]},
    { id: "seguranca", title: "10. Como protegemos", paragraphs: [
      "Usamos conexão criptografada (HTTPS), isolamento de dados por conta no banco de dados, verificação em duas etapas, controle de acesso por função, limites contra abuso e registros de segurança. Nenhum sistema é infalível; se ocorrer um incidente que possa trazer risco relevante, comunicaremos você e a ANPD nos termos da lei.",
    ]},
    { id: "direitos", title: "11. Seus direitos", paragraphs: [`Pelo e-mail ${COMPANY.email} você pode, a qualquer momento (art. 18 da LGPD):`], bullets: [
      "Confirmar se tratamos seus dados e acessá-los.",
      "Corrigir dados incompletos, inexatos ou desatualizados.",
      "Pedir anonimização, bloqueio ou eliminação de dados desnecessários ou tratados em desconformidade.",
      "Pedir a portabilidade dos seus dados.",
      "Saber com quem compartilhamos seus dados.",
      "Revogar consentimentos e saber as consequências de não consentir.",
      "Pedir a eliminação dos dados tratados com base no consentimento.",
      "Pedir revisão de decisões automatizadas.",
      "Apresentar reclamação à Autoridade Nacional de Proteção de Dados (ANPD).",
    ]},
    { id: "atendimento", title: "12. Prazo de resposta", paragraphs: [
      "Respondemos pedidos de titulares em até 15 dias. Para sua segurança, podemos pedir a confirmação da sua identidade antes de atender.",
    ]},
    { id: "cookies", title: "13. Cookies e tecnologias semelhantes", paragraphs: [
      "Usamos apenas cookies e armazenamento local necessários ao funcionamento e à segurança, como a sessão de login e as preferências de tela. Não usamos cookies de publicidade de terceiros.",
    ]},
    { id: "menores", title: "14. Crianças e adolescentes", paragraphs: [
      "A MYRYRA é destinada a maiores de 18 anos. Se identificarmos uma conta de menor de idade sem o consentimento dos responsáveis, ela poderá ser encerrada e os dados eliminados.",
    ]},
    { id: "alteracoes", title: "15. Alterações desta política", paragraphs: [
      "Quando houver mudanças relevantes, avisaremos na plataforma e pediremos um novo aceite antes de você continuar. Cada versão fica identificada por data.",
    ]},
  ],
};
