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
