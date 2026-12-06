/** The MYRYRA universe: the user at the center, four planets that make things happen. */
export type PlanetId = "voce" | "planeja" | "ensina" | "organiza" | "resolve";
export type Planet = { id: PlanetId; label: string; icon: string; href: string; tagline: string };

export const PLANETS: Planet[] = [
  { id: "voce", label: "Você", icon: "◉", href: "/hoje", tagline: "Seu dia, conquistas e conta" },
  { id: "planeja", label: "Planeja", icon: "◈", href: "/journey", tagline: "Sonhos viram jornadas com missões" },
  { id: "ensina", label: "Ensina", icon: "✎", href: "/mika-professora", tagline: "Aulas, revisões e Modo Concurso" },
  { id: "organiza", label: "Organiza", icon: "▦", href: "/dashboard#vyra-tasks", tagline: "Agenda, tarefas, finanças e saúde" },
  { id: "resolve", label: "Resolve", icon: "⚡", href: "/resolve", tagline: "A MIKA faz: Uber, rotas, reservas" },
];
