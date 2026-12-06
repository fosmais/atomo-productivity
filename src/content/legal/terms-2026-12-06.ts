import { COMPANY, type LegalDocument } from "./types";

// Draft v2 of the Terms of Use. Status: awaiting legal review before publication.
export const terms20261206: LegalDocument = {
  kind: "terms",
  title: "Termos de Uso",
  version: "2026-12-06",
  effectiveLabel: "Versão 2026-12-06",
  summary: [
    "A MYRYRA ajuda você a transformar metas em agenda e a provar seu progresso, com apoio da MIKA, nossa assistente de inteligência artificial.",
    "Você é responsável pela sua conta e pelo que publica; a MIKA sugere, mas você decide.",
    "O plano Free é gratuito. Nos planos pagos, preço e condições aparecem antes da compra, e você pode cancelar quando quiser.",
    "MYRAs são pontos virtuais de conquista, sem valor monetário e não conversíveis em dinheiro.",
    "Seus dados são tratados conforme a Política de Privacidade e a LGPD.",
  ],
  sections: [
    { id: "aceite", title: "1. Aceite", paragraphs: [
      `Estes Termos regulam o uso da plataforma MYRYRA (site ${COMPANY.site} e aplicativos), oferecida pela ${COMPANY.legalName}, nome fantasia ${COMPANY.tradeName}, CNPJ ${COMPANY.cnpj}. Ao criar uma conta ou usar a plataforma, você declara ter lido e concordado com estes Termos e ter ciência da Política de Privacidade.`,
    ]},
    { id: "servico", title: "2. O que é a MYRYRA", paragraphs: [
      "A MYRYRA é uma plataforma de organização pessoal e desenvolvimento de metas. Entre outros recursos, oferece jornadas com missões, agenda e tarefas, aulas e avaliações com a MIKA, certificados de progresso, dupla de meta, portfólio, modo concurso e integrações opcionais.",
      "Os recursos disponíveis variam conforme o plano e podem evoluir. Recursos marcados como “em breve” ou “previstos” não fazem parte do serviço contratado até serem liberados.",
    ]},
    { id: "conta", title: "3. Conta e segurança", paragraphs: ["Para usar a MYRYRA, você:"], bullets: [
      "Deve ter pelo menos 18 anos e fornecer informações verdadeiras.",
      "É responsável por manter sua senha em sigilo e pelas atividades da sua conta. Recomendamos ativar a verificação em duas etapas.",
      `Deve nos avisar imediatamente em ${COMPANY.email} se suspeitar de uso indevido da sua conta.`,
    ]},
    { id: "uso", title: "4. Regras de uso", paragraphs: ["Não é permitido:"], bullets: [
      "Violar leis ou direitos de terceiros, inclusive de propriedade intelectual e privacidade.",
      "Publicar em recursos públicos (certificado, portfólio, dupla) conteúdo ofensivo, enganoso ou que identifique terceiros sem autorização.",
      "Tentar acessar dados de outras pessoas, burlar limites de uso, verificação em duas etapas ou mecanismos de segurança.",
      "Automatizar acessos, fazer engenharia reversa ou sobrecarregar a plataforma.",
      "Manipular avaliações ou missões para obter certificados ou MYRAs indevidos.",
    ]},
    { id: "ia", title: "5. Inteligência artificial (MIKA)", paragraphs: [
      "As respostas, planos e avaliações da MIKA são gerados por inteligência artificial, podem conter erros e devem ser conferidos por você. Não substituem orientação de profissionais como médicos, advogados, contadores ou nutricionistas.",
      "A MIKA não executa ações relevantes sem a sua confirmação, como criar jornadas, marcar compromissos ou emitir certificados. O uso da IA está sujeito aos limites diários do seu plano.",
    ]},
    { id: "progresso", title: "6. Progresso verificado, certificados e MYRAs", paragraphs: [
      "Missões educacionais só são consideradas concluídas após avaliação aprovada. Os certificados e o portfólio refletem os registros da plataforma na data de emissão. Eles não são diplomas nem certificações de instituições de ensino.",
      "MYRAs são pontos virtuais de reconhecimento de conquistas. Não têm valor monetário, não podem ser vendidas, transferidas ou trocadas por dinheiro e podem ser ajustadas em caso de erro ou fraude.",
    ]},
    { id: "planos", title: "7. Planos, pagamento e cancelamento", paragraphs: [], bullets: [
      "O plano Free é gratuito, com os limites informados na página de planos.",
      "Nos planos pagos, preço, periodicidade, formas de pagamento e recursos incluídos são informados antes da contratação. A cobrança é feita pelo intermediador de pagamentos indicado no checkout.",
      "A assinatura é renovada automaticamente no fim de cada período, até que você a cancele. O cancelamento pode ser feito a qualquer momento e vale para o próximo ciclo, sem multa.",
      "Você pode desistir de uma contratação em até 7 dias a partir da compra e receber o reembolso integral, conforme o art. 49 do Código de Defesa do Consumidor.",
      "Alterações de preço são comunicadas com antecedência e só valem para o período seguinte.",
    ]},
    { id: "conteudo", title: "8. Seu conteúdo e nossa propriedade intelectual", paragraphs: [
      "O conteúdo que você cria continua sendo seu. Você nos concede apenas a licença necessária para armazená-lo, processá-lo e exibi-lo a você e, quando você escolher, nas páginas públicas que ativar.",
      "A marca MYRYRA, a personagem MIKA, o software e os demais elementos da plataforma são protegidos por lei e não podem ser usados sem autorização.",
    ]},
    { id: "integracoes", title: "9. Integrações de terceiros", paragraphs: [
      "Ao conectar serviços como Google Agenda ou Todoist, você também se sujeita aos termos desses serviços. Você pode desconectá-los a qualquer momento nas configurações da plataforma ou do próprio serviço.",
    ]},
    { id: "disponibilidade", title: "10. Disponibilidade e responsabilidade", paragraphs: [
      "Trabalhamos para manter a plataforma disponível e segura, mas podem ocorrer manutenções e falhas. Avisaremos sobre manutenções programadas sempre que possível.",
      "Não respondemos por decisões tomadas exclusivamente com base em sugestões da MIKA, por conteúdo publicado por usuários nem por falhas de serviços de terceiros conectados por você. Nada nestes Termos limita direitos garantidos pelo Código de Defesa do Consumidor ou pela legislação brasileira.",
    ]},
    { id: "encerramento", title: "11. Suspensão e encerramento", paragraphs: [
      `Você pode encerrar sua conta a qualquer momento pelo e-mail ${COMPANY.email}. Podemos suspender ou encerrar contas que violem estes Termos, com aviso prévio sempre que possível e possibilidade de contestação pelo mesmo canal.`,
    ]},
    { id: "alteracoes", title: "12. Alterações destes Termos", paragraphs: [
      "Podemos atualizar estes Termos para refletir mudanças no serviço ou na lei. Mudanças relevantes serão comunicadas na plataforma e exigirão novo aceite para continuar o uso.",
    ]},
    { id: "lei", title: "13. Lei aplicável e foro", paragraphs: [
      `Estes Termos são regidos pelas leis brasileiras. Fica eleito o foro do domicílio do consumidor para resolver eventuais conflitos. Antes disso, convidamos você a falar conosco em ${COMPANY.email}, para buscarmos uma solução amigável.`,
    ]},
  ],
};
