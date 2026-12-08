"use client";

const GOALS = [
  "Passar no concurso público",
  "Abrir minha ONG",
  "Tirar meu negócio do papel",
  "Correr 5 km sem parar",
  "Escrever meu primeiro livro",
  "Aprender a programar",
  "Mudar de carreira",
  "Organizar minhas finanças",
];

/** One tap fills the objective in the planner below (first-win onboarding). ?goal= is handled by the planner. */
export default function GoalChips() {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Exemplos de sonhos">
      {GOALS.map(goal => (
        <li key={goal}>
          <button type="button" onClick={() => {
            window.dispatchEvent(new CustomEvent("myryra:prefill-goal", { detail: { goal } }));
            document.getElementById("journey-create")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }} className="min-h-10 rounded-full border border-violet-300/30 bg-white/[0.05] px-3 text-sm text-violet-100 transition hover:border-violet-300/70 hover:bg-violet-500/15">
            {goal}
          </button>
        </li>
      ))}
    </ul>
  );
}
