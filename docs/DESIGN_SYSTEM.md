# MYRYRA — Padrão visual (Universo MYRYRA)

Decidido em 06/12/2026 após feedback do dono ("precisa definir o padrão de cor e posição do menu").

## Navegação
- **Planetas (nível 1):** Você · Planeja · Ensina · Organiza · Resolve — componente único `UniverseNav`.
  - Computador: barra **superior fixa** (sticky) com o logo MYRYRA à esquerda.
  - Celular: barra **inferior fixa** com os 5 planetas.
- **Seções de um planeta (nível 2):** abas em "chips" logo abaixo do título da página, rolagem horizontal no celular (ex.: Organiza → Resumo, Tarefas, Agenda, Evolução, Finanças, Saúde, Agendamentos, Minha conta).
- **Sem menus laterais.**
- **MIKA:** um único botão flutuante "✦ MIKA" no canto inferior direito, em todas as telas.

## Cores
| Uso | Valor |
|---|---|
| Fundo | `#070b1a` |
| Cartões | `bg-white/[0.04]` + borda `border-white/10` (painel Organiza: superfície `#15132e`) |
| Primária | violeta `#8b5cf6` (violet-500) / botões `violet-600` |
| Ativo (menu/abas) | borda `violet-400` + fundo `violet-500/20` |
| Texto | branco · `slate-300` (secundário) · `slate-400` (apoio) |
| Semânticas | verde = sucesso/revisões · âmbar = atenção/atraso · rosa = erro/excluir · azul-céu = agenda/calendário · laranja = destaque de conversão |

## Formas
- Cartões `rounded-2xl`, botões `rounded-xl`, chips/abas `rounded-full`.
- Alvos de toque com pelo menos 40–44 px de altura.

## Layout padrão de página (07/12/2026)
- **Largura única:** todo planeta e página interna usa `PAGE_WIDTH` (`mx-auto w-full max-w-6xl`, de `src/components/planet-header.tsx`). A barra superior (UniverseNav) usa a mesma largura: o logo começa onde o conteúdo começa.
- **Cabeçalho único:** `<PlanetHeader planet=… title=… subtitle=… actions=… />` — ícone + nome do planeta, título, uma frase, ações à direita. Não criar cabeçalhos próprios.
- **Desktop (lg+):** conteúdo principal à esquerda (`minmax(0,1fr)`) e coluna lateral de 360–380px à direita para contexto (Concierge do dia, revisões, favoritos). Mobile: uma coluna, na ordem de importância.
- **Formulários e páginas de leitura:** dentro de `PAGE_WIDTH`, limitar o bloco a `max-w-3xl` alinhado à esquerda (nunca centralizar em uma coluna estreita).
- **Fundo:** `#070b1a` em todas as páginas; espaçamento externo `px-3 sm:px-6`, `pt-5 lg:pt-0`.
