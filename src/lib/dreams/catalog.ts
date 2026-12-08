// "Sonhos do Brasil": the dreams Brazilians name most often (Sebrae, Global
// Entrepreneurship Monitor 2025), turned into ready-made MYRYRA journeys.
// Pure data: used by the Planeja chips, the cofrinho on Você and /sonhos pages.

export type Dream = {
  slug: string;
  label: string;          // chip and journey title
  emoji: string;
  /** Ranking line shown on the landing page, only when the source gives it. */
  stat?: string;
  /** Money dreams get a "cofrinho" (savings goal). */
  money: boolean;
  /** Context handed to the AI planner so the journey fits the dream. */
  context: string;
  headline: string;
  pitch: string;
  missions: string[];
  /** Other MYRYRA planets that help with this dream. */
  helpers: { label: string; href: string }[];
};

export const DREAM_SOURCE = "Sebrae / Global Entrepreneurship Monitor (GEM 2025)";
export const DREAM_SOURCE_URL = "https://agenciasebrae.com.br/cultura-empreendedora/ter-o-proprio-negocio-e-confirmado-como-o-2o-maior-sonho-dos-brasileiros/";

export const DREAMS: Dream[] = [
  {
    slug: "casa-propria", label: "Comprar minha casa", emoji: "🏠", money: true,
    stat: "O sonho mais citado pelos brasileiros",
    context: "Quero comprar minha casa própria. Monte missões práticas: organizar o orçamento, descobrir quanto consigo guardar por mês, definir o valor da entrada, entender financiamento e uso do FGTS, cuidar do nome e do score, pesquisar bairros e visitar imóveis. Sem recomendar investimentos específicos.",
    headline: "Da vontade à chave na mão",
    pitch: "A MIKA divide o caminho da casa própria em missões de 10 minutos e acompanha quanto falta para a entrada.",
    missions: ["Descobrir quanto sobra por mês", "Definir o valor da entrada", "Entender financiamento e FGTS", "Visitar os primeiros imóveis"],
    helpers: [{ label: "Cofrinho do sonho", href: "/hoje#cofrinho" }, { label: "Organizar as finanças", href: "/dashboard#vyra-finance" }],
  },
  {
    slug: "proprio-negocio", label: "Abrir meu negócio", emoji: "🚀", money: true,
    stat: "2º maior sonho: 40% dos adultos querem ter o próprio negócio",
    context: "Quero abrir meu próprio negócio. Monte missões práticas do zero à primeira venda: validar a ideia com possíveis clientes, calcular custos e preço, abrir o MEI ou escolher o formato da empresa, criar presença no Instagram e no WhatsApp, conseguir o primeiro cliente e organizar o caixa.",
    headline: "Do zero à primeira venda",
    pitch: "Ideia, preço, MEI e primeiro cliente: a MIKA transforma o seu negócio em missões curtas e ensina o que faltar.",
    missions: ["Conversar com 5 possíveis clientes", "Calcular custo e preço", "Abrir o MEI", "Fazer a primeira venda"],
    helpers: [{ label: "Aulas de gestão no Ensina", href: "/mika-professora?topic=Como%20abrir%20um%20MEI" }, { label: "Cofrinho do sonho", href: "/hoje#cofrinho" }],
  },
  {
    slug: "viajar-pelo-brasil", label: "Viajar pelo Brasil", emoji: "🧳", money: true,
    stat: "37% dos adultos sonham em viajar pelo Brasil",
    context: "Quero fazer a viagem dos meus sonhos pelo Brasil. Monte missões práticas: escolher o destino e a época, calcular o orçamento, juntar o dinheiro, pesquisar passagens e hospedagem, montar o roteiro dia a dia e preparar a mala.",
    headline: "A viagem que sai do papel",
    pitch: "Destino, orçamento, cofrinho e roteiro pronto na agenda: a MIKA organiza tudo até o embarque.",
    missions: ["Escolher destino e época", "Calcular quanto custa", "Guardar o dinheiro", "Montar o roteiro dia a dia"],
    helpers: [{ label: "Roteiro com a MIKA", href: "/resolve#ask-mika-title" }, { label: "Cofrinho do sonho", href: "/hoje#cofrinho" }],
  },
  {
    slug: "viajar-para-o-exterior", label: "Viajar para fora", emoji: "✈️", money: true,
    stat: "36% dos adultos sonham em viajar para o exterior",
    context: "Quero viajar para o exterior. Monte missões práticas: escolher o país, tirar ou renovar o passaporte, verificar a necessidade de visto, calcular o orçamento e o câmbio, juntar o dinheiro, aprender frases básicas do idioma e montar o roteiro.",
    headline: "Passaporte, idioma e roteiro",
    pitch: "A MIKA cuida do passo a passo: documentos, orçamento, cofrinho, aulas do idioma com prática de fala e roteiro.",
    missions: ["Tirar o passaporte", "Ver se precisa de visto", "Guardar o dinheiro", "Aprender as frases do dia a dia"],
    helpers: [{ label: "Aulas de idioma", href: "/mika-professora?topic=Ingl%C3%AAs%20para%20viagem" }, { label: "Roteiro com a MIKA", href: "/resolve#ask-mika-title" }],
  },
  {
    slug: "comprar-carro", label: "Comprar meu carro", emoji: "🚗", money: true,
    stat: "32% dos adultos sonham em comprar um carro",
    context: "Quero comprar meu carro. Monte missões práticas: tirar ou regularizar a CNH se precisar, definir o modelo e o orçamento, incluir seguro, IPVA e manutenção na conta, juntar a entrada, comparar novo e usado e fazer a vistoria antes de comprar.",
    headline: "O carro certo, sem aperto",
    pitch: "Orçamento completo (seguro, IPVA e manutenção), cofrinho da entrada e checklist de compra.",
    missions: ["Definir modelo e orçamento", "Somar seguro, IPVA e manutenção", "Juntar a entrada", "Vistoriar antes de comprar"],
    helpers: [{ label: "Cofrinho do sonho", href: "/hoje#cofrinho" }],
  },
  {
    slug: "diploma", label: "Terminar a faculdade", emoji: "🎓", money: false,
    stat: "25% dos adultos sonham com o diploma de nível superior",
    context: "Quero entrar ou terminar a faculdade. Monte missões práticas: escolher o curso, ver as formas de ingresso (ENEM, vestibular, bolsas e financiamento), montar a rotina de estudos, revisar as matérias e acompanhar prazos de inscrição.",
    headline: "Rotina de estudos que cabe na vida",
    pitch: "A MIKA monta o plano, dá as aulas e marca as revisões no tempo certo para você não esquecer.",
    missions: ["Escolher o curso", "Ver ENEM, bolsas e prazos", "Montar a rotina de estudos", "Fazer as revisões da semana"],
    helpers: [{ label: "Aulas no Ensina", href: "/mika-professora" }],
  },
  {
    slug: "concurso", label: "Passar em concurso", emoji: "📄", money: false,
    context: "Quero passar em um concurso público. Monte missões práticas: escolher o concurso, ler o edital, dividir as matérias pelas semanas até a prova, resolver questões antigas, revisar e simular a prova.",
    headline: "Do edital à aprovação",
    pitch: "Envie o PDF do edital: a MIKA monta o plano até a data da prova, com aulas e revisões.",
    missions: ["Ler o edital", "Dividir as matérias por semana", "Resolver questões antigas", "Fazer simulados"],
    helpers: [{ label: "Plano pelo edital", href: "/concurso" }],
  },
  {
    slug: "ficar-em-forma", label: "Ficar em forma", emoji: "💪", money: false,
    context: "Quero ficar em forma e ganhar força. Monte missões práticas e seguras para iniciantes: definir a meta, escolher horários fixos de treino, começar com treinos curtos, melhorar a alimentação aos poucos, dormir melhor e medir a evolução. Recomende procurar um profissional de educação física e, se houver condição de saúde, um médico.",
    headline: "Constância antes de intensidade",
    pitch: "Treinos curtos nos melhores horários da sua semana, com a MIKA lembrando e comemorando cada passo.",
    missions: ["Definir a meta", "Marcar horários fixos", "Fazer o primeiro treino curto", "Medir a evolução do mês"],
    helpers: [],
  },
];

export const dreamBySlug = (slug: string | null | undefined) => DREAMS.find(d => d.slug === slug) ?? null;
export const MONEY_DREAMS = DREAMS.filter(d => d.money);

/** Illustrative monthly saving (no interest) to reach a goal in `months`. */
export function monthlySaving(targetCents: number, savedCents: number, months: number) {
  const m = Math.max(1, Math.floor(months));
  return Math.ceil(Math.max(0, targetCents - savedCents) / m);
}

export function percentSaved(targetCents: number, savedCents: number) {
  if (targetCents <= 0) return 0;
  return Math.max(0, Math.min(100, Math.floor((savedCents / targetCents) * 100)));
}
