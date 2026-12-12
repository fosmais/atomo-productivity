# MYRYRA — estratégia de produto e monetização (06/12/2026)

Aprovada pelo responsável em 06/12/2026 ("vamos com a nova estratégia"). Complementa `AI_HANDOVER_2026-12-06.md` e `EXECUTION_LOG_2026-12-06.md`.

## 1. Diagnóstico honesto
- **"App tudo-em-um com IA" não é diferencial.** Em dezembro de 2026 as lojas têm vários apps que prometem metas + agenda + finanças + coach de IA num só lugar (ex.: Todai, Y-Pod, Brighter Daily, goals.ai, Hero). Competir por "mais módulos" não funciona.
- **Referências de preço**: Motion custa US$29–49/mês (foco em trabalho, créditos de IA); goals.ai, US$4,99–12,99; Tiimo, no Brasil, R$15–30. Há espaço para um plano entre **R$19,90 e R$29,90/mês**.
- **Risco interno**: escopo largo demais para 3–4h/dia e R$0–3 mil. Hoje são 10 PRs abertos, 5 bancos de HML quebrados e módulos paralelos (Saúde, Concierge, Finance, Insights, Professora, Android).

## 2. Posicionamento: "Metas que viram agenda — e progresso que se prova"
O que o MYRYRA já tem e os concorrentes citados não mostram juntos:
1. **Prova de progresso**: recompensa (MYRA) só depois de avaliação aprovada. A regra fica no banco (`myryra_validate_mission_completion`), não na interface. Concorrentes medem *streak* (frequência); o MYRYRA mede **evolução verificada**.
2. **Agente com autorização**: a MIKA propõe e só executa depois da aprovação do usuário (agenda, tarefas, aulas), com trilha de auditoria (MVP3).
3. **Brasil nativo**: português, Asaas/PIX, LGPD com aceite versionado, contexto financeiro brasileiro.

Frase de produto: *"Diga o que você quer conquistar. A MIKA transforma em plano, coloca na sua agenda, ensina o que falta e só comemora quando você realmente evoluiu."*

## 3. Ciclo central (o único foco até o fechamento da MVP2)
```
Meta (Jornada) → plano de missões → aulas/blocos de foco na Agenda
   → Professora ensina → avaliação → missão concluída → MYRA + Certificado de Progresso
   → compartilhar (aquisição orgânica) → nova meta
```
Módulos do ciclo: **Agenda, MIKA (chat/agente), Jornada, Professora, Billing (sandbox)**, em web e Android.

**Congelados** (mantidos como estão; sem novas funcionalidades até haver receita): Saúde, Concierge (rotas/restaurantes/hotéis), Finance avançado (upload de planilha, gráficos novos), Insights avançado, roadmap P2 (AutoPilot, Energy Planner, etc.). Correções de bug e segurança continuam permitidas.

## 4. Monetização (em ordem de chegada)
| Etapa | Oferta | Base técnica já existente | Gate |
|---|---|---|---|
| 1 | **Grátis**: 1 jornada ativa, cota diária de IA limitada, Professora com 3 aulas/mês | `mika_consume_ai_quota`, `myka_usage_windows` | — |
| 2 | **MYRYRA Pro** (R$24,90/mês ou R$199/ano — hipótese a testar): jornadas ilimitadas, IA ampliada, Professora ilimitada, certificados | Asaas sandbox, `billing_subscriptions`, entitlements | Cobrança real **só com autorização expressa** |
| 3 | **Trilhas premium** avulsas (ex.: "Inglês para entrevista em 30 dias") | Jornada + Professora + avaliação | Após Pro estável |
| 4 | **MYRYRA para Equipes/Escolas** (B2B2C): empresa ou escola paga por pessoa; painel de evolução agregado e anonimizado | Certificados verificáveis + RLS por organização | Após 100 usuários Pro |

Métrica norte: **missões concluídas com avaliação aprovada por usuário ativo/semana**. Métricas de negócio: ativação (1ª jornada com aula agendada em 24 h), conversão grátis → Pro, retenção na semana 4.

## 5. Funcionalidades novas, em ordem
1. **Meta → Agenda em 1 toque**: ao confirmar a jornada, a MIKA propõe horários livres para as aulas/missões (usa a disponibilidade da Agenda) e só agenda com aprovação.
2. **Certificado de Progresso**: página pública opcional (opt-in, sem dados pessoais além do primeiro nome) com a meta, as missões aprovadas e a data. Link compartilhável = marketing orgânico.
3. **Resumo semanal da MIKA**: e-mail (Resend) com o que evoluiu, o que travou e a próxima ação. Retenção.
4. **Paywall Pro** em sandbox com entitlements, ligado às cotas.

## 6. Plano técnico imediato
1. CI verde (lint) — pré-requisito para tudo.
2. Backend mobile único em HML (consolidar `fix/mobile-auth-diagnostics-20261206` + `fix/mika-professora-hml-20261203`).
3. Banco HML funcional (as branches Supabase estão em MIGRATIONS_FAILED).
4. Homologar o PR #91 em aparelho.
5. Itens 1 e 2 da seção 5.

## 7. Decisões registradas
- MFA no app: **AAL2 obrigatório** para acesso nativo, com cadastro TOTP guiado no app (PR #91). Revisar se a conversão de novos usuários cair.
- Diferencial = prova de progresso + agente com autorização + Brasil nativo; **não** a quantidade de módulos.
- Nenhuma cobrança real e nenhum deploy em produção sem validação e autorização.

## 8. Visão épica: a Economia do Progresso Provado
Ideia central: se a MYRYRA é o único lugar onde progresso é **verificado** (avaliação aprovada, regra no banco, snapshot assinado), então esse progresso vira um ativo, e outras pessoas e empresas pagam para incentivá-lo. Os concorrentes medem uso; a MYRYRA certifica evolução.

| # | Diferencial | Como funciona | Quem paga | Base existente | Risco/condição |
|---|---|---|---|---|---|
| E1 | **Certificado de Progresso verificável** | Link público opt-in com meta, missões aprovadas e assinatura de integridade; selo "verificado pela MYRYRA" | Usuário (Pro) | `journey_snapshot_signature`, ledger MYRA | Opt-in explícito LGPD; nada de dados sensíveis |
| E2 | **Recompensas patrocinadas** | Parceiros (escolas de idioma, cursos, academias, editoras) oferecem descontos/brindes só para quem **provou** progresso naquele tema | Parceiro (CPA) | Ledger MYRA + temas das jornadas | MYRA continua ponto de fidelidade: **nunca** conversível em dinheiro (evitar enquadramento financeiro/Bacen) |
| E3 | **Meta patrocinada (B2B2C)** | Empresa/escola patrocina metas de pessoas (ex.: inglês para o time); vê apenas evolução agregada e consentida | Empresa por pessoa/mês | RLS por dono, certificados | Painel só com consentimento individual; nunca dados de agenda/finanças |
| E4 | **Dupla de meta** | Convide alguém para acompanhar sua jornada; ambos veem só o progresso verificado; a MIKA sugere quando incentivar | Viral (aquisição) | Jornadas, notificações | Convite opt-in; sem exposição de agenda |
| E5 | **Plano realista** | A MIKA aprende sua taxa real de conclusão (planejado × feito) e calibra prazos e carga; avisa quando a meta é irreal | Retenção (Pro) | Tarefas, eventos, missões | Explicar sempre o porquê (transparência) |
| E6 | **Compromisso com causa** (estilo contrato de compromisso) | O usuário escolhe uma ONG; se não provar o progresso no prazo, faz a doação que prometeu; se provar, nada acontece | Engajamento + imagem | Avaliação + prazo da jornada | **Exige parecer jurídico** antes de qualquer valor envolvido; começar só como promessa simbólica |

Ordem recomendada: E1 → E5 → E4 → E2 → E3 → E6. E1 é a fundação de todos os outros e entra logo depois do ciclo central (seção 5, item 2).

Por que isso é defensável: copiar telas é fácil; copiar uma base de progresso **verificado** com histórico, parceiros que confiam no selo e empresas que pagam por ele não é. Esse efeito de rede é o caminho realista para R$1 milhão/mês.

## 9. Novos diferenciais aprovados (06/12, "pode implantar as sugestões")

| # | Diferencial | O que é | Dinheiro | Status |
|---|---|---|---|---|
| E7 | **Modo Concurso** | A MIKA lê o edital (PDF ou texto), a pessoa revisa, e o app monta o plano pelo peso das matérias até a data da prova, com simulados no fim | Pro + parceria com cursinhos (E2) | PR #104 |
| E8 | **Retrospectiva "Seu ano provado"** | Resumo anual em stories com imagem pronta para Instagram e WhatsApp; só números e o perfil do ano | Aquisição viral em dezembro e janeiro | PR #102 |
| E9 | **MIKA no WhatsApp** | Lembrete da missão do dia, concluir e conversar pelo WhatsApp | Benefício Pro (a API é paga por conversa) | **Aguarda decisão do responsável**: conta Meta Business e custo |
| E10 | **Portfólio de conquistas** | Página pública opcional `/p/<endereço>` com os certificados ativos, para currículo e LinkedIn | Pro + marca empregadora (E3) | PR #103 |

Decisões de produto registradas:
- Exemplos de meta do site: concurso público, ONG, negócio. "Prova de inglês" é território do Duolingo.
- Sem selo "Feito no Brasil": a confiança vem de LGPD, conexão criptografada e verificação em duas etapas.
